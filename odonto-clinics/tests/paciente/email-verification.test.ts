jest.mock("@/lib/prisma", () => {
    const client: any = {
        patient: { updateMany: jest.fn() },
        emailVerificationToken: {
            findUnique: jest.fn(),
            create: jest.fn(),
            delete: jest.fn(),
            deleteMany: jest.fn(),
        },
        appointments: { findFirst: jest.fn(), updateMany: jest.fn() },
    };
    client.$transaction = jest.fn((ops: Promise<unknown>[]) => Promise.all(ops));
    return { __esModule: true, default: client };
});

jest.mock("@/lib/email", () => ({
    sendPatientVerificationEmail: jest.fn().mockResolvedValue(true),
    sendCancellationEmail: jest.fn().mockResolvedValue(true),
}));

jest.mock("@/app/paciente/_actions/auth", () => ({ getPatientSession: jest.fn() }));

jest.mock("@/lib/rate-limit", () => ({
    enforceRateLimit: jest.fn().mockResolvedValue(null),
    getClientIp: jest.fn().mockResolvedValue("1.1.1.1"),
    tooManyAttemptsMessage: jest.fn().mockReturnValue("bloqueado"),
}));

import prisma from "@/lib/prisma";
import { sendPatientVerificationEmail } from "@/lib/email";
import { getPatientSession } from "@/app/paciente/_actions/auth";
import { cancelAppointment } from "@/app/paciente/_actions/cancel-appointment";
import { verifyPatientEmail, resendPatientVerification } from "@/app/paciente/_actions/verify-email";
import { issuePatientVerification, hashToken } from "@/lib/patient-verification";

const db = prisma as any;
const mockSession = getPatientSession as unknown as jest.Mock;

beforeEach(() => {
    jest.clearAllMocks();
});

describe("issuePatientVerification", () => {
    it("guarda só o hash do token e envia o token original por e-mail", async () => {
        await issuePatientVerification("a@x.com", "Ana");

        const created = db.emailVerificationToken.create.mock.calls[0][0].data;
        const sent = (sendPatientVerificationEmail as jest.Mock).mock.calls[0][2];
        expect(created.token).toBe(hashToken(sent));
        expect(created.token).not.toBe(sent);
    });
});

describe("verifyPatientEmail", () => {
    it("confirma o e-mail com token válido e apaga o token", async () => {
        db.emailVerificationToken.findUnique.mockResolvedValue({
            email: "a@x.com",
            expiresAt: new Date(Date.now() + 60_000),
        });

        const result = await verifyPatientEmail("token-valido");

        expect(result).toEqual({ success: true });
        expect(db.patient.updateMany).toHaveBeenCalledWith({
            where: { email: "a@x.com", emailVerified: null },
            data: { emailVerified: expect.any(Date) },
        });
        expect(db.emailVerificationToken.delete).toHaveBeenCalledWith({
            where: { token: hashToken("token-valido") },
        });
    });

    it("recusa token expirado sem confirmar o e-mail", async () => {
        db.emailVerificationToken.findUnique.mockResolvedValue({
            email: "a@x.com",
            expiresAt: new Date(Date.now() - 60_000),
        });

        const result = await verifyPatientEmail("token-antigo");

        expect(result).toHaveProperty("error");
        expect(db.patient.updateMany).not.toHaveBeenCalled();
    });

    it("recusa token desconhecido e token vazio", async () => {
        db.emailVerificationToken.findUnique.mockResolvedValue(null);

        await expect(verifyPatientEmail("inventado")).resolves.toHaveProperty("error");
        await expect(verifyPatientEmail("")).resolves.toHaveProperty("error");
        expect(db.patient.updateMany).not.toHaveBeenCalled();
    });
});

describe("cancelAppointment com e-mail não confirmado", () => {
    it("bloqueia o cancelamento e não consulta nem altera a consulta", async () => {
        mockSession.mockResolvedValue({ id: "p1", name: "Ana", email: "a@x.com", phone: null, emailVerified: false });

        const result = await cancelAppointment("ap1");

        expect(result).toEqual({ error: "Confirme seu e-mail antes de cancelar consultas." });
        expect(db.appointments.findFirst).not.toHaveBeenCalled();
        expect(db.appointments.updateMany).not.toHaveBeenCalled();
    });

    it("permite o cancelamento quando o e-mail está confirmado", async () => {
        mockSession.mockResolvedValue({ id: "p1", name: "Ana", email: "a@x.com", phone: null, emailVerified: true });
        db.appointments.findFirst.mockResolvedValue({
            id: "ap1",
            status: "confirmed",
            AppointmentDate: new Date("2099-01-01T00:00:00Z"),
            time: "10:00",
            name: "Ana",
            email: "a@x.com",
            service: { name: "Limpeza" },
            user: { name: "Clínica" },
        });
        db.appointments.updateMany.mockResolvedValue({ count: 1 });

        const result = await cancelAppointment("ap1");

        expect(result).toEqual({ success: true });
        expect(db.appointments.updateMany).toHaveBeenCalled();
    });
});

describe("resendPatientVerification", () => {
    it("envia novo link quando o e-mail ainda não foi confirmado", async () => {
        mockSession.mockResolvedValue({ id: "p1", name: "Ana", email: "a@x.com", phone: null, emailVerified: false });

        const result = await resendPatientVerification();

        expect(result).toEqual({ success: true });
        expect(db.emailVerificationToken.create).toHaveBeenCalled();
    });

    it("não envia nada quando o e-mail já está confirmado", async () => {
        mockSession.mockResolvedValue({ id: "p1", name: "Ana", email: "a@x.com", phone: null, emailVerified: true });

        const result = await resendPatientVerification();

        expect(result).toEqual({ success: true });
        expect(db.emailVerificationToken.create).not.toHaveBeenCalled();
    });
});