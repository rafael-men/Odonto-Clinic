import prisma from "@/lib/prisma";
import { requireDoctor } from "@/lib/auth-guards";
import { setAvailability } from "@/app/partner/dashboard/_actions/set-availability";
import {
    createDoctorService,
    updateDoctorService,
    deactivateDoctorService,
} from "@/app/partner/dashboard/_actions/doctor-services";

jest.mock("@/lib/prisma", () => {
    const client: any = {
        user: { findUnique: jest.fn() },
        doctorAvailability: { createMany: jest.fn(), findUnique: jest.fn(), deleteMany: jest.fn() },
        appointments: { findMany: jest.fn() },
        doctorAuditLog: { create: jest.fn() },
        service: { create: jest.fn(), updateMany: jest.fn(), findFirst: jest.fn() },
        $executeRaw: jest.fn(),
    };
    client.$transaction = jest.fn((fn: (tx: any) => unknown) => fn(client));
    return { __esModule: true, default: client };
});

jest.mock("@/lib/auth-guards", () => ({ requireDoctor: jest.fn() }));

jest.mock("@/lib/authorization", () => {
    class AuthorizationError extends Error {
        readonly code: string;
        constructor(code: string) {
            super(code);
            this.code = code;
        }
    }
    return { AuthorizationError };
});

type AvailabilityRow = { id: string; date: Date; time: string; doctorAccountId: string };
type ServiceRow = {
    id: string;
    name: string;
    price: number;
    duration: number;
    status: boolean;
    userId: string;
    doctorAccountId: string | null;
};

const CLINIC_ID = "clinic-1";
const DOCTOR_ID = "doctor-1";
const OTHER_DOCTOR_ID = "doctor-2";
const DOCTOR = { id: DOCTOR_ID, clinicaId: CLINIC_ID, name: "Dra. Ana" };
// Data futura, para não cair na regra de data passada.
const FUTURE_DATE = "2099-06-15";
const CLINIC_INACTIVE_AVAILABILITY =
    "A clínica está com o agendamento desativado. Não é possível alterar horários.";
const CLINIC_INACTIVE_SERVICE =
    "A clínica está com o agendamento desativado. Não é possível alterar serviços.";

const db = prisma as any;
const mockRequireDoctor = requireDoctor as unknown as jest.Mock;

let clinic: { status: boolean; times: string[] };
let availabilityRows: AvailabilityRow[];
let bookedAppointments: Array<{ time: string; service: { duration: number } }>;
let services: ServiceRow[];
let nextId: number;

function sameSlot(row: AvailabilityRow, doctorAccountId: string, date: Date, time: string): boolean {
    return row.doctorAccountId === doctorAccountId && row.date.getTime() === date.getTime() && row.time === time;
}

function matchesWhere(row: ServiceRow, where: Record<string, unknown>): boolean {
    const fields = row as unknown as Record<string, unknown>;
    return Object.entries(where).every(([key, value]) => fields[key] === value);
}

function seedService(overrides: Partial<ServiceRow> = {}): ServiceRow {
    const row: ServiceRow = {
        id: `svc-${nextId++}`,
        name: "Limpeza",
        price: 150,
        duration: 30,
        status: true,
        userId: CLINIC_ID,
        doctorAccountId: DOCTOR_ID,
        ...overrides,
    };
    services.push(row);
    return row;
}

function auditActions(): string[] {
    return db.doctorAuditLog.create.mock.calls.map((call: any[]) => call[0].data.action);
}

