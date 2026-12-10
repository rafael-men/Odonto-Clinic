import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { requireClinica } from "@/lib/auth-guards";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sendCancellationEmail } from "@/lib/email";
import { createDoctorAccount } from "@/app/dashboard/medicos/_actions/create-doctor-account";
import { regenerateDoctorPassword } from "@/app/dashboard/medicos/_actions/regenerate-doctor-password";
import { removeDoctorAccount } from "@/app/dashboard/medicos/_actions/remove-doctor-account";
import { listDoctorAccounts } from "@/app/dashboard/medicos/_actions/list-doctor-accounts";
import { listDoctorAuditLogs } from "@/app/dashboard/medicos/_actions/list-doctor-audit-logs";

jest.mock("@/lib/prisma", () => {
    const client: any = {
        doctorAccount: { create: jest.fn(), updateMany: jest.fn(), findMany: jest.fn() },
        appointments: { findMany: jest.fn(), updateMany: jest.fn() },
        doctorAuditLog: { findMany: jest.fn() },
    };
    client.$transaction = jest.fn((fn: (tx: any) => unknown) => fn(client));
    return { __esModule: true, default: client };
});

jest.mock("@/lib/auth-guards", () => ({ requireClinica: jest.fn() }));

jest.mock("@/lib/rate-limit", () => ({
    enforceRateLimit: jest.fn(),
    tooManyAttemptsMessage: jest.fn(() => "Muitas tentativas"),
}));

jest.mock("@/lib/email", () => ({ sendCancellationEmail: jest.fn() }));

const CLINIC_ID = "clinic-1";
const db = prisma as any;
const mockRequireClinica = requireClinica as unknown as jest.Mock;
const mockEnforceRateLimit = enforceRateLimit as unknown as jest.Mock;
const mockSendCancellationEmail = sendCancellationEmail as unknown as jest.Mock;

beforeEach(() => {
    jest.clearAllMocks();
    mockRequireClinica.mockResolvedValue(CLINIC_ID);
    mockEnforceRateLimit.mockResolvedValue(null);
    mockSendCancellationEmail.mockResolvedValue(true);
    db.$transaction.mockImplementation((fn: (tx: any) => unknown) => fn(db));
});

describe("createDoctorAccount", () => {
    it("retorna a senha uma vez e grava somente o hash", async () => {
        db.doctorAccount.create.mockResolvedValue({ id: "d1", name: "Ana Souza", matricula: "12345" });

        const result = (await createDoctorAccount({ name: "Ana Souza", matricula: "12345" })) as any;

        expect(result.data).toEqual({ id: "d1", name: "Ana Souza", matricula: "12345", password: expect.any(String) });
        const { password } = result.data;
        expect(password).toHaveLength(16);

        const createArg = db.doctorAccount.create.mock.calls[0][0];
        expect(createArg.data.userId).toBe(CLINIC_ID);
        expect(createArg.data.passwordHash).not.toContain(password);
        await expect(bcrypt.compare(password, createArg.data.passwordHash)).resolves.toBe(true);
    });

    it("retorna 'Matrícula já cadastrada' quando a matrícula já existe", async () => {
        db.doctorAccount.create.mockRejectedValue(
            Object.assign(new Error("Unique constraint"), { code: "P2002", meta: { target: ["matricula"] } })
        );

        await expect(createDoctorAccount({ name: "Ana Souza", matricula: "12345" })).resolves.toEqual({
            error: "Matrícula já cadastrada",
        });
    });

    it("retorna erro de nome quando o nome tem menos de 3 caracteres", async () => {
        const result = await createDoctorAccount({ name: "Ab", matricula: "12345" });

        expect(result).toEqual({ error: "Nome inválido" });
        expect(db.doctorAccount.create).not.toHaveBeenCalled();
    });
});

describe("listDoctorAccounts", () => {
    it("filtra pela clínica e seleciona só as chaves permitidas", async () => {
        db.doctorAccount.findMany.mockResolvedValue([]);

        await listDoctorAccounts();

        const call = db.doctorAccount.findMany.mock.calls[0][0];
        expect(call.where).toEqual({ userId: CLINIC_ID });
        expect(Object.keys(call.select).sort()).toEqual(["createdAt", "id", "matricula", "name", "status"]);
        expect(call.select.passwordHash).toBeUndefined();
        expect(call.select.sessionVersion).toBeUndefined();
    });
});

describe("listDoctorAuditLogs", () => {
    it("filtra pela clínica, limita o total e seleciona só as colunas permitidas", async () => {
        db.doctorAuditLog.findMany.mockResolvedValue([]);

        await listDoctorAuditLogs({ take: 500 });

        const call = db.doctorAuditLog.findMany.mock.calls[0][0];
        expect(call.where).toEqual({ userId: CLINIC_ID });
        expect(call.take).toBe(200);
        expect(call.select).toEqual({ createdAt: true, action: true, doctor: { select: { name: true } } });
    });
});

