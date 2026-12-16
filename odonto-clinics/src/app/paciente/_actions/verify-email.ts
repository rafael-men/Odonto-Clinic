'use server'

import prisma from "@/lib/prisma";
import { hashToken, issuePatientVerification } from "@/lib/patient-verification";
import { enforceRateLimit, getClientIp, tooManyAttemptsMessage } from "@/lib/rate-limit";
import { getPatientSession } from "./auth";

export async function verifyPatientEmail(token: string): Promise<{ success: true } | { error: string }> {
    if (!token) return { error: "Link inválido." };

    const tokenHash = hashToken(token);

    try {
        const record = await prisma.emailVerificationToken.findUnique({ where: { token: tokenHash } });
        if (!record) return { error: "Link inválido ou já utilizado." };

        if (record.expiresAt < new Date()) {
            await prisma.emailVerificationToken.delete({ where: { token: tokenHash } });
            return { error: "Link expirado. Solicite um novo e-mail de confirmação." };
        }

        await prisma.$transaction([
            prisma.patient.updateMany({
                where: { email: record.email, emailVerified: null },
                data: { emailVerified: new Date() },
            }),
            prisma.emailVerificationToken.delete({ where: { token: tokenHash } }),
        ]);

        return { success: true };
    } catch {
        return { error: "Não foi possível confirmar o e-mail. Tente novamente." };
    }
}

export async function resendPatientVerification(): Promise<{ success: true } | { error: string }> {
    const patient = await getPatientSession();
    if (!patient) return { error: "Você precisa estar logado." };
    if (patient.emailVerified) return { success: true };

    const ip = await getClientIp();
    const blocked = await enforceRateLimit([
        { key: `verify-resend:ip:${ip}`, limit: 10, windowSeconds: 60 * 60 },
        { key: `verify-resend:email:${patient.email}`, limit: 3, windowSeconds: 60 * 60 },
    ]);
    if (blocked) return { error: tooManyAttemptsMessage(blocked.retryAfterSeconds) };

    await issuePatientVerification(patient.email, patient.name);
    return { success: true };
}