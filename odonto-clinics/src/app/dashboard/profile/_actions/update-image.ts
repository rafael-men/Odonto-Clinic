'use server'

import { getClinicaId } from "@/lib/guard/auth-guard";
import prisma from "@/lib/prisma";

export async function updateProfileImage(base64Image: string) {
    const clinicaId = await getClinicaId();

    if (!clinicaId) {
        return { error: 'Usuário não identificado' };
    }

    try {
        await prisma.user.update({
            where: { id: clinicaId },
            data: { image: base64Image },
        });

        return { success: true };
    } catch {
        return { error: 'Erro ao atualizar imagem' };
    }
}