beforeEach(() => {
    jest.clearAllMocks();
    nextId = 1;
    clinic = { status: true, times: ["08:00", "08:30", "09:00"] };
    availabilityRows = [];
    bookedAppointments = [];
    services = [];

    mockRequireDoctor.mockResolvedValue(DOCTOR);
    db.$transaction.mockImplementation((fn: (tx: any) => unknown) => fn(db));
    db.$executeRaw.mockResolvedValue(0);

    db.user.findUnique.mockImplementation(async () => clinic);
    db.appointments.findMany.mockImplementation(async () => bookedAppointments);
    db.doctorAuditLog.create.mockResolvedValue({});

    db.doctorAvailability.createMany.mockImplementation(async ({ data, skipDuplicates }: any) => {
        let count = 0;
        for (const item of data) {
            const exists = availabilityRows.some((row) =>
                sameSlot(row, item.doctorAccountId, item.date, item.time),
            );
            if (exists) {
                if (skipDuplicates) continue;
                throw Object.assign(new Error("Unique constraint"), { code: "P2002" });
            }
            availabilityRows.push({
                id: `av-${nextId++}`,
                date: item.date,
                time: item.time,
                doctorAccountId: item.doctorAccountId,
            });
            count++;
        }
        return { count };
    });
    db.doctorAvailability.findUnique.mockImplementation(async ({ where }: any) => {
        const { doctorAccountId, date, time } = where.doctorAccountId_date_time;
        const row = availabilityRows.find((r) => sameSlot(r, doctorAccountId, date, time));
        return row ? { id: row.id } : null;
    });
    db.doctorAvailability.deleteMany.mockImplementation(async ({ where }: any) => {
        const before = availabilityRows.length;
        availabilityRows = availabilityRows.filter((row) => row.id !== where.id);
        return { count: before - availabilityRows.length };
    });

    db.service.create.mockImplementation(async ({ data }: any) => {
        const row: ServiceRow = { id: `svc-${nextId++}`, ...data };
        services.push(row);
        return { id: row.id };
    });
    db.service.updateMany.mockImplementation(async ({ where, data }: any) => {
        const targets = services.filter((row) => matchesWhere(row, where));
        targets.forEach((row) => Object.assign(row, data));
        return { count: targets.length };
    });
    db.service.findFirst.mockImplementation(async ({ where }: any) => {
        const row = services.find((r) => matchesWhere(r, where));
        return row ? { id: row.id } : null;
    });
});

describe("setAvailability", () => {
    it("retorna OUT_OF_HOURS e não grava quando o horário não está em User.times", async () => {
        const result = await setAvailability({ date: FUTURE_DATE, time: "23:00", available: true });

        expect(result).toEqual({ error: "Horário fora do funcionamento da clínica", code: "OUT_OF_HOURS" });
        expect(db.doctorAvailability.createMany).not.toHaveBeenCalled();
        expect(availabilityRows).toHaveLength(0);
        expect(db.doctorAuditLog.create).not.toHaveBeenCalled();
    });

    it("marcar e depois desmarcar deixa zero linhas", async () => {
        await expect(setAvailability({ date: FUTURE_DATE, time: "08:00", available: true })).resolves.toEqual({
            data: { available: true, changed: true },
        });
        expect(availabilityRows).toHaveLength(1);

        await expect(setAvailability({ date: FUTURE_DATE, time: "08:00", available: false })).resolves.toEqual({
            data: { available: false, changed: true },
        });
        expect(availabilityRows).toHaveLength(0);
    });

    it("desmarcar horário com consulta não cancelada retorna SLOT_BOOKED e mantém a linha", async () => {
        await setAvailability({ date: FUTURE_DATE, time: "08:30", available: true });
        // Consulta de 60 min às 08:00 cobre os slots 08:00 e 08:30.
        bookedAppointments = [{ time: "08:00", service: { duration: 60 } }];

        const result = await setAvailability({ date: FUTURE_DATE, time: "08:30", available: false });

        expect(result).toEqual({ error: "Horário com consulta marcada", code: "SLOT_BOOKED" });
        expect(availabilityRows).toHaveLength(1);
        expect(db.appointments.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({ doctorAccountId: DOCTOR_ID, status: { not: "cancelled" } }),
            }),
        );
    });

    it("retorna CLINIC_INACTIVE quando a clínica está inativa", async () => {
        clinic.status = false;

        const result = await setAvailability({ date: FUTURE_DATE, time: "08:00", available: true });

        expect(result).toEqual({ error: CLINIC_INACTIVE_AVAILABILITY, code: "CLINIC_INACTIVE" });
        expect(db.doctorAvailability.createMany).not.toHaveBeenCalled();
        expect(availabilityRows).toHaveLength(0);
    });

    it("grava auditoria uma vez por mudança de estado e não em clique repetido", async () => {
        await setAvailability({ date: FUTURE_DATE, time: "08:00", available: true });
        await expect(setAvailability({ date: FUTURE_DATE, time: "08:00", available: true })).resolves.toEqual({
            data: { available: true, changed: false },
        });
        expect(auditActions()).toEqual(["AVAILABILITY_ADDED"]);
        expect(db.doctorAuditLog.create.mock.calls[0][0].data).toEqual({
            userId: CLINIC_ID,
            doctorAccountId: DOCTOR_ID,
            action: "AVAILABILITY_ADDED",
            targetId: expect.any(String),
        });

        await setAvailability({ date: FUTURE_DATE, time: "08:00", available: false });
        await expect(setAvailability({ date: FUTURE_DATE, time: "08:00", available: false })).resolves.toEqual({
            data: { available: false, changed: false },
        });
        expect(auditActions()).toEqual(["AVAILABILITY_ADDED", "AVAILABILITY_REMOVED"]);
    });
});

