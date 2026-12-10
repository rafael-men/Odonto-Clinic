import { NextRequest, NextResponse } from "next/server";
import { PARTNER_COOKIE_NAME, partnerCookieOptions } from "@/lib/partner-session";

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

    const response = NextResponse.json({ ok: true });
    response.cookies.set(PARTNER_COOKIE_NAME, "", { ...partnerCookieOptions, maxAge: 0 });
    return response;
}
