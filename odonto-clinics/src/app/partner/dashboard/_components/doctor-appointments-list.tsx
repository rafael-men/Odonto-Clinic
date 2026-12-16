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
    durationMinutes: number;
    cancelled: boolean;
};

type DoctorAppointmentsListProps = {
    rows: DoctorAppointmentRow[];
    clinicTimes: string[];
};

// Data de hoje em São Paulo (YYYY-MM-DD).
function todayInBrazil(): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

// Soma dias a uma data YYYY-MM-DD sem depender do fuso do aparelho.
function shiftDay(date: string, delta: number): string {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day + delta)).toISOString().slice(0, 10);
}

function formatDayLabel(date: string): string {
    return new Intl.DateTimeFormat("pt-BR", {
        timeZone: "UTC",
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
    }).format(new Date(`${date}T00:00:00Z`));
}

function toMinutes(time: string): number {
    const [hour, minute] = time.split(":").map(Number);
    return hour * 60 + minute;
}

// shortcut: carrega todas as consultas do médico e filtra o dia no navegador, upgrade para filtro por data no servidor quando o histórico crescer.
export function DoctorAppointmentsList({ rows, clinicTimes }: DoctorAppointmentsListProps) {
    const [date, setDate] = useState(todayInBrazil);
    const [openId, setOpenId] = useState<string | null>(null);

    const dayRows = rows.filter((row) => row.date === date);
    const activeRows = dayRows.filter((row) => !row.cancelled);
    // Horários de funcionamento e horários com consulta, sem repetição. Formato HH:mm ordena corretamente.
    const slots = [...new Set([...clinicTimes, ...dayRows.map((row) => row.time)])].sort();

    function goTo(value: string) {
        setDate(value);
        setOpenId(null);
    }

    function startingAt(time: string): DoctorAppointmentRow | undefined {
        return dayRows.find((row) => row.time === time && !row.cancelled) ?? dayRows.find((row) => row.time === time);
    }

    function coveredBy(time: string): boolean {
        const minute = toMinutes(time);
        return activeRows.some((row) => {
            const start = toMinutes(row.time);
            return start < minute && minute < start + row.durationMinutes;
        });
    }

    return (
        <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3">
                <div>
                    <p className="font-semibold capitalize">{formatDayLabel(date)}</p>
                    <p className="text-xs text-gray-600">
                        {activeRows.length} consulta{activeRows.length !== 1 ? "s" : ""}
                    </p>
                </div>
                <div className="flex gap-2">
                    <button
                        type="button"
                        aria-label="Dia anterior"
                        onClick={() => goTo(shiftDay(date, -1))}
                        className="rounded-md border px-3 py-1 text-sm"
                    >
                        ‹
                    </button>
                    <button
                        type="button"
                        onClick={() => goTo(todayInBrazil())}
                        className="rounded-md bg-blue-600 px-3 py-1 text-sm text-white"
                    >
                        Hoje
                    </button>
                    <button
                        type="button"
                        aria-label="Próximo dia"
                        onClick={() => goTo(shiftDay(date, 1))}
                        className="rounded-md border px-3 py-1 text-sm"
                    >
                        ›
                    </button>
                </div>
            </div>

            {slots.length === 0 ? (
                <p className="text-sm text-gray-600">Nenhum horário de funcionamento configurado.</p>
            ) : (
                <ul className="divide-y rounded-md border">
                    {slots.map((time) => {
                        const row = startingAt(time);
                        const isOpen = row !== undefined && row.id === openId;
                        return (
                            <li key={time} className="flex gap-4 px-4 py-3 text-sm">
                                <span className="w-14 shrink-0 text-gray-500">{time}</span>
                                <div className="flex-1">
                                    {row ? (
                                        <>
                                            <button
                                                type="button"
                                                aria-expanded={isOpen}
                                                onClick={() => setOpenId(isOpen ? null : row.id)}
                                                className="w-full text-left"
                                            >
                                                <span className={row.cancelled ? "font-medium text-gray-500 line-through" : "font-medium"}>
                                                    {row.patientName}
                                                </span>
                                                <span className="ml-2 text-gray-600">
                                                    {row.serviceName} · {row.durationMinutes} min
                                                </span>
                                                {row.cancelled && <span className="ml-2 text-xs text-red-700">Cancelada</span>}
                                            </button>
                                            {isOpen && (
                                                <div className="mt-2 space-y-1 text-xs text-gray-700">
                                                    <p>Telefone: {row.patientPhone}</p>
                                                    <p>E-mail: {row.patientEmail}</p>
                                                </div>
                                            )}
                                        </>
                                    ) : coveredBy(time) ? (
                                        <span className="text-gray-400">Em atendimento</span>
                                    ) : (
                                        <span className="text-gray-300">Sem consulta</span>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}