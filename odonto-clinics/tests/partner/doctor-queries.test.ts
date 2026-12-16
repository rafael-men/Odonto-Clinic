/** @jest-environment node */
import prisma from "@/lib/prisma";
import { requireDoctor } from "@/lib/auth-guards";
import {
    getDoctorAppointments,
    getAvailabilityForDate,
    getDoctorServices,
} from "@/app/partner/dashboard/_dal/doctor-queries";

jest.mock("@/lib/prisma", () => ({
    __esModule: true,
    default: {
        appointments: { findMany: jest.fn() },
        doctorAvailability: { findMany: jest.fn() },
        service: { findMany: jest.fn() },
    },
}));
jest.mock("@/lib/auth-guards", () => ({ requireDoctor: jest.fn() }));

const DOCTOR_ID = "doctor-session-1";
const db = prisma as any;
const mockRequireDoctor = requireDoctor as unknown as jest.Mock;

beforeEach(() => {
    jest.clearAllMocks();
    mockRequireDoctor.mockResolvedValue({ id: DOCTOR_ID, clinicaId: "clinic-1", name: "Ana" });
    db.appointments.findMany.mockResolvedValue([]);
    db.doctorAvailability.findMany.mockResolvedValue([]);
    db.service.findMany.mockResolvedValue([]);
});

describe("getDoctorAppointments", () => {
    it("filters by the session doctor id and orders by date then time", async () => {
        await getDoctorAppointments();
        const arg = db.appointments.findMany.mock.calls[0][0];
        expect(arg.where).toEqual({ doctorAccountId: DOCTOR_ID });
        expect(arg.orderBy).toEqual([{ AppointmentDate: "asc" }, { time: "asc" }]);
    });

    it("selects only the listed fields and no patient or doctor secrets", async () => {
        await getDoctorAppointments();
        const { select } = db.appointments.findMany.mock.calls[0][0];
        expect(Object.keys(select).sort()).toEqual(
            ["AppointmentDate", "email", "id", "name", "phone", "service", "status", "time"],
        );
        expect(select.service).toEqual({ select: { name: true, duration: true } });
    });
});

describe("getAvailabilityForDate", () => {
    it("filters by the session doctor id and the UTC midnight of the date", async () => {
        await getAvailabilityForDate("2026-05-04");
        const arg = db.doctorAvailability.findMany.mock.calls[0][0];
        expect(arg.where.doctorAccountId).toBe(DOCTOR_ID);
        expect(arg.where.date).toEqual(new Date("2026-05-04T00:00:00.000Z"));
    });

    it("rejects a malformed or impossible date without querying", async () => {
        await expect(getAvailabilityForDate("2026-02-31")).rejects.toThrow("INVALID_DATE");
        await expect(getAvailabilityForDate("04/05/2026")).rejects.toThrow("INVALID_DATE");
        expect(db.doctorAvailability.findMany).not.toHaveBeenCalled();
    });
});

describe("getDoctorServices", () => {
    it("filters by the session doctor id and does not filter out inactive services", async () => {
        await getDoctorServices();
        const arg = db.service.findMany.mock.calls[0][0];
        expect(arg.where).toEqual({ doctorAccountId: DOCTOR_ID });
        expect(arg.select).toEqual({ id: true, name: true, price: true, duration: true, status: true });
    });
});

describe("doctor queries without a valid session", () => {
    it("propagates the guard error and runs no query", async () => {
        mockRequireDoctor.mockRejectedValue(new Error("UNAUTHENTICATED"));
        await expect(getDoctorAppointments()).rejects.toThrow("UNAUTHENTICATED");
        await expect(getAvailabilityForDate("2026-05-04")).rejects.toThrow("UNAUTHENTICATED");
        await expect(getDoctorServices()).rejects.toThrow("UNAUTHENTICATED");
        expect(db.appointments.findMany).not.toHaveBeenCalled();
        expect(db.doctorAvailability.findMany).not.toHaveBeenCalled();
        expect(db.service.findMany).not.toHaveBeenCalled();
    });
});
