'use server'

import prisma from "@/lib/prisma";
import { requireClinica } from "@/lib/auth-guards";

const DEFAULT_TAKE = 50;
const MAX_TAKE = 200;

function clampTake(value?: number): number {
    if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_TAKE;
    return Math.min(MAX_TAKE, Math.max(1, Math.floor(value)));
}


export async function listDoctorAuditLogs(input?: { take?: number }) {
    const clinicaId = await requireClinica();
    const take = clampTake(input?.take);

    const rows = await prisma.doctorAuditLog.findMany({
        where: { userId: clinicaId },
        orderBy: [{ createdAt: "desc" }],
        take,
        select: { createdAt: true, action: true, doctor: { select: { name: true } } },
    });

    return { data: rows };
}
