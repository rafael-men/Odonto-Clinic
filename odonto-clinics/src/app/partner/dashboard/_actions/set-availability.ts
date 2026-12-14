'use server'

import prisma from "@/lib/prisma";
import { z } from "zod";
import { AuthorizationError } from "@/lib/authorization";
import { requireDoctor } from "@/lib/auth-guards";
import { writeDoctorAudit } from "@/lib/partner/audit";
import { SLOT_MINUTES } from "@/lib/partner/bookable-slots";

const SetAvailabilitySchema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
    time: z.string().regex(/^\d{2}:\d{2}$/, "Horário inválido"),
    available: z.boolean(),
});

export type SetAvailabilityInput = z.input<typeof SetAvailabilitySchema>;

export type SetAvailabilityResult =
    | { data: { available: boolean; changed: boolean } }
    | { error: string; code: string };

type Outcome =
    | { error: string; code: string }
    | { available: boolean; changed: boolean };

const CLINIC_INACTIVE_MESSAGE = "A clínica está com o agendamento desativado. Não é possível alterar horários.";

function toMinutes(time: string): number {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
}

function isRealDate(date: string): boolean {
    const parsed = new Date(`${date}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

// Data de hoje em São Paulo (YYYY-MM-DD). Comparar strings nesse formato ordena por data.
function todayInBrazil(): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

export async function setAvailability(input: SetAvailabilityInput): Promise<SetAvailabilityResult> {
    let session;
    try {
        session = await requireDoctor();
    } catch (err) {
        if (err instanceof AuthorizationError) return { error: "Não autorizado", code: "UNAUTHENTICATED" };
        throw err;
    }

    const parsed = SetAvailabilitySchema.safeParse(input);
    if (!parsed.success) return { error: parsed.error.issues[0].message, code: "VALIDATION" };

    const { date, time, available } = parsed.data;
    if (!isRealDate(date)) return { error: "Data inválida", code: "VALIDATION" };

    const [year, month, day] = date.split("-").map(Number);
    // DoctorAvailability.date é @db.Date, então o valor UTC da meia-noite guarda só o dia.
    const dateValue = new Date(Date.UTC(year, month - 1, day));
    // Consultas usam o mesmo intervalo local que createAppointment grava em AppointmentDate.
    const dayStart = new Date(year, month - 1, day, 0, 0, 0, 0);
    const dayEnd = new Date(year, month - 1, day, 23, 59, 59, 999);
    const availabilityKey = {
        doctorAccountId_date_time: { doctorAccountId: session.id, date: dateValue, time },
    };

    try {
        const outcome = await prisma.$transaction(async (tx): Promise<Outcome> => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${session.clinicaId}:${date}`}))`;

            const clinic = await tx.user.findUnique({
                where: { id: session.clinicaId },
                select: { status: true, times: true },
            });
            if (!clinic) return { error: "Registro não encontrado", code: "NOT_FOUND" };
            if (!clinic.status) return { error: CLINIC_INACTIVE_MESSAGE, code: "CLINIC_INACTIVE" };
            if (date < todayInBrazil()) {
                return { error: "Não é possível alterar horários de datas passadas.", code: "PAST_DATE" };
            }
            if (!clinic.times.includes(time)) {
                return { error: "Horário fora do funcionamento da clínica", code: "OUT_OF_HOURS" };
            }

            if (available) {
                const created = await tx.doctorAvailability.createMany({
                    data: [{ date: dateValue, time, doctorAccountId: session.id }],
                    skipDuplicates: true,
                });
                if (created.count === 0) return { available: true, changed: false };

                const row = await tx.doctorAvailability.findUnique({
                    where: availabilityKey,
                    select: { id: true },
                });
                await writeDoctorAudit(tx, {
                    clinicaId: session.clinicaId,
                    doctorAccountId: session.id,
                    action: "AVAILABILITY_ADDED",
                    targetId: row?.id ?? null,
                });
                return { available: true, changed: true };
            }

            const existing = await tx.doctorAvailability.findUnique({
                where: availabilityKey,
                select: { id: true },
            });
            if (!existing) return { available: false, changed: false };

            const booked = await tx.appointments.findMany({
                where: {
                    doctorAccountId: session.id,
                    status: { not: "cancelled" },
                    AppointmentDate: { gte: dayStart, lte: dayEnd },
                },
                select: { time: true, service: { select: { duration: true } } },
            });
            const slotStart = toMinutes(time);
            const slotEnd = slotStart + SLOT_MINUTES;
            const slotIsBooked = booked.some((appointment) => {
                const start = toMinutes(appointment.time);
                return start < slotEnd && slotStart < start + appointment.service.duration;
            });
            if (slotIsBooked) return { error: "Horário com consulta marcada", code: "SLOT_BOOKED" };

            const removed = await tx.doctorAvailability.deleteMany({ where: { id: existing.id } });
            if (removed.count === 0) return { available: false, changed: false };

            await writeDoctorAudit(tx, {
                clinicaId: session.clinicaId,
                doctorAccountId: session.id,
                action: "AVAILABILITY_REMOVED",
                targetId: existing.id,
            });
            return { available: false, changed: true };
        });

        if ("error" in outcome) return outcome;
        return { data: outcome };
    } catch (err) {
        console.error("[set-availability] falha ao gravar disponibilidade", err instanceof Error ? err.name : "");
        return { error: "Erro interno. Tente novamente.", code: "INTERNAL" };
    }
}
