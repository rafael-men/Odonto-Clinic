import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { AuthorizationError } from "@/lib/authorization";
import { requireDoctor } from "@/lib/auth-guards";
import { getDoctorAppointments, getDoctorServices } from "./_dal/doctor-queries";
import { AvailabilityBoard } from "./_components/availability-board";
import { DoctorServicesPanel, type DoctorServiceItem } from "./_components/doctor-services-panel";
import { DoctorAppointmentsList, type DoctorAppointmentRow } from "./_components/doctor-appointments-list";
import { LogoutButton } from "./_components/logout-button";

// Data gravada à meia-noite do servidor. Em UTC, a meia-noite continua no mesmo dia. Brasília (UTC-3) faria a data cair um dia antes.
function toDateKey(value: Date): string {
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

export default async function PartnerDashboardPage() {
    let session;
    try {
        session = await requireDoctor();
    } catch (err) {
        if (err instanceof AuthorizationError) redirect("/partner");
        throw err;
    }

    const [services, appointments, clinic] = await Promise.all([
        getDoctorServices(),
        getDoctorAppointments(),
        prisma.user.findUnique({ where: { id: session.clinicaId }, select: { times: true } }),
    ]);

    const clinicTimes = clinic?.times ?? [];

    const serviceItems: DoctorServiceItem[] = services.map((service) => ({
        id: service.id,
        name: service.name,
        price: service.price,
        duration: service.duration,
        status: service.status,
    }));

    const rows: DoctorAppointmentRow[] = appointments.map((appointment) => ({
        id: appointment.id,
        date: toDateKey(appointment.AppointmentDate),
        time: appointment.time,
        patientName: appointment.name,
        patientPhone: appointment.phone,
        patientEmail: appointment.email,
        serviceName: appointment.service?.name ?? "",
        durationMinutes: appointment.service?.duration ?? 0,
        cancelled: appointment.status === "cancelled",
    }));

    return (
        <main className="mx-auto max-w-5xl space-y-10 px-4 py-8">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold text-gray-800">Área do médico</h1>
                    <p className="text-sm text-gray-600">{session.name}</p>
                </div>
                <LogoutButton />
            </header>

            <section className="space-y-3">
                <h2 className="text-lg font-semibold">Disponibilidade</h2>
                <AvailabilityBoard clinicTimes={clinicTimes} />
            </section>

            <DoctorServicesPanel services={serviceItems} />

            <section className="space-y-3">
                <h2 className="text-lg font-semibold">Agenda</h2>
                <DoctorAppointmentsList rows={rows} clinicTimes={clinicTimes} />
            </section>
        </main>
    );
}
