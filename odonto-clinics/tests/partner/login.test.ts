/** @jest-environment node */
process.env.AUTH_SECRET = "segredo-de-teste-login-parceiro";

jest.mock("@/lib/rate-limit", () => ({
    getClientIp: jest.fn(),
    peekRateLimit: jest.fn(),
    enforceRateLimit: jest.fn(),
    resetRateLimit: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
    __esModule: true,
    default: { doctorAccount: { findUnique: jest.fn() } },
}));
jest.mock("bcryptjs", () => ({
    __esModule: true,
    default: { compare: jest.fn() },
}));
jest.mock("@/lib/partner/password", () => ({
    DUMMY_PASSWORD_HASH: "$2a$10$dummydummydummydummydummydummydummydummydummydummydu",
}));

import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import {
    enforceRateLimit,
    getClientIp,
    peekRateLimit,
    resetRateLimit,
} from "@/lib/rate-limit";
import { DUMMY_PASSWORD_HASH } from "@/lib/partner/password";
import { PARTNER_COOKIE_NAME, readPartnerCookieValue } from "@/lib/partner-session";
import { POST } from "@/app/api/partner/login/route";

const mockCompare = bcrypt.compare as unknown as jest.Mock;
const mockFindUnique = (prisma as any).doctorAccount.findUnique as jest.Mock;
const mockPeek = peekRateLimit as unknown as jest.Mock;
const mockEnforce = enforceRateLimit as unknown as jest.Mock;
const mockReset = resetRateLimit as unknown as jest.Mock;
const mockIp = getClientIp as unknown as jest.Mock;

const MATRICULA = "123456";
const PASSWORD = "SenhaForte123";
const INVALID = "Matrícula ou senha inválida";
const LOCKED = "Muitas tentativas. Tente novamente em 15 minutos.";
const IP_KEY = "partner-login:ip:203.0.113.7";
const MATRICULA_KEY = `partner-login:matricula:${MATRICULA}`;

const ACCOUNT = {
    id: "doctor-1",
    userId: "clinic-1",
    status: "ACTIVE",
    sessionVersion: 3,
    passwordHash: "$2a$10$realhashrealhashrealhashrealhashrealhashrealhashreal",
};

function makeRequest(body: unknown, origin = "http://localhost"): NextRequest {
    return new NextRequest("http://localhost/api/partner/login", {
        method: "POST",
        headers: {
            "content-type": "application/json",
            host: "localhost",
            origin,
        },
        body: JSON.stringify(body),
    });
}

function keysOf(mock: jest.Mock): string[] {
    return mock.mock.calls.flatMap(([rules]: [{ key: string }[]]) => rules.map((r) => r.key));
}

beforeEach(() => {
    jest.clearAllMocks();
    mockIp.mockResolvedValue("203.0.113.7");
    mockPeek.mockResolvedValue({ blocked: false, retryAfterSeconds: 0 });
    mockEnforce.mockResolvedValue(null);
    mockFindUnique.mockResolvedValue(null);
    mockCompare.mockResolvedValue(false);
});

describe("POST /api/partner/login: format failures", () => {
    it.each([
        ["matrícula with letters", { matricula: "12ab56", password: PASSWORD }],
        ["password of 11 characters", { matricula: MATRICULA, password: "a".repeat(11) }],
        ["password of 129 characters", { matricula: MATRICULA, password: "a".repeat(129) }],
    ])("rejects %s with the generic 401 and skips the account lookup", async (_label, body) => {
        const response = await POST(makeRequest(body));

        expect(response.status).toBe(401);
        expect(await response.json()).toEqual({ error: INVALID });
        expect(mockFindUnique).not.toHaveBeenCalled();
        expect(mockCompare).not.toHaveBeenCalled();
    });

    it("counts a format failure against the IP key only, not the matrícula key", async () => {
        await POST(makeRequest({ matricula: "12ab56", password: PASSWORD }));

        expect(keysOf(mockEnforce)).toEqual([IP_KEY]);
    });
});

describe("POST /api/partner/login: credential failures", () => {
    it("returns the same status and body for an unknown matrícula and a wrong password", async () => {
        mockFindUnique.mockResolvedValueOnce(null);
        const unknown = await POST(makeRequest({ matricula: MATRICULA, password: PASSWORD }));
        const unknownBody = await unknown.json();

        mockFindUnique.mockResolvedValueOnce(ACCOUNT);
        mockCompare.mockResolvedValueOnce(false);
        const wrong = await POST(makeRequest({ matricula: MATRICULA, password: PASSWORD }));
        const wrongBody = await wrong.json();

        expect(unknown.status).toBe(401);
        expect(wrong.status).toBe(401);
        expect(unknownBody).toEqual({ error: INVALID });
        expect(wrongBody).toEqual(unknownBody);
    });

    it("compares against the dummy hash when the matrícula is unknown", async () => {
        mockFindUnique.mockResolvedValueOnce(null);

        await POST(makeRequest({ matricula: MATRICULA, password: PASSWORD }));

        expect(mockCompare).toHaveBeenCalledWith(PASSWORD, DUMMY_PASSWORD_HASH);
    });

    it("counts each credential failure against the IP key", async () => {
        mockFindUnique.mockResolvedValueOnce(ACCOUNT);
        mockCompare.mockResolvedValueOnce(false);

        await POST(makeRequest({ matricula: MATRICULA, password: PASSWORD }));

        expect(keysOf(mockEnforce)).toContain(IP_KEY);
        expect(mockReset).not.toHaveBeenCalled();
    });
});

