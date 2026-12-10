'use server';

import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireClinica } from "@/lib/auth-guards";
import { enforceRateLimit, tooManyAttemptsMessage } from "@/lib/rate-limit";
import { generatePartnerPassword, hashPartnerPassword } from "@/lib/partner/password";
import { doctorNameSchema, matriculaSchema } from "@/lib/partner/validation";

const INTERNAL_ERROR = "Erro interno. Tente novamente.";
const DUPLICATE_MATRICULA = "Matrícula já cadastrada";

const createDoctorAccountSchema = z.object({
    name: doctorNameSchema,
    matricula: matriculaSchema,
});

export async function createDoctorAccount(
    input: { name: string; matricula: string }
): Promise<{ data: { id: string; name: string; matricula: string; password: string } } | { error: string }> {
    const clinicaId = await requireClinica();

    const parsed = createDoctorAccountSchema.safeParse(input);
    if (!parsed.success) {
        return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
    }
    const { name, matricula } = parsed.data;

    const limited = await enforceRateLimit([
        { key: "doctor-create:clinic:" + clinicaId, limit: 30, windowSeconds: 3600 },
    ]);
    if (limited) {
        return { error: tooManyAttemptsMessage(limited.retryAfterSeconds) };
    }

    try {
        const password = generatePartnerPassword();
        const passwordHash = await hashPartnerPassword(password);

        const doctor = await prisma.doctorAccount.create({
            data: { matricula, name, passwordHash, userId: clinicaId },
            select: { id: true, name: true, matricula: true },
        });

        // The password leaves this function only in the response. It is never logged or stored in plain text.
        return { data: { id: doctor.id, name: doctor.name, matricula: doctor.matricula, password } };
    } catch (err) {
        const code = (err as { code?: unknown })?.code;
        if (code === "P2002") {
            const target = (err as { meta?: { target?: unknown } })?.meta?.target;
            if (String(target ?? "").includes("matricula")) {
                return { error: DUPLICATE_MATRICULA };
            }
        }
        console.error("createDoctorAccount failed", { code: typeof code === "string" ? code : "UNKNOWN" });
        return { error: INTERNAL_ERROR };
    }
}
