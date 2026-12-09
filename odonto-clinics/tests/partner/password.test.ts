/** @jest-environment node */

import bcrypt from "bcryptjs";
import {
    PARTNER_PASSWORD_LENGTH,
    generatePartnerPassword,
    hashPartnerPassword,
} from "@/lib/partner/password";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

describe("generatePartnerPassword", () => {
    it("returns a 16-character password", () => {
        expect(PARTNER_PASSWORD_LENGTH).toBe(16);
        expect(generatePartnerPassword()).toHaveLength(16);
    });

    it("uses only characters from the alphabet, never the ambiguous I, O, l, 0 or 1", () => {
        for (let i = 0; i < 200; i++) {
            const password = generatePartnerPassword();
            for (const ch of password) {
                expect(ALPHABET).toContain(ch);
            }
            expect(password).not.toMatch(/[IOl01]/);
        }
    });

    it("returns different values on two calls", () => {
        expect(generatePartnerPassword()).not.toBe(generatePartnerPassword());
    });
});

describe("hashPartnerPassword", () => {
    it("produces a bcrypt hash at cost 10 that verifies the plain text", async () => {
        const plain = generatePartnerPassword();
        const hash = await hashPartnerPassword(plain);

        expect(hash).toMatch(/^\$2[aby]\$10\$/);
        expect(await bcrypt.compare(plain, hash)).toBe(true);
    });

    it("does not return the plain text and does not verify a different password", async () => {
        const plain = generatePartnerPassword();
        const hash = await hashPartnerPassword(plain);

        expect(hash).not.toBe(plain);
        expect(await bcrypt.compare(`${plain}x`, hash)).toBe(false);
    });
});
