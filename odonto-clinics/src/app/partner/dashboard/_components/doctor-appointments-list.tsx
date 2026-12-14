"use client";

import { useState } from "react";

// Já serializado no servidor: `date` é YYYY-MM-DD, nunca um objeto Date.
export type DoctorAppointmentRow = {
    id: string;
    date: string;
    time: string;
    patientName: string;
    patientPhone: string;
    patientEmail: string;
    serviceName: string;
    // Texto que substitui o horário, por exemplo "Cancelada". Ausente em consultas normais.
    statusLabel?: string;
};

type DoctorAppointmentsListProps = {
    rows: DoctorAppointmentRow[];
};

// Meio-dia em Brasília evita que a data mude de dia ao converter o fuso.
function formatDateBrazil(date: string): string {
    return new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    }).format(new Date(`${date}T12:00:00-03:00`));
}

// Ordena por data e depois por horário. Strings YYYY-MM-DD e HH:mm ordenam corretamente.
function byDateThenTime(a: DoctorAppointmentRow, b: DoctorAppointmentRow): number {
    return a.date.localeCompare(b.date) || a.time.localeCompare(b.time);
}

export function DoctorAppointmentsList({ rows }: DoctorAppointmentsListProps) {
    const [selectedId, setSelectedId] = useState<string | null>(null);

    if (rows.length === 0) {
        return <p className="text-sm text-gray-600">Nenhuma consulta marcada</p>;
    }

    const sorted = [...rows].sort(byDateThenTime);
    const selected = sorted.find((row) => row.id === selectedId) ?? null;

    return (
        <section className="space-y-4">
            <ul className="divide-y rounded-md border">
                {sorted.map((row) => {
                    const active = row.id === selectedId;
                    return (
                        <li key={row.id}>
                            <button
                                type="button"
                                aria-pressed={active}
                                onClick={() => setSelectedId(active ? null : row.id)}
                                className={`flex w-full flex-wrap gap-x-4 gap-y-1 px-3 py-2 text-left text-sm hover:bg-gray-50 ${active ? "bg-blue-50" : ""}`}
                            >
                                <span className="font-medium">{formatDateBrazil(row.date)}</span>
                                <span className={row.statusLabel ? "text-red-700" : undefined}>
                                    {row.statusLabel ?? row.time}
                                </span>
                                <span>{row.patientName}</span>
                                <span className="text-gray-600">{row.serviceName}</span>
                            </button>
                        </li>
                    );
                })}
            </ul>

            {selected && (
                <div className="rounded-md border p-4 text-sm space-y-1" aria-live="polite">
                    <p>
                        <span className="font-medium">Paciente: </span>
                        {selected.patientName}
                    </p>
                    <p>
                        <span className="font-medium">Telefone: </span>
                        {selected.patientPhone}
                    </p>
                    <p>
                        <span className="font-medium">E-mail: </span>
                        {selected.patientEmail}
                    </p>
                </div>
            )}
        </section>
    );
}
