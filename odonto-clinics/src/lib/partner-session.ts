import { createHmac, timingSafeEqual } from "crypto";

export const PARTNER_COOKIE_NAME = "partner_session";
export const PARTNER_SESSION_TTL_MS = 8 * 60 * 60 * 1000;

type PartnerSessionPayload = {
   id: string;
   v: number;
   exp: number;
};


function signingKey(): Buffer {
   const secret = process.env.AUTH_SECRET;
   if (!secret) {
      throw new Error("AUTH_SECRET não está definido.");
   }
   return createHmac("sha256", secret).update("partner-session-key").digest();
}

function sign(data: string): string {
   return createHmac("sha256", signingKey()).update(data).digest("base64url");
}

export function createPartnerCookieValue(
   doctorId: string,
   version: number,
   now: number = Date.now(),
): string {
   const payload: PartnerSessionPayload = {
      id: doctorId,
      v: version,
      exp: now + PARTNER_SESSION_TTL_MS,
   };
   const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
   return `${encoded}.${sign(encoded)}`;
}

export function readPartnerCookieValue(
   raw: string,
   now: number = Date.now(),
): PartnerSessionPayload | null {
   const parts = raw.split(".");
   if (parts.length !== 2) return null;
   const [encoded, signature] = parts;

   const expected = Buffer.from(sign(encoded));
   const received = Buffer.from(signature);
   if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
      return null;
   }

   let payload: unknown;
   try {
      payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
   } catch {
      return null;
   }
   if (typeof payload !== "object" || payload === null) return null;

   const { id, v, exp } = payload as Partial<PartnerSessionPayload>;
   if (
      typeof id !== "string" ||
      typeof v !== "number" ||
      typeof exp !== "number" ||
      !Number.isFinite(v) ||
      !Number.isFinite(exp)
   ) {
      return null;
   }
   if (exp < now) return null;

   return { id, v, exp };
}

export const partnerCookieOptions = {
   httpOnly: true,
   secure: process.env.NODE_ENV === "production",
   sameSite: "lax" as const,
   path: "/",
   maxAge: PARTNER_SESSION_TTL_MS / 1000,
};
