'use server'

import prisma from "@/lib/prisma";
import { sendAppointmentConfirmationEmail } from "@/lib/email";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { z } from "zod";

// O Brasil não usa horário de verão desde 2019, então o deslocamento de São Paulo é fixo.
const CLINIC_UTC_OFFSET = "-03:00";

const CreateAppointmentSchema = z.object({
    name: z.string().min(1, "O nome é obrigatório"),
    email: z.string().email("Email inválido"),
    phone: z.string().min(1, "O telefone é obrigatório"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
    time: z.string().regex(/^\d{2}:\d{2}$/, "Horário inválido"),
    serviceId: z.string().min(1, "O serviço é obrigatório"),
    clinicaId: z.string().min(1, "A clínica é obrigatória"),
    paymentForm: z.string().min(1, "A forma de pagamento é obrigatória"),
})

type FormSchema = z.infer<typeof CreateAppointmentSchema>


class BookingError extends Error {}

function timeToMinutes(time: string): number {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
}

export async function createAppointment(FormData: FormSchema) {
    const schema = CreateAppointmentSchema.safeParse(FormData)

    if (!schema.success) {
        return { error: schema.error.issues[0].message }
    }

    const { date, time, clinicaId, serviceId } = schema.data

    const [year, monthNumber, day] = date.split('-').map(Number)
    const month = monthNumber - 1
    const calendarDate = new Date(year, month, day)
    if (
        calendarDate.getFullYear() !== year ||
        calendarDate.getMonth() !== month ||
        calendarDate.getDate() !== day
    ) {
        return { error: "Data inválida" }
    }

    const startInstant = new Date(`${date}T${time}:00${CLINIC_UTC_OFFSET}`)
    if (Number.isNaN(startInstant.getTime())) {
        return { error: "Horário inválido" }
    }
    if (startInstant.getTime() < Date.now()) {
        return { error: "Não é possível agendar em um horário que já passou." }
    }

    try {
        const result = await prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${clinicaId}:${date}`}))`

            const user = await tx.user.findFirst({
                where: { id: clinicaId }
            })
            if (!user) throw new BookingError("Clínica não encontrada")

            const service = await tx.service.findFirst({
                where: { id: serviceId, userId: clinicaId, status: true }
            })
            if (!service) throw new BookingError("Serviço não encontrado")

            const appointmentDate = new Date(year, month, day, 0, 0, 0, 0)
            const startOfDay = new Date(year, month, day, 0, 0, 0, 0)
            const endOfDay = new Date(year, month, day, 23, 59, 59, 999)

            const existingAppointments = await tx.appointments.findMany({
                where: {
                    userId: clinicaId,
                    AppointmentDate: { gte: startOfDay, lte: endOfDay },
                    status: { not: "cancelled" },
                },
                include: { service: true }
            })

            const newStartMin = timeToMinutes(time)
            const newEndMin = newStartMin + service.duration

            for (const apt of existingAppointments) {
                const aptStartMin = timeToMinutes(apt.time)
                const aptEndMin = aptStartMin + apt.service.duration

                if (newStartMin < aptEndMin && newEndMin > aptStartMin) {
                    throw new BookingError(`Conflito com agendamento existente às ${apt.time}`)
                }
            }

            const appointment = await tx.appointments.create({
                data: {
                    name: FormData.name,
                    email: FormData.email,
                    phone: FormData.phone,
                    AppointmentDate: appointmentDate,
                    time,
                    serviceId,
                    userId: clinicaId,
                    paymentForm: FormData.paymentForm,
                }
            })

            return {
                appointment,
                clinicName: user.name,
                serviceName: service.name,
                appointmentDate,
            }
        })

        sendAppointmentConfirmationEmail({
            patientName: FormData.name,
            patientEmail: FormData.email,
            clinicName: result.clinicName ?? 'Clínica',
            serviceName: result.serviceName,
            date: format(result.appointmentDate, "dd 'de' MMMM 'de' yyyy", { locale: ptBR }),
            time,
            paymentForm: FormData.paymentForm,
            appointmentId: result.appointment.id,
        });

        return {
            data: result.appointment
        }
    }
    catch (err) {
        if (err instanceof BookingError) return { error: err.message }
        return { error: "Erro ao criar agendamento" }
    }
}
