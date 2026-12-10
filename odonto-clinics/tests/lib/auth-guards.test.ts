/** @jest-environment node */

process.env.AUTH_SECRET = "segredo-de-teste";

jest.mock("@/lib/auth", () => ({ auth: jest.fn() }));
jest.mock("next/headers", () => ({ cookies: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
    __esModule: true,
    default: {
        patient: { findUnique: jest.fn() },
        doctorAccount: { findUnique: jest.fn() },
    },
}));

import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import {
    requireClinica,
    getClinicaId,
    requirePatient,
    getPatient,
    requireDoctor,
    getDoctor,
} from "@/lib/auth-guards";
import { COOKIE_NAME, createPatientCookieValue, patientFingerprint } from "@/lib/patient-session";
import {
    PARTNER_COOKIE_NAME,
    createPartnerCookieValue,
} from "@/lib/partner-session";
import { POST as logout } from "@/app/api/partner/logout/route";

const mockAuth = auth as unknown as jest.Mock;
const mockCookies = cookies as unknown as jest.Mock;
const mockFindUnique = (prisma as any).patient.findUnique as jest.Mock;
const mockDoctorFindUnique = (prisma as any).doctorAccount.findUnique as jest.Mock;

const patientRow = {
    id: "p1",
    name: "Ana",
    email: "ana@exemplo.com",
    phone: "11999999999",
    password: "hash-da-senha",
    googleId: null,
};

const doctorRow = {
    id: "d1",
    userId: "c1",
    name: "Dr. Bruno",
    status: "ACTIVE",
    sessionVersion: 0,
};

function cookieWith(value: string | undefined) {
    mockCookies.mockResolvedValue({
        get: (name: string) =>
            name === COOKIE_NAME && value !== undefined ? { value } : undefined,
    });
}

function cookieJar(values: Record<string, string | undefined>) {
    mockCookies.mockResolvedValue({
        get: (name: string) =>
            values[name] !== undefined ? { value: values[name] } : undefined,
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

describe("médico", () => {
    it("requireDoctor lança UNAUTHENTICATED sem cookie partner_session e não consulta o banco", async () => {
        cookieJar({});

        await expect(requireDoctor()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
        expect(mockDoctorFindUnique).not.toHaveBeenCalled();
    });

    it("requireDoctor retorna a sessão com cookie válido, sem buscar passwordHash", async () => {
        cookieJar({ [PARTNER_COOKIE_NAME]: createPartnerCookieValue("d1", 0) });
        mockDoctorFindUnique.mockResolvedValue(doctorRow);

        await expect(requireDoctor()).resolves.toEqual({
            id: "d1",
            clinicaId: "c1",
            name: "Dr. Bruno",
        });

        const args = mockDoctorFindUnique.mock.calls[0][0];
        expect(args.select).not.toHaveProperty("passwordHash");
    });

    it("requireDoctor recusa conta REMOVED, mesmo com a versão atual do cookie", async () => {
        cookieJar({ [PARTNER_COOKIE_NAME]: createPartnerCookieValue("d1", 1) });
        mockDoctorFindUnique.mockResolvedValue({ ...doctorRow, status: "REMOVED", sessionVersion: 1 });

        await expect(requireDoctor()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
        await expect(getDoctor()).resolves.toBeNull();
    });

    it("requireDoctor recusa cookie com versão defasada após regeneração de senha", async () => {
        cookieJar({ [PARTNER_COOKIE_NAME]: createPartnerCookieValue("d1", 0) });
        mockDoctorFindUnique.mockResolvedValue({ ...doctorRow, sessionVersion: 1 });

        await expect(requireDoctor()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
        await expect(getDoctor()).resolves.toBeNull();
    });

    it("requireDoctor recusa cookie com versão defasada após remoção da conta", async () => {
        cookieJar({ [PARTNER_COOKIE_NAME]: createPartnerCookieValue("d1", 0) });
        mockDoctorFindUnique.mockResolvedValue({ ...doctorRow, status: "REMOVED", sessionVersion: 1 });

        await expect(requireDoctor()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    });

    it("requireDoctor recusa cookie de conta que não existe mais", async () => {
        cookieJar({ [PARTNER_COOKIE_NAME]: createPartnerCookieValue("d1", 0) });
        mockDoctorFindUnique.mockResolvedValue(null);

        await expect(requireDoctor()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    });

    it("requireDoctor recusa sessão de clínica (next-auth) quando não há cookie partner_session", async () => {
        mockAuth.mockResolvedValue({ user: { id: "c1" } });
        cookieJar({ "authjs.session-token": "token-da-clinica" });

        await expect(requireDoctor()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
        await expect(getDoctor()).resolves.toBeNull();
        expect(mockDoctorFindUnique).not.toHaveBeenCalled();
    });

    it("um segundo cookie do mesmo médico e versão continua válido após logout", async () => {
        const cookieNoDispositivoA = createPartnerCookieValue("d1", 0);
        const cookieNoDispositivoB = createPartnerCookieValue("d1", 0);
        const dbRow = { ...doctorRow, sessionVersion: 0 };
        mockDoctorFindUnique.mockImplementation(async () => ({ ...dbRow }));

        cookieJar({ [PARTNER_COOKIE_NAME]: cookieNoDispositivoA });
        await expect(requireDoctor()).resolves.toMatchObject({ id: "d1" });

        const response = await logout(
            new NextRequest("http://localhost/api/partner/logout", {
                method: "POST",
                headers: { host: "localhost", origin: "http://localhost" },
            }),
        );
        expect(response.status).toBe(200);
        expect(response.headers.get("set-cookie")).toMatch(/Max-Age=0/i);

        expect(dbRow.sessionVersion).toBe(0);

        cookieJar({ [PARTNER_COOKIE_NAME]: cookieNoDispositivoB });
        await expect(requireDoctor()).resolves.toMatchObject({ id: "d1", clinicaId: "c1" });
    });
});
