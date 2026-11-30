/** @jest-environment node */

jest.mock("@/lib/auth", () => ({ auth: jest.fn() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
    __esModule: true,
    default: {
        reminder: { create: jest.fn(), deleteMany: jest.fn() },
        service: { create: jest.fn(), update: jest.fn(), findFirst: jest.fn() },
        user: { update: jest.fn() },
        appointments: { updateMany: jest.fn() },
    },
}));

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { createReminder } from "../../src/app/dashboard/_actions/create-reminder";
import { createService } from "../../src/app/dashboard/services/_actions/createService";
import { deleteService } from "../../src/app/dashboard/services/_actions/delete-service";
import { updateProfile } from "../../src/app/dashboard/profile/_actions/update_prof";
import { updateProfileImage } from "../../src/app/dashboard/profile/_actions/update-image";
import { cancelAppointment } from "../../src/app/_actions-appointments/cancel-appointment";

const mockAuth = auth as unknown as jest.Mock;
const db = prisma as any;

beforeEach(() => {
    jest.clearAllMocks();
    // Sem sessão: todas as actions abaixo precisam recusar a chamada sem gravar nada.
    mockAuth.mockResolvedValue(null);
});

describe("actions da clínica sem sessão", () => {
    it("createReminder recusa e não cria lembrete", async () => {
        const result = await createReminder("Ligar para o paciente");

        expect(result).toEqual({ error: "Não autorizado" });
        expect(db.reminder.create).not.toHaveBeenCalled();
    });

    it("createService recusa e não cria serviço", async () => {
        const result = await createService({ name: "Limpeza", price: 5000, duration: 30 });

        expect(result).toEqual({ success: false, error: "Usuário não autenticado" });
        expect(db.service.create).not.toHaveBeenCalled();
    });

    it("deleteService recusa e não altera serviço", async () => {
        const result = await deleteService({ serviceId: "s1" });

        expect(result.success).toBe(false);
        expect(db.service.update).not.toHaveBeenCalled();
    });

    it("updateProfile recusa e não altera a clínica", async () => {
        const result: any = await updateProfile({ name: "Clínica", timeZone: "America/Sao_Paulo", times: [] });

        expect(result).toHaveProperty("error");
        expect(db.user.update).not.toHaveBeenCalled();
    });

    it("updateProfileImage recusa e não altera a imagem", async () => {
        const result: any = await updateProfileImage("data:image/png;base64,AAAA");

        expect(result).toHaveProperty("error");
        expect(db.user.update).not.toHaveBeenCalled();
    });

    it("cancelAppointment recusa e não cancela agendamento", async () => {
        const result = await cancelAppointment({ appointmentId: "appt-1" });

        expect(result).toEqual({ error: "Usuário não autenticado" });
        expect(db.appointments.updateMany).not.toHaveBeenCalled();
    });
});