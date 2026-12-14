import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { computeBookableSlots } from "@/lib/partner/bookable-slots";

const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;


const CLINIC_UTC_OFFSET = "-03:00";

function brazilToday(): string {
    return new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}


function makeIsPast(date: string): (time: string) => boolean {
    const today = brazilToday();
    if (date < today) return () => true;
    if (date > today) return () => false;
    return (time) => new Date(`${date}T${time}:00${CLINIC_UTC_OFFSET}`).getTime() < Date.now();
}

export async function GET(request: NextRequest) {
    const { searchParams } = request.nextUrl;
    const userId = searchParams.get("userId");
    const serviceId = searchParams.get("serviceId");
    const dateParam = searchParams.get("date");

    if (!userId || !serviceId || !dateParam || !DATE_FORMAT.test(dateParam)) {
        return NextResponse.json({ error: "Parâmetros inválidos" }, { status: 400 });
    }

    const [year, monthNumber, day] = dateParam.split("-").map(Number);
    const dayStart = new Date(year, monthNumber - 1, day, 0, 0, 0, 0);

    if (
        dayStart.getFullYear() !== year ||
        dayStart.getMonth() !== monthNumber - 1 ||
        dayStart.getDate() !== day
    ) {
        return NextResponse.json({ error: "Data inválida" }, { status: 400 });
    }

    const dayEnd = new Date(year, monthNumber - 1, day, 23, 59, 59, 999);

    try {
        const clinic = await prisma.user.findFirst({
            where: { id: userId },
            select: { times: true, status: true },
        });

        if (!clinic) {
            return NextResponse.json({ error: "Clínica não encontrada" }, { status: 404 });
        }

        const service = await prisma.service.findFirst({
            where: {
                id: serviceId,
                userId,
                status: true,
                doctorAccountId: { not: null },
                doctorAccount: { is: { status: "ACTIVE" } },
            },
            select: { duration: true, doctorAccountId: true },
        });

        if (!service || !service.doctorAccountId) {
            return NextResponse.json({ error: "Serviço não encontrado" }, { status: 404 });
        }

        const doctorAccountId = service.doctorAccountId;

       
        const [availability, appointments] = await Promise.all([
            prisma.doctorAvailability.findMany({
                where: { doctorAccountId, date: new Date(`${dateParam}T00:00:00.000Z`) },
                select: { time: true },
            }),
            prisma.appointments.findMany({
                where: {
                    doctorAccountId,
                    AppointmentDate: { gte: dayStart, lte: dayEnd },
                    status: { not: "cancelled" },
                },
                select: { time: true, service: { select: { duration: true } } },
            }),
        ]);

        const slots = computeBookableSlots({
            clinicTimes: clinic.times,
            clinicActive: clinic.status,
            doctorTimes: availability.map((row) => row.time),
            durationMinutes: service.duration,
            bookedAppointments: appointments.map((apt) => ({
                start: apt.time,
                durationMinutes: apt.service.duration,
            })),
            isPast: makeIsPast(dateParam),
        });

        return NextResponse.json({
            slots,
            reason: slots.length === 0 ? "NO_AVAILABILITY" : null,
        });
    } catch (err) {
        console.error("Falha ao calcular horários do médico:", err instanceof Error ? err.message : err);
        return NextResponse.json({ error: "Erro interno ao buscar horários" }, { status: 500 });
    }
}