describe("regenerateDoctorPassword", () => {
    it("grava um novo hash e incrementa sessionVersion", async () => {
        db.doctorAccount.updateMany.mockResolvedValue({ count: 1 });

        const first = (await regenerateDoctorPassword({ doctorAccountId: "d1" })) as any;
        const second = (await regenerateDoctorPassword({ doctorAccountId: "d1" })) as any;

        const firstCall = db.doctorAccount.updateMany.mock.calls[0][0];
        const secondCall = db.doctorAccount.updateMany.mock.calls[1][0];
        expect(firstCall.where).toEqual({ id: "d1", userId: CLINIC_ID, status: "ACTIVE" });
        expect(firstCall.data.sessionVersion).toEqual({ increment: 1 });
        expect(firstCall.data.passwordHash).not.toBe(secondCall.data.passwordHash);

        await expect(bcrypt.compare(first.data.password, firstCall.data.passwordHash)).resolves.toBe(true);
        await expect(bcrypt.compare(second.data.password, secondCall.data.passwordHash)).resolves.toBe(true);
    });

    it("retorna 'Registro não encontrado' para id de outra clínica", async () => {
        db.doctorAccount.updateMany.mockResolvedValue({ count: 0 });

        await expect(regenerateDoctorPassword({ doctorAccountId: "d-outra" })).resolves.toEqual({
            error: "Registro não encontrado",
        });
    });
});

describe("removeDoctorAccount", () => {
    // 2030-06-01 09:00 em Brasília (UTC-3).
    const NOW = new Date("2030-06-01T12:00:00Z");
    let nowSpy: jest.SpyInstance;
    let consoleSpy: jest.SpyInstance;

    const appointment = (id: string, date: string, time: string) => ({
        id,
        AppointmentDate: new Date(`${date}T00:00:00Z`),
        time,
        name: "Paciente",
        email: `${id}@exemplo.com`,
        service: { name: "Limpeza" },
        user: { name: "Clínica X" },
    });

    beforeEach(() => {
        nowSpy = jest.spyOn(Date, "now").mockReturnValue(NOW.getTime());
        consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        nowSpy.mockRestore();
        consoleSpy.mockRestore();
    });

    it("marca o médico como REMOVED, limpa o hash e incrementa sessionVersion", async () => {
        db.doctorAccount.updateMany.mockResolvedValue({ count: 1 });
        db.appointments.findMany.mockResolvedValue([]);

        const result = await removeDoctorAccount({ doctorAccountId: "d1" });

        expect(db.doctorAccount.updateMany).toHaveBeenCalledWith({
            where: { id: "d1", userId: CLINIC_ID, status: "ACTIVE" },
            data: { status: "REMOVED", passwordHash: null, sessionVersion: { increment: 1 } },
        });
        expect(result).toEqual({ data: { cancelled: 0 } });
    });

    it("cancela só consultas futuras confirmadas e envia um e-mail para cada uma", async () => {
        db.doctorAccount.updateMany.mockResolvedValue({ count: 1 });
        db.appointments.findMany.mockResolvedValue([
            appointment("futura-hoje", "2030-06-01", "10:00"),
            appointment("passada", "2030-05-01", "10:00"),
            appointment("futura", "2030-06-10", "08:00"),
        ]);
        db.appointments.updateMany.mockResolvedValue({ count: 2 });

        const result = await removeDoctorAccount({ doctorAccountId: "d1" });

        expect(db.appointments.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { doctorAccountId: "d1", status: "confirmed", userId: CLINIC_ID },
            })
        );
        expect(db.appointments.updateMany).toHaveBeenCalledTimes(1);
        expect(db.appointments.updateMany).toHaveBeenCalledWith({
            where: { id: { in: ["futura-hoje", "futura"] } },
            data: { status: "cancelled" },
        });
        expect(mockSendCancellationEmail).toHaveBeenCalledTimes(2);
        expect(mockSendCancellationEmail).toHaveBeenCalledWith(
            expect.objectContaining({ patientEmail: "futura-hoje@exemplo.com", time: "10:00" })
        );
        expect(mockSendCancellationEmail).toHaveBeenCalledWith(
            expect.objectContaining({ patientEmail: "futura@exemplo.com", time: "08:00" })
        );
        expect(result).toEqual({ data: { cancelled: 2 } });
    });

    it("não muda o resultado da remoção quando o envio de e-mail falha", async () => {
        db.doctorAccount.updateMany.mockResolvedValue({ count: 1 });
        db.appointments.findMany.mockResolvedValue([
            appointment("a", "2030-06-10", "08:00"),
            appointment("b", "2030-06-11", "09:00"),
        ]);
        db.appointments.updateMany.mockResolvedValue({ count: 2 });
        mockSendCancellationEmail
            .mockRejectedValueOnce(new Error("SMTP indisponível"))
            .mockResolvedValueOnce(false);

        const result = await removeDoctorAccount({ doctorAccountId: "d1" });

        expect(result).toEqual({ data: { cancelled: 2 } });
        expect(db.doctorAccount.updateMany).toHaveBeenCalledWith(
            expect.objectContaining({ data: expect.objectContaining({ status: "REMOVED" }) })
        );
        expect(db.appointments.updateMany).toHaveBeenCalledTimes(1);
    });

    it("retorna 'Registro não encontrado' para id de outra clínica e não toca nas consultas", async () => {
        db.doctorAccount.updateMany.mockResolvedValue({ count: 0 });

        await expect(removeDoctorAccount({ doctorAccountId: "d-outra" })).resolves.toEqual({
            error: "Registro não encontrado",
        });
        expect(db.appointments.findMany).not.toHaveBeenCalled();
        expect(db.appointments.updateMany).not.toHaveBeenCalled();
        expect(mockSendCancellationEmail).not.toHaveBeenCalled();
    });
});
