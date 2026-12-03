import { randomInt } from "crypto";
import bcrypt from "bcryptjs";

export const PARTNER_PASSWORD_LENGTH = 16;

const PARTNER_PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

export function generatePartnerPassword(): string {
    let password = "";
    for (let i = 0; i < PARTNER_PASSWORD_LENGTH; i++) {
        password += PARTNER_PASSWORD_ALPHABET[randomInt(PARTNER_PASSWORD_ALPHABET.length)];
    }
    return password;
}

export function hashPartnerPassword(plain: string): Promise<string> {
    return bcrypt.hash(plain, 10);
}

export const DUMMY_PASSWORD_HASH: string = bcrypt.hashSync(generatePartnerPassword(), 10);
