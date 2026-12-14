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

const DAY = "2026-11-23";
const DAY_UTC = new Date(`${DAY}T00:00:00.000Z`);
const DAY_LOCAL_START = new Date(2026, 10, 23, 0, 0, 0, 0);
const CLINIC_TIMES = ["21:00", "21:30", "22:00", "22:30"];

const baseForm = {
    name: "Ana",
    email: "ana@exemplo.com",
    phone: "11999999999",
    date: DAY,
    time: "21:30",
    serviceId: "s1",
    clinicaId: "c1",
    paymentForm: "pix",
};

// Linhas em memória que os mocks consultam, filtradas pelos mesmos campos que a action envia.
let availabilityRows: { doctorAccountId: string; date: Date; time: string }[];
let appointmentRows: {
    doctorAccountId: string | null;
    AppointmentDate: Date;
    time: string;
    status: string;
    service: { duration: number };
}[];

function openSlots(doctorAccountId: string, times: string[]) {
    return times.map((time) => ({ doctorAccountId, date: DAY_UTC, time }));
}

function existingAppointment(doctorAccountId: string, time: string, duration: number) {
    return {
        doctorAccountId,
        AppointmentDate: DAY_LOCAL_START,
        time,
        status: "confirmed",
        service: { duration },
    };
}

beforeEach(() => {
    jest.clearAllMocks();
    // Relógio fixo: 20/11/2026 12:00.
    jest.useFakeTimers({ now: new Date(2026, 10, 20, 12, 0) });

    availabilityRows = openSlots("d1", CLINIC_TIMES);
    appointmentRows = [];

    mockPrisma.user.findFirst.mockResolvedValue({
        id: "c1",
        name: "Clínica Teste",
        status: true,
        times: CLINIC_TIMES,
    });
    mockPrisma.service.findFirst.mockResolvedValue({
        id: "s1",
        name: "Limpeza",
        duration: 30,
        doctorAccountId: "d1",
    });
    mockPrisma.doctorAvailability.findMany.mockImplementation(async ({ where }: any) =>
        availabilityRows
            .filter(
                (row) =>
                    row.doctorAccountId === where.doctorAccountId &&
                    row.date.getTime() === where.date.getTime() &&
                    where.time.in.includes(row.time)
            )
            .map((row) => ({ id: `${row.doctorAccountId}-${row.time}` }))
    );
    mockPrisma.appointments.findMany.mockImplementation(async ({ where }: any) =>
        appointmentRows.filter(
            (row) =>
                row.doctorAccountId === where.doctorAccountId &&
                row.AppointmentDate >= where.AppointmentDate.gte &&
                row.AppointmentDate <= where.AppointmentDate.lte &&
                row.status !== where.status.not
        )
    );
    mockPrisma.appointments.create.mockResolvedValue({ id: "a1" });
});

afterEach(() => {
    jest.useRealTimers();
});

describe("createAppointment com médico: disponibilidade e conflitos", () => {
    it("retorna 'Serviço não encontrado' quando o serviço não tem médico", async () => {
        mockPrisma.service.findFirst.mockResolvedValue(null);

        const result = await createAppointment(baseForm);

        expect(result).toEqual({ error: "Serviço não encontrado" });
        expect(mockPrisma.service.findFirst).toHaveBeenCalledWith({
            where: expect.objectContaining({
                id: "s1",
                userId: "c1",
                doctorAccountId: { not: null },
            }),
        });
        expect(mockPrisma.appointments.create).not.toHaveBeenCalled();
    });

    it("retorna 'Horário indisponível' quando o horário não está na disponibilidade do médico", async () => {
        availabilityRows = openSlots("d1", ["21:00"]);

        const result = await createAppointment({ ...baseForm, time: "21:30" });

        expect(result).toEqual({ error: "Horário indisponível" });
        expect(mockPrisma.appointments.create).not.toHaveBeenCalled();
    });

    it("retorna 'Horário indisponível' quando um slot coberto fica fora do horário da clínica", async () => {
        mockPrisma.user.findFirst.mockResolvedValue({
            id: "c1",
            name: "Clínica Teste",
            status: true,
            times: ["21:00", "21:30"],
        });
        mockPrisma.service.findFirst.mockResolvedValue({
            id: "s1",
            name: "Consulta longa",
            duration: 60,
            doctorAccountId: "d1",
        });
        availabilityRows = openSlots("d1", ["21:30", "22:00"]);

        // 21:30 + 60 min cobre 21:30 e 22:00, e 22:00 não existe em User.times.
        const result = await createAppointment({ ...baseForm, time: "21:30" });

        expect(result).toEqual({ error: "Horário indisponível" });
        expect(mockPrisma.appointments.create).not.toHaveBeenCalled();
    });

    it("retorna 'Horário indisponível' quando um slot coberto falta na disponibilidade do médico", async () => {
        mockPrisma.service.findFirst.mockResolvedValue({
            id: "s1",
            name: "Consulta longa",
            duration: 60,
            doctorAccountId: "d1",
        });
        availabilityRows = openSlots("d1", ["21:30"]);

        // O médico cobre 21:30, mas não 22:00.
        const result = await createAppointment({ ...baseForm, time: "21:30" });

        expect(result).toEqual({ error: "Horário indisponível" });
        expect(mockPrisma.appointments.create).not.toHaveBeenCalled();
    });

    it("retorna 'Horário indisponível' quando há sobreposição com o mesmo médico", async () => {
        // Consulta de 60 min do mesmo médico começando 21:00 ocupa 21:00 a 22:00.
        appointmentRows = [existingAppointment("d1", "21:00", 60)];
        availabilityRows = openSlots("d1", ["21:30"]);

        const result = await createAppointment({ ...baseForm, time: "21:30" });

        expect(result).toEqual({ error: "Horário indisponível" });
        expect(mockPrisma.appointments.create).not.toHaveBeenCalled();
    });

    it("cria a consulta quando a sobreposição é com outro médico", async () => {
        // Outro médico (d2) tem consulta às 21:30, mas o horário está livre para d1.
        appointmentRows = [existingAppointment("d2", "21:30", 30)];
        availabilityRows = openSlots("d1", ["21:30"]);

        const result = await createAppointment({ ...baseForm, time: "21:30" });

        expect(result).toEqual({ data: { id: "a1" } });
        expect(mockPrisma.appointments.create).toHaveBeenCalledTimes(1);
    });

    it("grava doctorAccountId do serviço no agendamento criado", async () => {
        availabilityRows = openSlots("d1", ["21:30"]);

        const result = await createAppointment({ ...baseForm, time: "21:30" });

        expect(result).toEqual({ data: { id: "a1" } });
        const created = mockPrisma.appointments.create.mock.calls[0][0];
        expect(created.data.doctorAccountId).toBe("d1");
        expect(created.data.serviceId).toBe("s1");
        expect(created.data.userId).toBe("c1");
    });

    it("retorna 'Agendamento indisponível no momento' quando a clínica está inativa e não cria linha", async () => {
        mockPrisma.user.findFirst.mockResolvedValue({
            id: "c1",
            name: "Clínica Teste",
            status: false,
            times: CLINIC_TIMES,
        });

        const result = await createAppointment(baseForm);

        expect(result).toEqual({ error: "Agendamento indisponível no momento" });
        expect(mockPrisma.appointments.create).not.toHaveBeenCalled();
    });
});