describe("createDoctorService", () => {
    it("cria o serviço na clínica do médico e grava SERVICE_CREATED", async () => {
        const result = await createDoctorService({ name: "Limpeza", price: 150, duration: 30 });

        expect(result).toEqual({ data: { id: expect.any(String) } });
        expect(services).toEqual([
            expect.objectContaining({ name: "Limpeza", userId: CLINIC_ID, doctorAccountId: DOCTOR_ID }),
        ]);
        expect(db.doctorAuditLog.create.mock.calls[0][0].data).toEqual({
            userId: CLINIC_ID,
            doctorAccountId: DOCTOR_ID,
            action: "SERVICE_CREATED",
            targetId: services[0].id,
        });
    });

    it("retorna 'Serviço já cadastrado' quando o nome já existe (P2002)", async () => {
        db.service.create.mockRejectedValueOnce(Object.assign(new Error("Unique constraint"), { code: "P2002" }));

        await expect(createDoctorService({ name: "Limpeza", price: 150, duration: 30 })).resolves.toEqual({
            error: "Serviço já cadastrado",
            code: "SERVICE_DUPLICATE",
        });
        expect(db.doctorAuditLog.create).not.toHaveBeenCalled();
    });

    it("cria serviço mesmo com a clínica inativa, pois o agendamento não bloqueia a criação", async () => {
        clinic.status = false;

        await expect(createDoctorService({ name: "Limpeza", price: 150, duration: 30 })).resolves.toEqual({
            data: { id: expect.any(String) },
        });
        expect(services).toHaveLength(1);
        expect(auditActions()).toEqual(["SERVICE_CREATED"]);
    });
});

describe("updateDoctorService", () => {
    it("retorna CLINIC_INACTIVE e não altera o serviço quando a clínica está inativa", async () => {
        const row = seedService();
        clinic.status = false;

        await expect(
            updateDoctorService({ serviceId: row.id, name: "Limpeza completa", price: 200, duration: 60 }),
        ).resolves.toEqual({ error: CLINIC_INACTIVE_SERVICE, code: "CLINIC_INACTIVE" });
        expect(row.name).toBe("Limpeza");
    });

    it("atualiza serviço do próprio médico e grava SERVICE_UPDATED", async () => {
        const row = seedService();

        const result = await updateDoctorService({ serviceId: row.id, name: "Limpeza completa", price: 200, duration: 60 });

        expect(result).toEqual({ data: { id: row.id } });
        expect(row).toMatchObject({ name: "Limpeza completa", price: 200, duration: 60 });
        expect(auditActions()).toEqual(["SERVICE_UPDATED"]);
    });

    it("id de outro médico retorna 'Serviço não encontrado' e não altera nada", async () => {
        const other = seedService({ doctorAccountId: OTHER_DOCTOR_ID });

        const result = await updateDoctorService({ serviceId: other.id, name: "Outro nome", price: 10, duration: 30 });

        expect(result).toEqual({ error: "Serviço não encontrado", code: "NOT_FOUND" });
        expect(db.service.updateMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: other.id, doctorAccountId: DOCTOR_ID } }),
        );
        expect(other.name).toBe("Limpeza");
        expect(db.doctorAuditLog.create).not.toHaveBeenCalled();
    });
});

describe("deactivateDoctorService", () => {
    it("desativa o serviço e grava SERVICE_DEACTIVATED só na primeira vez", async () => {
        const row = seedService();

        await expect(deactivateDoctorService({ serviceId: row.id })).resolves.toEqual({ data: { id: row.id } });
        expect(row.status).toBe(false);

        await expect(deactivateDoctorService({ serviceId: row.id })).resolves.toEqual({ data: { id: row.id } });
        expect(auditActions()).toEqual(["SERVICE_DEACTIVATED"]);
    });

    it("id de outro médico retorna 'Serviço não encontrado' e mantém o serviço ativo", async () => {
        const other = seedService({ doctorAccountId: OTHER_DOCTOR_ID });

        await expect(deactivateDoctorService({ serviceId: other.id })).resolves.toEqual({
            error: "Serviço não encontrado",
            code: "NOT_FOUND",
        });
        expect(other.status).toBe(true);
        expect(db.doctorAuditLog.create).not.toHaveBeenCalled();
    });
});