describe("POST /api/partner/login: matrícula lock", () => {
    it("returns 429 without comparing the password once the matrícula counter is exhausted", async () => {
        mockEnforce.mockImplementation(async (rules: { key: string }[]) =>
            rules[0].key === MATRICULA_KEY ? { allowed: false, retryAfterSeconds: 900 } : null,
        );

        const response = await POST(makeRequest({ matricula: MATRICULA, password: PASSWORD }));

        expect(response.status).toBe(429);
        expect(await response.json()).toEqual({ error: LOCKED });
        expect(mockCompare).not.toHaveBeenCalled();
        expect(mockFindUnique).not.toHaveBeenCalled();
    });
});

describe("POST /api/partner/login: IP lock", () => {
    it("returns 429 before the account lookup when the IP is blocked", async () => {
        mockPeek.mockResolvedValue({ blocked: true, retryAfterSeconds: 900 });

        const response = await POST(makeRequest({ matricula: MATRICULA, password: PASSWORD }));

        expect(response.status).toBe(429);
        expect(await response.json()).toEqual({ error: LOCKED });
        expect(mockFindUnique).not.toHaveBeenCalled();
        expect(mockCompare).not.toHaveBeenCalled();
        expect(mockEnforce).not.toHaveBeenCalled();
    });

    it("checks the IP lock before the matrícula counter is consumed", async () => {
        mockPeek.mockResolvedValue({ blocked: true, retryAfterSeconds: 900 });

        await POST(makeRequest({ matricula: MATRICULA, password: PASSWORD }));

        expect(mockPeek).toHaveBeenCalledWith([expect.objectContaining({ key: IP_KEY })]);
        expect(mockEnforce).not.toHaveBeenCalled();
    });
});

describe("POST /api/partner/login: success", () => {
    beforeEach(() => {
        mockFindUnique.mockResolvedValue(ACCOUNT);
        mockCompare.mockResolvedValue(true);
    });

    it("resets the matrícula counter and sets the partner_session cookie", async () => {
        const response = await POST(makeRequest({ matricula: MATRICULA, password: PASSWORD }));

        expect(response.status).toBe(200);
        expect(mockReset).toHaveBeenCalledWith(MATRICULA_KEY);

        const setCookie = response.headers.get("set-cookie") ?? "";
        expect(setCookie).toMatch(new RegExp(`^${PARTNER_COOKIE_NAME}=`));
        expect(setCookie).toMatch(/HttpOnly/i);
        expect(setCookie).toMatch(/SameSite=lax/i);

        const value = response.cookies.get(PARTNER_COOKIE_NAME)?.value ?? "";
        const session = readPartnerCookieValue(value);
        expect(session).toMatchObject({ id: ACCOUNT.id, v: ACCOUNT.sessionVersion });
    });

    it("does not increment the IP counter on success", async () => {
        await POST(makeRequest({ matricula: MATRICULA, password: PASSWORD }));

        expect(keysOf(mockEnforce).filter((key) => key.startsWith("partner-login:ip:"))).toEqual([]);
    });

    it("consumes the matrícula key before the lookup and resets it after the password matches", async () => {
        await POST(makeRequest({ matricula: MATRICULA, password: PASSWORD }));

        const consumeOrder = mockEnforce.mock.invocationCallOrder[0];
        const lookupOrder = mockFindUnique.mock.invocationCallOrder[0];
        const compareOrder = mockCompare.mock.invocationCallOrder[0];
        const resetOrder = mockReset.mock.invocationCallOrder[0];

        expect(keysOf(mockEnforce)).toEqual([MATRICULA_KEY]);
        expect(consumeOrder).toBeLessThan(lookupOrder);
        expect(lookupOrder).toBeLessThan(compareOrder);
        expect(compareOrder).toBeLessThan(resetOrder);
    });
});

describe("POST /api/partner/login: origin check", () => {
    it("returns 403 for a cross-origin request without touching the rate limit or the database", async () => {
        const response = await POST(
            makeRequest({ matricula: MATRICULA, password: PASSWORD }, "https://evil.example"),
        );

        expect(response.status).toBe(403);
        expect(mockPeek).not.toHaveBeenCalled();
        expect(mockEnforce).not.toHaveBeenCalled();
        expect(mockFindUnique).not.toHaveBeenCalled();
    });
});
