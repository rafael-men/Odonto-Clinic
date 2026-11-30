import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { AuthorizationError, requireSessionUserId } from "@/lib/authorization";
import { COOKIE_NAME, patientFingerprint, readPatientCookieValue } from "@/lib/patient-session";

export type PatientSession = {
    id: string;
    name: string;
    email: string;
    phone: string | null;
};

/** Id da clínica logada. Lança AuthorizationError se não houver sessão. Use em pages e DALs. */
export async function requireClinica(): Promise<string> {
    return requireSessionUserId();
}

/** Id da clínica logada, ou null. Use em actions que devolvem { error }. */
export async function getClinicaId(): Promise<string | null> {
    try {
        return await requireClinica();
    } catch (err) {
        if (err instanceof AuthorizationError) return null;
        throw err;
    }
}

/** Paciente logado. Lança AuthorizationError se o cookie for inválido ou a conta não existir. */
export async function requirePatient(): Promise<PatientSession> {
    const patient = await getPatient();
    if (!patient) throw new AuthorizationError("UNAUTHENTICATED");
    return patient;
}

/** Paciente logado, ou null. Confere a assinatura do cookie e a impressão digital da conta. */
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