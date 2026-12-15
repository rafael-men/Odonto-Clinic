'use server'

import { getClinicaId } from "@/lib/guard/auth-guard";
import prisma from "@/lib/prisma";
import { writeDoctorAudit } from "@/lib/partner/audit";
import { z } from "zod";

const formSchema = z.object({
    name: z.string().min(1, { message: 'Nome Obrigatório' }),
    address: z.string().optional(),
    phone: z.string().optional(),
    cpf: z.string().optional(),
    timeZone: z.string().min(1, { message: 'Fuso Horário Obrigatório' }),
    times: z.array(z.string()),
});

type FormSchemaType = z.infer<typeof formSchema>;

export async function updateProfile(data: FormSchemaType) {
    const clinicaId = await getClinicaId();


    if (!clinicaId) {
        return { error: 'Usuário não identificado' };
    }

    const schema = formSchema.safeParse(data);



    if (!schema.success) {
        return { error: 'Preencha os campos corretamente', details: schema.error?.issues };
    }

    try {
        await prisma.$transaction(async (tx) => {
            const dated = await tx.doctorAvailability.findMany({
                where: { doctor: { userId: clinicaId } },
                select: { date: true },
                distinct: ["date"],
                orderBy: { date: "asc" },
            });
            for (const { date } of dated) {
                const key = `${clinicaId}:${date.toISOString().slice(0, 10)}`;
                await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
            }

            await tx.user.update({
                where: { id: clinicaId },
                data: {
                    name: schema.data.name,
                    address: schema.data.address,
                    phone: schema.data.phone,
                    cpf: schema.data.cpf,
                    timeZone: schema.data.timeZone,
                    times: schema.data.times,
                }
            });

            const outside = await tx.doctorAvailability.findMany({
                where: { doctor: { userId: clinicaId }, time: { notIn: schema.data.times } },
                select: { id: true, doctorAccountId: true },
            });
            if (outside.length === 0) return;

            await tx.doctorAvailability.deleteMany({
                where: { id: { in: outside.map((row) => row.id) } },
            });

            const doctorIds = [...new Set(outside.map((row) => row.doctorAccountId))];
            for (const doctorAccountId of doctorIds) {
                await writeDoctorAudit(tx, {
                    clinicaId,
                    doctorAccountId,
                    action: "AVAILABILITY_REMOVED",
                    targetId: null,
                });
            }
        });

        return { success: true, message: 'Clinica atualizada com sucesso!' };
    } catch {
        return { error: 'Erro ao atualizar perfil' };
    }
}