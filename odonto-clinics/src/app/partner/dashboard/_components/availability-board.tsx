"use client";

import { useEffect, useState } from "react";
import { setAvailability } from "../_actions/set-availability";
import { loadAvailability } from "../_actions/load-availability";

type AvailabilityBoardProps = {
    clinicTimes: string[];
};

const GENERIC_ERROR = "Não foi possível alterar este horário. Tente novamente.";
const SHOWN_CODES = new Set(["OUT_OF_HOURS", "SLOT_BOOKED", "CLINIC_INACTIVE", "PAST_DATE"]);

// Data de hoje em São Paulo (YYYY-MM-DD). Comparar strings nesse formato ordena por data.
function todayInBrazil(): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

export function AvailabilityBoard({ clinicTimes }: AvailabilityBoardProps) {
    const today = todayInBrazil();
    const [date, setDate] = useState(today);
    const [marked, setMarked] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(true);
    const [pending, setPending] = useState<Set<string>>(new Set());
    const [message, setMessage] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        void (async () => {
            const result = await loadAvailability(date);
            if (!active) return;
            if ("error" in result) {
                setMessage(result.error);
                setMarked(new Set());
            } else {
                setMessage(null);
                setMarked(new Set(result.data));
            }
            setLoading(false);
        })();
        return () => {
            active = false;
        };
    }, [date]);

    function handleDateChange(value: string) {
        if (!value) return;
        setLoading(true);
        setMessage(null);
        setDate(value);
    }

    async function toggle(time: string, available: boolean) {
        setMessage(null);
        setPending((prev) => new Set(prev).add(time));
        const result = await setAvailability({ date, time, available });
        setPending((prev) => {
            const next = new Set(prev);
            next.delete(time);
            return next;
        });

        if ("error" in result) {
            setMessage(SHOWN_CODES.has(result.code) ? result.error : GENERIC_ERROR);
            return;
        }
        setMarked((prev) => {
            const next = new Set(prev);
            if (result.data.available) next.add(time);
            else next.delete(time);
            return next;
        });
    }

    const isPastDate = date < today;
    // O seletor fica travado enquanto um horário é gravado, para a resposta não cair em outra data.
    const isSaving = pending.size > 0;

    return (
        <section className="space-y-4">
            <div className="flex flex-col gap-1">
                <label htmlFor="availability-date" className="text-sm font-medium">
                    Data
                </label>
                <input
                    id="availability-date"
                    type="date"
                    min={today}
                    value={date}
                    disabled={isSaving}
                    onChange={(event) => handleDateChange(event.target.value)}
                    className="w-fit rounded-md border px-3 py-2 text-sm"
                />
            </div>

            {message && (
                <p role="alert" className="text-sm text-red-600">
                    {message}
                </p>
            )}

            {clinicTimes.length === 0 ? (
                <p className="text-sm text-gray-600">A clínica não tem horários de funcionamento configurados.</p>
            ) : (
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {clinicTimes.map((time) => {
                        const checked = marked.has(time);
                        const busy = loading || isPastDate || pending.has(time);
                        const id = `slot-${time.replace(":", "")}`;
                        return (
                            <li key={time}>
                                <label
                                    htmlFor={id}
                                    className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${busy ? "opacity-60" : "cursor-pointer"}`}
                                >
                                    <input
                                        id={id}
                                        type="checkbox"
                                        checked={checked}
                                        disabled={busy}
                                        onChange={(event) => void toggle(time, event.target.checked)}
                                    />
                                    <span>{time}</span>
                                </label>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
