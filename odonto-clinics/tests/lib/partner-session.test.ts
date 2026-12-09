/** @jest-environment node */

process.env.AUTH_SECRET = "segredo-de-teste-parceiro";

import {
    createPartnerCookieValue,
    readPartnerCookieValue,
    partnerCookieOptions,
    PARTNER_SESSION_TTL_MS,
} from "@/lib/partner-session";
import { createPatientCookieValue } from "@/lib/patient-session";

const ORIGINAL_SECRET = process.env.AUTH_SECRET;
const HOUR_MS = 60 * 60 * 1000;
const T = Date.parse("2030-01-01T12:00:00Z");

function otherChar(c: string): string {
    return c === "A" ? "B" : "A";
}

function flipAt(value: string, index: number): string {
    return value.slice(0, index) + otherChar(value[index]) + value.slice(index + 1);
}

afterEach(() => {
    process.env.AUTH_SECRET = ORIGINAL_SECRET;
});

describe("partner session cookie", () => {
    it("round trip devolve o mesmo id e v", () => {
        const raw = createPartnerCookieValue("doc-1", 3, T);
        const payload = readPartnerCookieValue(raw, T);

        expect(payload).not.toBeNull();
        expect(payload?.id).toBe("doc-1");
        expect(payload?.v).toBe(3);
    });

    it("assinatura com o primeiro caractere alterado é rejeitada", () => {
        const raw = createPartnerCookieValue("doc-1", 1, T);
        const [encoded, signature] = raw.split(".");
        const tampered = `${encoded}.${flipAt(signature, 0)}`;

        expect(readPartnerCookieValue(tampered, T)).toBeNull();
    });

    it("assinatura com o último caractere alterado é rejeitada", () => {
        const raw = createPartnerCookieValue("doc-1", 1, T);
        const [encoded, signature] = raw.split(".");
        const tampered = `${encoded}.${flipAt(signature, signature.length - 1)}`;

        expect(readPartnerCookieValue(tampered, T)).toBeNull();
    });

    it("payload com o primeiro caractere alterado é rejeitado", () => {
        const raw = createPartnerCookieValue("doc-1", 1, T);
        const [encoded, signature] = raw.split(".");
        const tampered = `${flipAt(encoded, 0)}.${signature}`;

        expect(readPartnerCookieValue(tampered, T)).toBeNull();
    });

    it("payload com o último caractere alterado é rejeitado", () => {
        const raw = createPartnerCookieValue("doc-1", 1, T);
        const [encoded, signature] = raw.split(".");
        const tampered = `${flipAt(encoded, encoded.length - 1)}.${signature}`;

        expect(readPartnerCookieValue(tampered, T)).toBeNull();
    });

    it("exp expirado (T + 8h + 1ms) retorna null", () => {
        const raw = createPartnerCookieValue("doc-1", 1, T);

        expect(readPartnerCookieValue(raw, T + 8 * HOUR_MS + 1)).toBeNull();
    });

    it("cookie lido em T + 7h ainda retorna o payload", () => {
        const raw = createPartnerCookieValue("doc-1", 2, T);
        const payload = readPartnerCookieValue(raw, T + 7 * HOUR_MS);

        expect(payload).not.toBeNull();
        expect(payload?.id).toBe("doc-1");
        expect(payload?.v).toBe(2);
    });

    it("AUTH_SECRET trocado entre criação e leitura retorna null", () => {
        const raw = createPartnerCookieValue("doc-1", 1, T);
        process.env.AUTH_SECRET = "outro-segredo";

        expect(readPartnerCookieValue(raw, T)).toBeNull();
    });

    it("cookie de paciente é rejeitado pela leitura de parceiro", () => {
        const patientRaw = createPatientCookieValue("pac-1", "fingerprint");

        expect(readPartnerCookieValue(patientRaw, T)).toBeNull();
    });

    it("valor com mais de um ponto retorna null", () => {
        const raw = createPartnerCookieValue("doc-1", 1, T);

        expect(readPartnerCookieValue(`${raw}.extra`, T)).toBeNull();
    });

    it("string vazia retorna null", () => {
        expect(readPartnerCookieValue("", T)).toBeNull();
    });

    it("opções do cookie: httpOnly, sameSite lax, path / e maxAge de 8 horas", () => {
        expect(partnerCookieOptions.httpOnly).toBe(true);
        expect(partnerCookieOptions.sameSite).toBe("lax");
        expect(partnerCookieOptions.path).toBe("/");
        expect(partnerCookieOptions.maxAge).toBe(8 * 60 * 60);
        expect(partnerCookieOptions.maxAge).toBe(PARTNER_SESSION_TTL_MS / 1000);
    });
});
