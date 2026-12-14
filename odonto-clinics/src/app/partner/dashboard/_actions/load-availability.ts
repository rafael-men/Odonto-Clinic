'use server'

import { AuthorizationError } from "@/lib/authorization";
import { getAvailabilityForDate } from "../_dal/doctor-queries";

export type LoadAvailabilityResult =
    | { data: string[] }
    | { error: string; code: string };


export async function loadAvailability(date: string): Promise<LoadAvailabilityResult> {
    try {
        const rows = await getAvailabilityForDate(date);
        return { data: rows.map((row) => row.time) };
    } catch (err) {
        if (err instanceof AuthorizationError) return { error: "Não autorizado", code: "UNAUTHENTICATED" };
        if (err instanceof Error && err.message === "INVALID_DATE") return { error: "Data inválida", code: "VALIDATION" };
        console.error("[load-availability] falha ao ler disponibilidade", err instanceof Error ? err.name : "");
        return { error: "Erro interno. Tente novamente.", code: "INTERNAL" };
    }
}
