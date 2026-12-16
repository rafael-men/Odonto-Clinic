import { createHash, randomBytes } from "crypto";
import prisma from "@/lib/prisma";
import { sendPatientVerificationEmail } from "@/lib/email";

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

export function generateToken(): string {
    return randomBytes(32).toString("hex");
}

// Só o hash do token fica no banco.
export function hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

// Troca o token anterior do e-mail e envia o link de confirmação. Não é server action.
export async function issuePatientVerification(email: string, name: string): Promise<void> {
    const token = generateToken();
    await prisma.emailVerificationToken.deleteMany({ where: { email } });
    await prisma.emailVerificationToken.create({
        data: { email, token: hashToken(token), expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS) },
    });
    void sendPatientVerificationEmail(email, name, token);
}