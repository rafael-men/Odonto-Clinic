'use server';

import z from "zod";
// import { getClinicaId } from "@/lib/auth-guards";
import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { isOwnedProfessional } from "@/lib/professional-ownership";
import { getClinicaId } from "@/lib/guard/auth-guard";

const formSchema = z.object({
    name: z.string().min(1, {message: "O nome do serviço é obrigatório"}),
    price: z.number().min(1, {message: "O valor do serviço é obrigatório"}),
    duration: z.number(),
    professionalId: z.string().optional(),
})

type FormSchemaType = z.infer<typeof formSchema>;

export async function createService(formData: FormSchemaType) {
    const clinicaId = await getClinicaId();

    if(!clinicaId) {
        return { success: false, error: "Usuário não autenticado" };
    }

    const schema = formSchema.safeParse(formData);

    if(!schema.success) {
        return { success: false, error: "Dados inválidos" };
    }

    if (!(await isOwnedProfessional(schema.data.professionalId, clinicaId))) {
        return { success: false, error: "Profissional inválido para esta clínica." };
    }

    try {
        const service = await prisma.service.create({
            data: {
                name: schema.data.name,
                price: schema.data.price,
                duration: schema.data.duration,
                userId: clinicaId,
                professionalId: schema.data.professionalId || null,
            }
        })

        revalidatePath('/dashboard/services');

        return {
            success: true,
            message: `Serviço "${service.name}" adicionado com sucesso!`,
            data: service
        }
    }
    catch {
        return {
            success: false,
            error: "Erro ao criar serviço. Tente novamente."
        }
    }
}