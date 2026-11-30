/** @jest-environment node */

process.env.AUTH_SECRET = "segredo-de-teste";

jest.mock("@/lib/auth", () => ({ auth: jest.fn() }));
jest.mock("next/headers", () => ({ cookies: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
    __esModule: true,
    default: { patient: { findUnique: jest.fn() } },
}));

import { auth } from "@/lib/auth";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { requireClinica, getClinicaId, requirePatient, getPatient } from "@/lib/auth-guards";
import { COOKIE_NAME, createPatientCookieValue, patientFingerprint } from "@/lib/patient-session";

const mockAuth = auth as unknown as jest.Mock;
const mockCookies = cookies as unknown as jest.Mock;
const mockFindUnique = (prisma as any).patient.findUnique as jest.Mock;

const patientRow = {
    id: "p1",
    name: "Ana",
    email: "ana@exemplo.com",
    phone: "11999999999",
    password: "hash-da-senha",
    googleId: null,
};

function cookieWith(value: string | undefined) {
    mockCookies.mockResolvedValue({
        get: (name: string) =>
            name === COOKIE_NAME && value !== undefined ? { value } : undefined,
    });
}

beforeEach(() => {
    jest.clearAllMocks();
});

describe("clínica", () => {
    it("requireClinica lança UNAUTHENTICATED sem sessão", async () => {
        mockAuth.mockResolvedValue(null);
        await expect(requireClinica()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    });

    it("requireClinica retorna o id da sessão", async () => {
        mockAuth.mockResolvedValue({ user: { id: "c1" } });
        await expect(requireClinica()).resolves.toBe("c1");
    });

    it("getClinicaId retorna null sem sessão, sem lançar erro", async () => {
        mockAuth.mockResolvedValue(null);
        await expect(getClinicaId()).resolves.toBeNull();
    });

    it("getClinicaId retorna o id quando há sessão", async () => {
        mockAuth.mockResolvedValue({ user: { id: "c1" } });
        await expect(getClinicaId()).resolves.toBe("c1");
    });
});

describe("paciente", () => {
    it("getPatient retorna null sem cookie", async () => {
        cookieWith(undefined);
        await expect(getPatient()).resolves.toBeNull();
        expect(mockFindUnique).not.toHaveBeenCalled();
    });

    it("getPatient recusa cookie adulterado sem consultar o banco", async () => {
        cookieWith("abc.def");
        await expect(getPatient()).resolves.toBeNull();
        expect(mockFindUnique).not.toHaveBeenCalled();
    });

    it("getPatient retorna o paciente com cookie válido, sem expor a senha", async () => {
        cookieWith(createPatientCookieValue("p1", patientFingerprint(patientRow)));
        mockFindUnique.mockResolvedValue(patientRow);

        const result = await getPatient();

        expect(result).toEqual({ id: "p1", name: "Ana", email: "ana@exemplo.com", phone: "11999999999" });
        expect(result).not.toHaveProperty("password");
    });

    it("getPatient recusa cookie emitido antes de uma troca de senha", async () => {
        cookieWith(createPatientCookieValue("p1", patientFingerprint(patientRow)));
        mockFindUnique.mockResolvedValue({ ...patientRow, password: "nova-senha-hash" });

        await expect(getPatient()).resolves.toBeNull();
    });

    it("getPatient recusa cookie de conta que não existe mais", async () => {
        cookieWith(createPatientCookieValue("p1", patientFingerprint(patientRow)));
        mockFindUnique.mockResolvedValue(null);

        await expect(getPatient()).resolves.toBeNull();
    });

    it("requirePatient lança UNAUTHENTICATED sem cookie válido", async () => {
        cookieWith(undefined);
        await expect(requirePatient()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    });
});