'use server'

import prisma from "@/lib/prisma";
import { requireClinica } from "@/lib/auth-guards";

export async function listDoctorAccounts() {
    const clinicaId = await requireClinica();

    const rows = await prisma.doctorAccount.findMany({
        where: { userId: clinicaId },
        orderBy: { createdAt: "desc" },
        select: { id: true, name: true, matricula: true, status: true, createdAt: true },
    });

    return { data: rows };
}
