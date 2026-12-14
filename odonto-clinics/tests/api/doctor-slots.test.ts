/** @jest-environment node */

import { NextRequest } from "next/server";
import { GET } from "@/app/api/schedule/doctor-slots/route";
import { computeBookableSlots } from "@/lib/partner/bookable-slots";
import prisma from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({
    __esModule: true,
    default: {
        user: { findFirst: jest.fn() },
        service: { findFirst: jest.fn() },
        doctorAvailability: { findMany: jest.fn() },
        appointments: { findMany: jest.fn() },
    },
}));

const db = prisma as unknown as {
    user: { findFirst: jest.Mock };
    service: { findFirst: jest.Mock };
    doctorAvailability: { findMany: jest.Mock };
    appointments: { findMany: jest.Mock };
};


const FUTURE_DATE = "2099-06-10";

function makeRequest(query: Record<string, string>) {
    const params = new URLSearchParams(query).toString();
    return new NextRequest(`http://localhost/api/schedule/doctor-slots?${params}`, {
        headers: { host: "localhost" },
    });
}

const validQuery = { userId: "clinic-1", serviceId: "service-1", date: FUTURE_DATE };

beforeEach(() => {
    jest.clearAllMocks();
});

describe("GET /api/schedule/doctor-slots", () => {
    it("retorna 400 para data fora do formato AAAA-MM-DD", async () => {
        const response = await GET(makeRequest({ ...validQuery, date: "10/06/2099" }));

        expect(response.status).toBe(400);
        expect(db.service.findFirst).not.toHaveBeenCalled();
    });

    it("retorna 400 para data que não existe no calendário", async () => {
        const response = await GET(makeRequest({ ...validQuery, date: "2099-02-30" }));

        expect(response.status).toBe(400);
        expect(db.service.findFirst).not.toHaveBeenCalled();
    });

    it("retorna 404 quando o serviço não tem médico vinculado", async () => {
        db.user.findFirst.mockResolvedValue({ times: ["09:00"], status: true });
        db.service.findFirst.mockResolvedValue(null);

        const response = await GET(makeRequest(validQuery));

        expect(response.status).toBe(404);
        await expect(response.json()).resolves.toEqual({ error: "Serviço não encontrado" });
        expect(db.service.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({ doctorAccountId: { not: null } }),
            }),
        );
        expect(db.doctorAvailability.findMany).not.toHaveBeenCalled();
    });

    it("retorna 404 quando o serviço encontrado não tem doctorAccountId", async () => {
        db.user.findFirst.mockResolvedValue({ times: ["09:00"], status: true });
        db.service.findFirst.mockResolvedValue({ duration: 30, doctorAccountId: null });

        const response = await GET(makeRequest(validQuery));

        expect(response.status).toBe(404);
    });

    it("retorna 200 com lista vazia e reason NO_AVAILABILITY quando o médico não tem disponibilidade", async () => {
        db.user.findFirst.mockResolvedValue({ times: ["09:00", "09:30"], status: true });
        db.service.findFirst.mockResolvedValue({ duration: 30, doctorAccountId: "doctor-1" });
        db.doctorAvailability.findMany.mockResolvedValue([]);
        db.appointments.findMany.mockResolvedValue([]);

        const response = await GET(makeRequest(validQuery));

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({ slots: [], reason: "NO_AVAILABILITY" });
    });

    it("retorna só horários que passam em computeBookableSlots", async () => {
        const clinicTimes = ["09:00", "09:30", "10:00", "10:30", "11:00"];
        const doctorTimes = ["08:00", "09:00", "09:30", "10:00", "10:30"];
        const bookedAppointments = [{ start: "09:30", durationMinutes: 30 }];

        db.user.findFirst.mockResolvedValue({ times: clinicTimes, status: true });
        db.service.findFirst.mockResolvedValue({ duration: 60, doctorAccountId: "doctor-1" });
        db.doctorAvailability.findMany.mockResolvedValue(
            doctorTimes.map((time) => ({ time })),
        );
        db.appointments.findMany.mockResolvedValue(
            bookedAppointments.map((apt) => ({
                time: apt.start,
                service: { duration: apt.durationMinutes },
            })),
        );

        const response = await GET(makeRequest(validQuery));
        const body = await response.json();

        const expected = computeBookableSlots({
            clinicTimes,
            clinicActive: true,
            doctorTimes,
            durationMinutes: 60,
            bookedAppointments,
            isPast: () => false,
        });

        // 09:00 e 09:30 colidem com a consulta das 09:30; 10:30 precisa de 11:00, que o médico não tem.
        expect(expected).toEqual(["10:00"]);
        expect(body.slots).toEqual(expected);
        expect(body.reason).toBeNull();
    });
});
