'use server';

import { getClinicaId } from "@/lib/guard/auth-guard";
import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function createReminder(description: string) {
    const clinicaId = await getClinicaId();
    if (!clinicaId) return { error: 'Não autorizado' };

    if (!description?.trim()) return { error: 'Descrição obrigatória' };

    try {
        await prisma.reminder.create({
            data: {
                description: description.trim(),
                userId: clinicaId,
            },
        });
        revalidatePath('/dashboard');
        return { success: true };
    } catch {
        return { error: 'Erro ao criar lembrete' };
    }
}
