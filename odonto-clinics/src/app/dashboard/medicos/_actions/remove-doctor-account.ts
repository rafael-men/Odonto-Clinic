'use server'

import prisma from "@/lib/prisma";
import { requireClinica } from "@/lib/auth-guards";
import { sendCancellationEmail } from "@/lib/email";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const BRAZIL_OFFSET_MS = 3 * 60 * 60 * 1000;

type CancelTarget = {
    id: string;
    AppointmentDate: Date;
    time: string;
    name: string;
    email: string;
    service: { name: string };
    user: { name: string | null };
};

class RegistroNaoEncontrado extends Error {}


function brazilNow(): { day: string; time: string } {
    const shifted = new Date(Date.now() - BRAZIL_OFFSET_MS).toISOString();
    return { day: shifted.slice(0, 10), time: shifted.slice(11, 16) };
}


function isFuture(appointment: Pick<CancelTarget, "AppointmentDate" | "time">, now: { day: string; time: string }): boolean {
    const day = appointment.AppointmentDate.toISOString().slice(0, 10);
    return day > now.day || (day === now.day && appointment.time >= now.time);
}

export async function removeDoctorAccount(input: { doctorAccountId: string }) {
    const clinicaId = await requireClinica();


    const id = input?.doctorAccountId;
    if (typeof id !== "string" || id.length === 0) {
        return { error: "Registro não encontrado" };
    }

    const now = brazilNow();
    let cancelled: CancelTarget[];

    try {
        cancelled = await prisma.$transaction(async (tx) => {
            const removed = await tx.doctorAccount.updateMany({
                where: { id, userId: clinicaId, status: "ACTIVE" },
                data: { status: "REMOVED", passwordHash: null, sessionVersion: { increment: 1 } },
            });
            if (removed.count === 0) throw new RegistroNaoEncontrado();

            const confirmed = await tx.appointments.findMany({
                where: { doctorAccountId: id, status: "confirmed", userId: clinicaId },
                select: {
                    id: true,
                    AppointmentDate: true,
                    time: true,
                    name: true,
                    email: true,
                    service: { select: { name: true } },
                    user: { select: { name: true } },
                },
            });

            const future = confirmed.filter((appointment) => isFuture(appointment, now));

            if (future.length > 0) {
                await tx.appointments.updateMany({
                    where: { id: { in: future.map((appointment) => appointment.id) } },
                    data: { status: "cancelled" },
                });
            }

            return future;
        });
    } catch (err) {
        if (err instanceof RegistroNaoEncontrado) return { error: "Registro não encontrado" };
        console.error("removeDoctorAccount: falha na transação. Conta:", id);
        return { error: "Erro ao remover médico" };
    }

    const results = await Promise.allSettled(
        cancelled.map((appointment) =>
            sendCancellationEmail({
                patientName: appointment.name,
                patientEmail: appointment.email,
                clinicName: appointment.user.name || "Clínica",
                serviceName: appointment.service.name,
                date: format(appointment.AppointmentDate, "dd 'de' MMMM 'de' yyyy", { locale: ptBR }),
                time: appointment.time,
            })
        )
    );

    results.forEach((result, index) => {
        if (result.status === "rejected" || result.value === false) {
            console.error("Falha ao enviar e-mail de cancelamento. Consulta:", cancelled[index].id);
        }
    });

    return { data: { cancelled: cancelled.length } };
}
