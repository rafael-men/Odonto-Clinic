jest.mock("@/lib/prisma", () => {
    const client: any = {
        doctorAvailability: { findMany: jest.fn(), deleteMany: jest.fn() },
        user: { update: jest.fn() },
        doctorAuditLog: { create: jest.fn() },
        appointments: {
            findMany: jest.fn(),
            update: jest.fn(),
            updateMany: jest.fn(),
            delete: jest.fn(),
            deleteMany: jest.fn(),
        },
        $executeRaw: jest.fn(),
    };
    client.$transaction = jest.fn((fn: (tx: any) => unknown) => fn(client));
    return { __esModule: true, default: client };
});

jest.mock("@/lib/guard/auth-guard", () => ({ getClinicaId: jest.fn() }));

import prisma from "@/lib/prisma";
import { getClinicaId } from "@/lib/guard/auth-guard";
import { updateProfile } from "@/app/dashboard/profile/_actions/update_prof";

const CLINIC_ID = "clinic-1";
const OTHER_CLINIC_ID = "clinic-2";
const db = prisma as any;
const mockGetClinicaId = getClinicaId as unknown as jest.Mock;

type Row = { id: string; date: Date; time: string; doctorAccountId: string; doctor: { userId: string } };

// Estado em memória de DoctorAvailability. Implementa só o formato de where que update_prof usa.
let rows: Row[] = [];

function matches(row: Row, where: any): boolean {
    if (where.doctor?.userId !== undefined && row.doctor.userId !== where.doctor.userId) return false;
    if (where.time?.notIn && where.time.notIn.includes(row.time)) return false;
    if (where.id?.in && !where.id.in.includes(row.id)) return false;
    return true;
}

function installAvailabilityFake() {
    db.doctorAvailability.findMany.mockImplementation(async (args: any) => {
        let found = rows.filter((row) => matches(row, args.where));
        if (args.distinct?.includes("date")) {
            const seen = new Set<string>();
            found = found.filter((row) => {
                const key = row.date.toISOString();
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            });
        }
        return found;
    });
    db.doctorAvailability.deleteMany.mockImplementation(async (args: any) => {
        const before = rows.length;
        rows = rows.filter((row) => !matches(row, args.where));
        return { count: before - rows.length };
    });
}

function row(id: string, date: string, time: string, doctorAccountId: string, userId: string): Row {
    return { id, date: new Date(`${date}T00:00:00Z`), time, doctorAccountId, doctor: { userId } };
}

const FORM = {
    name: "Clínica Sorriso",
    address: "Rua A, 1",
    phone: "11999990000",
    cpf: "",
    timeZone: "America/Sao_Paulo",
    times: ["09:00", "10:00"],
};

beforeEach(() => {
    jest.clearAllMocks();
    mockGetClinicaId.mockResolvedValue(CLINIC_ID);
    db.$transaction.mockImplementation((fn: (tx: any) => unknown) => fn(db));
    db.user.update.mockResolvedValue({});
    db.doctorAuditLog.create.mockResolvedValue({});
    db.$executeRaw.mockResolvedValue(0);
    installAvailabilityFake();

    rows = [
        // Clínica 1, médico d1: 09:00 e 10:00 ficam, 08:00 e 11:00 saem.
        row("d1-0800", "2030-06-03", "08:00", "d1", CLINIC_ID),
        row("d1-0900", "2030-06-03", "09:00", "d1", CLINIC_ID),
        row("d1-1000", "2030-06-03", "10:00", "d1", CLINIC_ID),
        row("d1-1100", "2030-06-03", "11:00", "d1", CLINIC_ID),
        // Clínica 1, médico d2: só fora do horário novo, em outra data.
        row("d2-1100", "2030-06-04", "11:00", "d2", CLINIC_ID),
        // Clínica 1, médico d2: linha dentro do horário novo, deve ficar.
        row("d2-0900", "2030-06-04", "09:00", "d2", CLINIC_ID),
        // Clínica 2 (outra clínica), com horário fora do novo intervalo: não pode ser tocada.
        row("other-1100", "2030-06-03", "11:00", "d3", OTHER_CLINIC_ID),
        row("other-0800", "2030-06-03", "08:00", "d3", OTHER_CLINIC_ID),
    ];
});

