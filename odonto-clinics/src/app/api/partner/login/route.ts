import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { enforceRateLimit, getClientIp, peekRateLimit, resetRateLimit } from "@/lib/rate-limit";
import { matriculaSchema, partnerPasswordSchema } from "@/lib/partner/validation";
import { DUMMY_PASSWORD_HASH } from "@/lib/partner/password";
import { PARTNER_COOKIE_NAME, createPartnerCookieValue, partnerCookieOptions } from "@/lib/partner-session";

const LOGIN_LIMIT = 5;
const LOGIN_WINDOW_SECONDS = 900;
const LOCK_MESSAGE = "Muitas tentativas. Tente novamente em 15 minutos.";
const INVALID_CREDENTIALS = "Matrícula ou senha inválida";

const loginSchema = z.object({
    matricula: matriculaSchema,
    password: partnerPasswordSchema,
});

function isSameOrigin(request: NextRequest): boolean {
    const origin = request.headers.get("origin");
    if (!origin) return true;
    try {
        return new URL(origin).host === request.headers.get("host");
    } catch {
        return false;
    }
}

export async function POST(request: NextRequest) {
    if (!isSameOrigin(request)) {
        return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
    }

    const ip = await getClientIp();
    const ipRule = { key: `partner-login:ip:${ip}`, limit: LOGIN_LIMIT, windowSeconds: LOGIN_WINDOW_SECONDS };

    const ipStatus = await peekRateLimit([ipRule]);
    if (ipStatus.blocked) {
        return NextResponse.json({ error: LOCK_MESSAGE }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
        await enforceRateLimit([ipRule]);
        return NextResponse.json({ error: INVALID_CREDENTIALS }, { status: 401 });
    }
    const { matricula, password } = parsed.data;

    const matriculaRule = {
        key: `partner-login:matricula:${matricula}`,
        limit: LOGIN_LIMIT,
        windowSeconds: LOGIN_WINDOW_SECONDS,
    };
    if (await enforceRateLimit([matriculaRule])) {
        return NextResponse.json({ error: LOCK_MESSAGE }, { status: 429 });
    }

    const account = await prisma.doctorAccount.findUnique({
        where: { matricula },
        select: { id: true, userId: true, status: true, sessionVersion: true, passwordHash: true },
    });

    const hash = account && account.status !== "REMOVED" ? account.passwordHash : null;
    const passwordOk = await bcrypt.compare(password, hash ?? DUMMY_PASSWORD_HASH);

    if (!account || !hash || !passwordOk) {
        await enforceRateLimit([ipRule]);
        return NextResponse.json({ error: INVALID_CREDENTIALS }, { status: 401 });
    }

    await resetRateLimit(matriculaRule.key);

    const response = NextResponse.json({ ok: true });
    response.cookies.set(
        PARTNER_COOKIE_NAME,
        createPartnerCookieValue(account.id, account.sessionVersion),
        partnerCookieOptions,
    );
    return response;
}
