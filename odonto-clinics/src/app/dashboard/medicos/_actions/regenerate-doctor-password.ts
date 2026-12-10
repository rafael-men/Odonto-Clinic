'use server';

import prisma from "@/lib/prisma";
import { requireClinica } from "@/lib/auth-guards";
import { generatePartnerPassword, hashPartnerPassword } from "@/lib/partner/password";

const NOT_FOUND = "Registro não encontrado";
const INTERNAL_ERROR = "Erro interno. Tente novamente.";

export async function regenerateDoctorPassword(
    input: { doctorAccountId: string }
): Promise<{ data: { password: string } } | { error: string }> {
    const clinicaId = await requireClinica();

    const doctorAccountId = input?.doctorAccountId;
    if (typeof doctorAccountId !== "string" || doctorAccountId.trim() === "") {
        return { error: NOT_FOUND };
    }

    try {
        const password = generatePartnerPassword();
        const passwordHash = await hashPartnerPassword(password);

       
        const result = await prisma.doctorAccount.updateMany({
            where: { id: doctorAccountId, userId: clinicaId, status: "ACTIVE" },
            data: { passwordHash, sessionVersion: { increment: 1 } },
        });

        if (result.count === 0) {
            return { error: NOT_FOUND };
        }

        return { data: { password } };
    } catch (err) {
        const code = (err as { code?: unknown })?.code;
        console.error("regenerateDoctorPassword failed", { code: typeof code === "string" ? code : "UNKNOWN" });
        return { error: INTERNAL_ERROR };
    }
}
