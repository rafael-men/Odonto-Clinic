import prisma from "@/lib/prisma";


export async function isOwnedProfessional(
    professionalId: string | null | undefined,
    userId: string,
): Promise<boolean> {
    if (!professionalId) return true;

    const found = await prisma.professional.findFirst({
        where: { id: professionalId, userId },
        select: { id: true },
    });
    return found !== null;
}