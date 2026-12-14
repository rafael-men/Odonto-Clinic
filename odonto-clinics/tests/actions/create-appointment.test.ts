process.env.TZ = "America/Sao_Paulo";

jest.mock("@/lib/prisma", () => {
    const client: any = {
        user: { findFirst: jest.fn() },
        service: { findFirst: jest.fn() },
        doctorAvailability: { findMany: jest.fn() },
        appointments: { findMany: jest.fn(), create: jest.fn() },
        $executeRaw: jest.fn(),
    };
    client.$transaction = jest.fn((cb: any) => cb(client));
    return { __esModule: true, default: client };
});

jest.mock("@/lib/email", () => ({
    sendAppointmentConfirmationEmail: jest.fn().mockResolvedValue(true),
}));

import prisma from "@/lib/prisma";
import { createAppointment } from "../../src/app/clinica/[id]/_actions/create-appointment";

const mockPrisma = prisma as unknown as {
    user: { findFirst: jest.Mock };
    service: { findFirst: jest.Mock };
    doctorAvailability: { findMany: jest.Mock };
    appointments: { findMany: jest.Mock; create: jest.Mock };
    $executeRaw: jest.Mock;
    $transaction: jest.Mock;
};

const baseForm = {
    name: "Ana",
    email: "ana@exemplo.com",
    phone: "11999999999",
    time: "21:30",
    serviceId: "s1",
    clinicaId: "c1",
    paymentForm: "pix",
};

beforeEach(() => {
    jest.clearAllMocks();
    // Relógio fixo: 20/11/2026 12:00.
    jest.useFakeTimers({ now: new Date(2026, 10, 20, 12, 0) });

    mockPrisma.user.findFirst.mockResolvedValue({
        id: "c1",
        name: "Clínica Teste",
        status: true,
        times: ["09:00", "21:00", "21:30"],
    });
    mockPrisma.service.findFirst.mockResolvedValue({
        id: "s1",
        name: "Limpeza",
        duration: 30,
        doctorAccountId: "d1",
    });
    // Disponibilidade do médico cobre o slot pedido.
    mockPrisma.doctorAvailability.findMany.mockResolvedValue([{ id: "av1" }]);
    mockPrisma.appointments.findMany.mockResolvedValue([]);
    mockPrisma.appointments.create.mockResolvedValue({ id: "a1" });
});

afterEach(() => {
    jest.useRealTimers();
});

describe("createAppointment com data no formato YYYY-MM-DD", () => {
    it("grava o agendamento no dia escolhido, mesmo depois de 21h", async () => {
        const result = await createAppointment({ ...baseForm, date: "2026-11-23" });

        expect(result).toEqual({ data: { id: "a1" } });
        const created = mockPrisma.appointments.create.mock.calls[0][0];
        expect(created.data.AppointmentDate).toEqual(new Date(2026, 10, 23, 0, 0, 0, 0));
        expect(created.data.doctorAccountId).toBe("d1");
    });

    it("busca os agendamentos do dia escolhido, de 00:00 a 23:59", async () => {
        await createAppointment({ ...baseForm, date: "2026-11-23" });

        const query = mockPrisma.appointments.findMany.mock.calls[0][0];
        expect(query.where.AppointmentDate.gte).toEqual(new Date(2026, 10, 23, 0, 0, 0, 0));
        expect(query.where.AppointmentDate.lte).toEqual(new Date(2026, 10, 23, 23, 59, 59, 999));
    });

    it("rejeita data que não está no formato YYYY-MM-DD", async () => {
        const result = await createAppointment({ ...baseForm, date: "23/11/2026" });

        expect(result).toEqual({ error: "Data inválida" });
        expect(mockPrisma.appointments.create).not.toHaveBeenCalled();
    });

    it("rejeita data que não existe, como 2026-02-30", async () => {
        const result = await createAppointment({ ...baseForm, date: "2026-02-30" });

        expect(result).toEqual({ error: "Data inválida" });
        expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it("ignora agendamentos cancelados na checagem de conflito", async () => {
        await createAppointment({ ...baseForm, date: "2026-11-23" });

        const query = mockPrisma.appointments.findMany.mock.calls[0][0];
        expect(query.where.status).toEqual({ not: "cancelled" });
    });
});

describe("createAppointment: regras de negócio", () => {
    it("rejeita horário que já passou no mesmo dia", async () => {
        const result = await createAppointment({ ...baseForm, date: "2026-11-20", time: "09:00" });

        expect(result).toEqual({ error: "Não é possível agendar em um horário que já passou." });
        expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it("rejeita data passada", async () => {
        const result = await createAppointment({ ...baseForm, date: "2026-11-19" });

        expect(result).toEqual({ error: "Não é possível agendar em um horário que já passou." });
        expect(mockPrisma.appointments.create).not.toHaveBeenCalled();
    });

    it("rejeita serviço que não pertence à clínica ou não tem médico ativo", async () => {
        mockPrisma.service.findFirst.mockResolvedValue(null);

        const result = await createAppointment({ ...baseForm, date: "2026-11-23" });

        expect(result).toEqual({ error: "Serviço não encontrado" });
        expect(mockPrisma.service.findFirst.mock.calls[0][0].where).toMatchObject({
            id: "s1",
            userId: "c1",
            status: true,
            doctorAccountId: { not: null },
        });
        expect(mockPrisma.appointments.create).not.toHaveBeenCalled();
    });

    it("bloqueia horário que conflita com consulta do mesmo médico", async () => {
        mockPrisma.appointments.findMany.mockResolvedValue([
            { time: "21:00", service: { duration: 60 } },
        ]);

        const result = await createAppointment({ ...baseForm, date: "2026-11-23", time: "21:30" });

        expect(result).toEqual({ error: "Horário indisponível" });
        expect(mockPrisma.appointments.create).not.toHaveBeenCalled();
    });

    it("trava a agenda da clínica no dia antes de gravar", async () => {
        await createAppointment({ ...baseForm, date: "2026-11-23" });

        expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
        expect(mockPrisma.$executeRaw).toHaveBeenCalledTimes(1);
    });
});