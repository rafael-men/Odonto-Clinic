'use server'

import prisma from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { enforceRateLimit, getClientIp, tooManyAttemptsMessage } from "@/lib/rate-limit";

export async function register(email: string, password: string, name: string, address: string) {
    const ip = await getClientIp();
    const blocked = await enforceRateLimit([
        { key: `register-clinic:ip:${ip}`, limit: 10, windowSeconds: 60 * 60 },
    ]);
    if (blocked) return { error: tooManyAttemptsMessage(blocked.retryAfterSeconds) };

    const normalized = email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email: normalized } });
    if (existing) {
        return { error: "Não foi possível concluir o cadastro. Se você já tem conta, entre ou recupere sua senha." };
    }

    const hashed = await bcrypt.hash(password, 10);

    await prisma.user.create({
        data: { email: normalized, password: hashed, name, address },
    });

    return { success: true };
}
