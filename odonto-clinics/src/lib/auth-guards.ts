import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { AuthorizationError, requireSessionUserId } from "@/lib/authorization";
import { COOKIE_NAME, patientFingerprint, readPatientCookieValue } from "@/lib/patient-session";
import { PARTNER_COOKIE_NAME, readPartnerCookieValue } from "@/lib/partner-session";

export type PatientSession = {
    id: string;
    name: string;
    email: string;
    phone: string | null;
};

export type DoctorSession = {
    id: string;
    clinicaId: string;
    name: string;
};

export async function requireClinica(): Promise<string> {
    return requireSessionUserId();
}

export async function getClinicaId(): Promise<string | null> {
    try {
        return await requireClinica();
    } catch (err) {
        if (err instanceof AuthorizationError) return null;
        throw err;
    }
}

export async function requirePatient(): Promise<PatientSession> {
    const patient = await getPatient();
    if (!patient) throw new AuthorizationError("UNAUTHENTICATED");
    return patient;
}

export async function getPatient(): Promise<PatientSession | null> {
    const cookieStore = await cookies();
    const raw = cookieStore.get(COOKIE_NAME)?.value;
    if (!raw) return null;

    const session = readPatientCookieValue(raw);
    if (!session) return null;

    const patient = await prisma.patient.findUnique({
        where: { id: session.id },
        select: { id: true, name: true, email: true, phone: true, password: true, googleId: true },
    });

    // password e googleId só entram na comparação. Não são devolvidos.
    if (!patient || patientFingerprint(patient) !== session.fp) return null;

    return {
        id: patient.id,
        name: patient.name,
        email: patient.email,
        phone: patient.phone,
    };
}

export async function requireDoctor(): Promise<DoctorSession> {
    return loadDoctorSession();
}

export async function getDoctor(): Promise<DoctorSession | null> {
    try {
        return await loadDoctorSession();
    } catch (err) {
        if (err instanceof AuthorizationError) return null;
        throw err;
    }
}

//le só o cookie do parceiro.
async function loadDoctorSession(): Promise<DoctorSession> {
    const cookieStore = await cookies();
    const raw = cookieStore.get(PARTNER_COOKIE_NAME)?.value;
    if (!raw) throw new AuthorizationError("UNAUTHENTICATED");

    const session = readPartnerCookieValue(raw);
    if (!session) throw new AuthorizationError("UNAUTHENTICATED");


    const account = await prisma.doctorAccount.findUnique({
        where: { id: session.id },
        select: { id: true, userId: true, name: true, status: true, sessionVersion: true },
    });

    if (!account || account.status !== "ACTIVE" || account.sessionVersion !== session.v) {
        throw new AuthorizationError("UNAUTHENTICATED");
    }

    return {
        id: account.id,
        clinicaId: account.userId,
        name: account.name,
    };
}
