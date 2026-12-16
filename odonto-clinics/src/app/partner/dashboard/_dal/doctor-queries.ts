import prisma from "@/lib/prisma";
import { requireDoctor } from "@/lib/auth-guards";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

// Each query reads the doctor id from the session. No caller passes a doctor id.

export async function getDoctorAppointments() {
    const session = await requireDoctor();
    return prisma.appointments.findMany({
        where: { doctorAccountId: session.id },
        orderBy: [{ AppointmentDate: "asc" }, { time: "asc" }],
        select: {
            id: true,
            AppointmentDate: true,
            time: true,
            name: true,
            phone: true,
            email: true,
            status: true,
            service: { select: { name: true, duration: true } },
        },
    });
}

// `date` is a calendar day in YYYY-MM-DD form. The column is a DATE, so it is stored at UTC midnight.
export async function getAvailabilityForDate(date: string) {
    const day = new Date(`${date}T00:00:00.000Z`);
    if (!DATE_KEY.test(date) || day.toISOString().slice(0, 10) !== date) {
        throw new Error("INVALID_DATE");
    }
    const session = await requireDoctor();
    return prisma.doctorAvailability.findMany({
        where: { doctorAccountId: session.id, date: day },
        orderBy: { time: "asc" },
        select: { time: true },
    });
}

// Includes inactive services (status false). Public listing filters them out elsewhere.
export async function getDoctorServices() {
    const session = await requireDoctor();
    return prisma.service.findMany({
        where: { doctorAccountId: session.id },
        orderBy: { name: "asc" },
        select: { id: true, name: true, price: true, duration: true, status: true },
    });
}