describe("updateProfile: mudança de horário da clínica", () => {
    it("apaga só as linhas fora do novo horário e só das médicas desta clínica", async () => {
        const result = await updateProfile(FORM);

        expect(result).toEqual({ success: true, message: "Clinica atualizada com sucesso!" });
        const deleteCall = db.doctorAvailability.deleteMany.mock.calls[0][0];
        expect(deleteCall.where.id.in.sort()).toEqual(["d1-0800", "d1-1100", "d2-1100"]);

        const remainingIds = rows.map((r) => r.id).sort();
        expect(remainingIds).toEqual(["d2-0900", "d1-0900", "d1-1000", "other-0800", "other-1100"].sort());
    });

    it("mantém as linhas que estão dentro do novo horário", async () => {
        await updateProfile(FORM);

        const kept = rows.filter((r) => r.doctor.userId === CLINIC_ID).map((r) => r.time);
        expect(kept.every((time) => FORM.times.includes(time))).toBe(true);
        expect(rows.find((r) => r.id === "d1-0900")).toBeDefined();
        expect(rows.find((r) => r.id === "d1-1000")).toBeDefined();
        expect(rows.find((r) => r.id === "d2-0900")).toBeDefined();
    });

    it("grava um horário da clínica com os novos horários e o fuso", async () => {
        await updateProfile(FORM);

        expect(db.user.update).toHaveBeenCalledWith({
            where: { id: CLINIC_ID },
            data: {
                name: FORM.name,
                address: FORM.address,
                phone: FORM.phone,
                cpf: FORM.cpf,
                timeZone: FORM.timeZone,
                times: FORM.times,
            },
        });
    });

    it("não muda o status da clínica", async () => {
        await updateProfile(FORM);

        const data = db.user.update.mock.calls[0][0].data;
        expect(data).not.toHaveProperty("status");
    });

    it("não apaga nada quando todas as linhas já estão dentro do novo horário", async () => {
        rows = rows.filter((r) => r.doctor.userId !== CLINIC_ID || FORM.times.includes(r.time));

        const result = await updateProfile(FORM);

        expect(result).toEqual({ success: true, message: "Clinica atualizada com sucesso!" });
        expect(db.doctorAvailability.deleteMany).not.toHaveBeenCalled();
        expect(db.doctorAuditLog.create).not.toHaveBeenCalled();
    });
});

describe("updateProfile: auditoria da mudança de horário", () => {
    it("grava uma linha de resumo por médica afetada, com targetId nulo", async () => {
        await updateProfile(FORM);

        expect(db.doctorAuditLog.create).toHaveBeenCalledTimes(2);
        const calls = db.doctorAuditLog.create.mock.calls.map((c: any[]) => c[0].data);
        const doctorIds = calls.map((data: any) => data.doctorAccountId).sort();
        expect(doctorIds).toEqual(["d1", "d2"]);

        for (const data of calls) {
            expect(data).toEqual({
                userId: CLINIC_ID,
                doctorAccountId: expect.any(String),
                action: "AVAILABILITY_REMOVED",
                targetId: null,
            });
        }
    });

    it("não grava auditoria para médicas que não perderam linhas", async () => {
        rows = rows.filter((r) => r.doctorAccountId !== "d2");

        await updateProfile(FORM);

        const doctorIds = db.doctorAuditLog.create.mock.calls.map((c: any[]) => c[0].data.doctorAccountId);
        expect(doctorIds).toEqual(["d1"]);
    });

    it("não grava auditoria para a outra clínica", async () => {
        await updateProfile(FORM);

        const userIds = db.doctorAuditLog.create.mock.calls.map((c: any[]) => c[0].data.userId);
        expect(userIds.every((id: string) => id === CLINIC_ID)).toBe(true);
    });
});

describe("updateProfile: consultas não são alteradas", () => {
    it("não lê, altera nem apaga nenhum agendamento", async () => {
        await updateProfile(FORM);

        for (const method of Object.values(db.appointments)) {
            expect(method as jest.Mock).not.toHaveBeenCalled();
        }
    });
});

describe("updateProfile: bloqueio por data", () => {
    it("pega o advisory lock de cada data com linhas da clínica, em ordem crescente", async () => {
        rows.push(row("d1-late", "2030-06-10", "11:00", "d1", CLINIC_ID));

        await updateProfile(FORM);

        const keys = db.$executeRaw.mock.calls.map((call: any[]) => call[1]);
        expect(keys).toEqual([
            `${CLINIC_ID}:2030-06-03`,
            `${CLINIC_ID}:2030-06-04`,
            `${CLINIC_ID}:2030-06-10`,
        ]);
    });
});

describe("updateProfile: sessão e validação", () => {
    it("sem sessão retorna erro e não altera nada", async () => {
        mockGetClinicaId.mockResolvedValue(null);

        const result = await updateProfile(FORM);

        expect(result).toEqual({ error: "Usuário não identificado" });
        expect(db.user.update).not.toHaveBeenCalled();
        expect(db.doctorAvailability.deleteMany).not.toHaveBeenCalled();
    });

    it("dados inválidos retornam erro e não altera nada", async () => {
        const result = await updateProfile({ ...FORM, name: "" });

        expect(result).toHaveProperty("error", "Preencha os campos corretamente");
        expect(db.user.update).not.toHaveBeenCalled();
        expect(db.doctorAvailability.deleteMany).not.toHaveBeenCalled();
    });
});
