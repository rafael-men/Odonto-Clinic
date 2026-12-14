'use server';

import z from "zod";
import { getClinicaId } from "@/lib/guard/auth-guard";
import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";

const formSchema = z.object({
    serviceId: z.string().min(1, { message: "ID do serviço é obrigatório" })
})

type FormSchemaType = z.infer<typeof formSchema>;

export async function deleteService(formData: FormSchemaType) {

    const clinicaId = await getClinicaId();

    if (!clinicaId) {
        return { success: false, error: "Erro ao deletar serviço" };
    }

    const schema = formSchema.safeParse(formData);

    if (!schema.success) {
        return { success: false, error: "Dados inválidos" };
    }

    try {
        const service = await prisma.service.update({
            where: {
                id: formData.serviceId,
                userId: clinicaId,
                doctorAccountId: null
            },
            data: {
                status: false
            }
        })

        revalidatePath('/dashboard/services');

        return {
            success: true,
            message: `Serviço "${service.name}" deletado com sucesso!`,
            data: service
        }
    }
    catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
            return { success: false, error: "Serviço não encontrado" };
        }
        return {
            success: false,
            error: "Erro ao deletar serviço. Tente novamente."
        }
    }

}