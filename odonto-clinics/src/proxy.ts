import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { COOKIE_NAME, readPatientCookieValue } from "@/lib/patient-session";
import {
    PARTNER_COOKIE_NAME,
    readPartnerCookieValue,
    createPartnerCookieValue,
    partnerCookieOptions,
} from "@/lib/partner-session";


const clinicGuard = auth((req) => {
    const { pathname } = req.nextUrl;

    if (pathname.startsWith("/partner/dashboard")) {
        const raw = req.cookies.get(PARTNER_COOKIE_NAME)?.value;
        const session = raw ? readPartnerCookieValue(raw) : null;
        if (!session) {
            return NextResponse.redirect(new URL("/partner", req.url));
        }
       
        const res = NextResponse.next();
        res.cookies.set(
            PARTNER_COOKIE_NAME,
            createPartnerCookieValue(session.id, session.v),
            partnerCookieOptions,
        );
        return res;
    }

    if (pathname.startsWith("/dashboard") && !req.auth) {
        return NextResponse.redirect(new URL("/login", req.url));
    }

    if (pathname.startsWith("/paciente/consultas")) {
        const raw = req.cookies.get(COOKIE_NAME)?.value;
        if (!raw || !readPatientCookieValue(raw)) {
            return NextResponse.redirect(new URL("/paciente/login", req.url));
        }
    }

    return NextResponse.next();
});

export default clinicGuard;

export const config = {
    matcher: ["/dashboard/:path*", "/paciente/consultas/:path*", "/partner/dashboard/:path*"],
};