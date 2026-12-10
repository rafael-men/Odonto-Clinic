/** @jest-environment node */

import { NextRequest } from "next/server";
import { POST } from "@/app/api/partner/logout/route";

const mockDoctorAccount = {
    findUnique: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
};

jest.mock("@/lib/prisma", () => ({
    __esModule: true,
    default: { doctorAccount: mockDoctorAccount },
    prisma: { doctorAccount: mockDoctorAccount },
}));

function makeRequest(headers: Record<string, string> = {}) {
    return new NextRequest("http://localhost/api/partner/logout", {
        method: "POST",
        headers: { host: "localhost", ...headers },
    });
}

describe("POST /api/partner/logout", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("clears the partner_session cookie with an empty value and Max-Age 0", async () => {
        const response = await POST(makeRequest({ origin: "http://localhost" }));

        expect(response.status).toBe(200);
        const setCookie = response.headers.get("set-cookie") ?? "";
        expect(setCookie).toMatch(/^partner_session=;/);
        expect(setCookie).toMatch(/Max-Age=0/i);
    });

    it("does not change any mockDoctorAccount row, so sessionVersion stays the same", async () => {
        await POST(makeRequest({ origin: "http://localhost" }));

        expect(mockDoctorAccount.findUnique).not.toHaveBeenCalled();
        expect(mockDoctorAccount.update).not.toHaveBeenCalled();
        expect(mockDoctorAccount.updateMany).not.toHaveBeenCalled();
    });

    it("returns 403 with the access denied body and does not clear the cookie when Origin is foreign", async () => {
        const response = await POST(makeRequest({ origin: "http://evil.example" }));

        expect(response.status).toBe(403);
        await expect(response.json()).resolves.toEqual({ error: "Acesso negado" });
        expect(response.headers.get("set-cookie")).toBeNull();
    });

    it("returns 200 with { ok: true } when no Origin header is sent", async () => {
        const response = await POST(makeRequest());

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({ ok: true });
    });
});
