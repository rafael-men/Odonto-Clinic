'use server'

import prisma from "@/lib/prisma";
import { sendCancellationEmail } from "@/lib/email";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { getPatientSession } from "./auth";


const CLINIC_UTC_OFFSET = "-03:00";

export async function cancelAppointment(appointmentId: string) {
    const patient = await getPatientSession();
    if (!patient) {
        return { error: "Você precisa estar logado." };
    }

    if (!patient.emailVerified) {
        return { error: "Confirme seu e-mail antes de cancelar consultas." };
    }

    const appointment = await prisma.appointments.findFirst({
        where: { id: appointmentId, email: patient.email },
        include: { service: true, user: true },
    });

    if (!appointment) {
        return { error: "Consulta não encontrada." };
    }

    if (appointment.status === 'cancelled') {
        return { error: "Esta consulta já foi cancelada." };
    }

   
    const date = appointment.AppointmentDate;
    const day = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
    const appointmentStart = new Date(`${day}T${appointment.time}:00${CLINIC_UTC_OFFSET}`);

    const diffMinutes = (appointmentStart.getTime() - Date.now()) / (1000 * 60);
    if (Number.isNaN(diffMinutes) || diffMinutes < 30) {
        return { error: "Só é possível cancelar com pelo menos 30 minutos de antecedência." };
    }

  
    const result = await prisma.appointments.updateMany({
        where: { id: appointmentId, email: patient.email, status: { not: 'cancelled' } },
        data: { status: 'cancelled' },
    });

    if (result.count === 0) {
        return { error: "Esta consulta já foi cancelada." };
    }

    void sendCancellationEmail({
        patientName: appointment.name,
        patientEmail: appointment.email,
        clinicName: appointment.user?.name || 'Clínica',
        serviceName: appointment.service?.name || 'Serviço',
        date: format(appointment.AppointmentDate, "dd 'de' MMMM 'de' yyyy", { locale: ptBR }),
        time: appointment.time,
    });

    return { success: true };
}
