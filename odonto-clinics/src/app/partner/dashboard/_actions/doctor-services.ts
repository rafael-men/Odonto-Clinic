'use server'

import prisma from "@/lib/prisma";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { AuthorizationError } from "@/lib/authorization";
import { requireDoctor, type DoctorSession } from "@/lib/auth-guards";
import { writeDoctorAudit } from "@/lib/partner/audit";
import {
    serviceDurationSchema,
    serviceNameSchema,
    servicePriceSchema,
} from "@/lib/partner/validation";

const ServiceFieldsSchema = z.object({
    name: serviceNameSchema,
    price: servicePriceSchema,
    duration: serviceDurationSchema,
});

const UpdateServiceSchema = ServiceFieldsSchema.extend({
    serviceId: z.string().min(1, "Serviço não encontrado"),
});

const ServiceIdSchema = z.object({
    serviceId: z.string().min(1, "Serviço não encontrado"),
});

export type CreateDoctorServiceInput = z.input<typeof ServiceFieldsSchema>;
export type UpdateDoctorServiceInput = z.input<typeof UpdateServiceSchema>;
export type DeactivateDoctorServiceInput = z.input<typeof ServiceIdSchema>;

export type DoctorServiceResult =
    | { data: { id: string } }
    | { error: string; code: string };

type WriteOutcome = { error: string; code: string } | { id: string };

const CLINIC_INACTIVE_MESSAGE = "A clínica está com o agendamento desativado. Não é possível alterar serviços.";
const NOT_FOUND_SERVICE = { error: "Serviço não encontrado", code: "NOT_FOUND" };

function isUniqueViolation(err: unknown): boolean {
    return typeof err === "object" && err !== null && "code" in err && err.code === "P2002";
}

// Roda a escrita numa transação só. Recusa quando a clínica está inativa e grava a auditoria
// junto com a mudança, para que uma falha reverta as duas.
async function runServiceWrite(
    session: DoctorSession,
    work: (tx: Prisma.TransactionClient) => Promise<WriteOutcome>,
): Promise<DoctorServiceResult> {
    try {
        const outcome = await prisma.$transaction(async (tx): Promise<WriteOutcome> => {
            const clinic = await tx.user.findUnique({
                where: { id: session.clinicaId },
                select: { status: true },
            });
            if (!clinic) return { error: "Registro não encontrado", code: "NOT_FOUND" };
            if (!clinic.status) return { error: CLINIC_INACTIVE_MESSAGE, code: "CLINIC_INACTIVE" };
            return work(tx);
        });

        if ("error" in outcome) return outcome;
        return { data: outcome };
    } catch (err) {
        if (isUniqueViolation(err)) return { error: "Serviço já cadastrado", code: "SERVICE_DUPLICATE" };
        console.error("[doctor-services] falha ao gravar serviço", err instanceof Error ? err.name : "");
        return { error: "Erro interno. Tente novamente.", code: "INTERNAL" };
    }
}

async function resolveDoctor(): Promise<DoctorSession | DoctorServiceResult> {
    try {
        return await requireDoctor();
    } catch (err) {
        if (err instanceof AuthorizationError) return { error: "Não autorizado", code: "UNAUTHENTICATED" };
        throw err;
    }
}

function isSessionFailure(value: DoctorSession | DoctorServiceResult): value is DoctorServiceResult {
    return "error" in value;
}

export async function createDoctorService(input: CreateDoctorServiceInput): Promise<DoctorServiceResult> {
    const session = await resolveDoctor();
    if (isSessionFailure(session)) return session;

    const parsed = ServiceFieldsSchema.safeParse(input);
    if (!parsed.success) return { error: parsed.error.issues[0].message, code: "VALIDATION" };

    const { name, price, duration } = parsed.data;

    return runServiceWrite(session, async (tx) => {
        const service = await tx.service.create({
            data: {
                name,
                price,
                duration,
                status: true,
                userId: session.clinicaId,
                doctorAccountId: session.id,
            },
            select: { id: true },
        });
        await writeDoctorAudit(tx, {
            clinicaId: session.clinicaId,
            doctorAccountId: session.id,
            action: "SERVICE_CREATED",
            targetId: service.id,
        });
        return { id: service.id };
    });
}

export async function updateDoctorService(input: UpdateDoctorServiceInput): Promise<DoctorServiceResult> {
    const session = await resolveDoctor();
    if (isSessionFailure(session)) return session;

    const parsed = UpdateServiceSchema.safeParse(input);
    if (!parsed.success) return { error: parsed.error.issues[0].message, code: "VALIDATION" };

    const { serviceId, name, price, duration } = parsed.data;

    return runServiceWrite(session, async (tx) => {
        // O filtro por doctorAccountId faz serviço de outro médico virar "não encontrado".
        const result = await tx.service.updateMany({
            where: { id: serviceId, doctorAccountId: session.id },
            data: { name, price, duration },
        });
        if (result.count === 0) return NOT_FOUND_SERVICE;

        await writeDoctorAudit(tx, {
            clinicaId: session.clinicaId,
            doctorAccountId: session.id,
            action: "SERVICE_UPDATED",
            targetId: serviceId,
        });
        return { id: serviceId };
    });
}

export async function deactivateDoctorService(input: DeactivateDoctorServiceInput): Promise<DoctorServiceResult> {
    const session = await resolveDoctor();
    if (isSessionFailure(session)) return session;

    const parsed = ServiceIdSchema.safeParse(input);
    if (!parsed.success) return { error: parsed.error.issues[0].message, code: "VALIDATION" };

    const { serviceId } = parsed.data;

    return runServiceWrite(session, async (tx) => {
        // Desativar só mexe no campo status. Consultas existentes continuam ligadas ao serviço.
        const result = await tx.service.updateMany({
            where: { id: serviceId, doctorAccountId: session.id, status: true },
            data: { status: false },
        });

        if (result.count === 0) {
            const owned = await tx.service.findFirst({
                where: { id: serviceId, doctorAccountId: session.id },
                select: { id: true },
            });
            // Já desativado: não há mudança de estado, então não grava auditoria.
            if (!owned) return NOT_FOUND_SERVICE;
            return { id: serviceId };
        }

        await writeDoctorAudit(tx, {
            clinicaId: session.clinicaId,
            doctorAccountId: session.id,
            action: "SERVICE_DEACTIVATED",
            targetId: serviceId,
        });
        return { id: serviceId };
    });
}
