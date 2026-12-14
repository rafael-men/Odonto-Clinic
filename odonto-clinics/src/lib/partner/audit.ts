import type { Prisma } from "@/generated/prisma/client";

export type DoctorAuditAction =
    | "AVAILABILITY_ADDED"
    | "AVAILABILITY_REMOVED"
    | "SERVICE_CREATED"
    | "SERVICE_UPDATED"
    | "SERVICE_DEACTIVATED";

// Grava uma linha de DoctorAuditLog. Use dentro da mesma transação que muda o estado,
// para que a linha de auditoria seja revertida junto com a mudança.
export async function writeDoctorAudit(
    tx: Prisma.TransactionClient,
    input: {
        clinicaId: string;
        doctorAccountId: string;
        action: DoctorAuditAction;
        targetId?: string | null;
    },
): Promise<void> {
    await tx.doctorAuditLog.create({
        data: {
            userId: input.clinicaId,
            doctorAccountId: input.doctorAccountId,
            action: input.action,
            targetId: input.targetId ?? null,
        },
    });
}
