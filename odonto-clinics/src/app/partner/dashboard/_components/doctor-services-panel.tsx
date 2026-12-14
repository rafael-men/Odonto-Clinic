"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
    createDoctorService,
    deactivateDoctorService,
    updateDoctorService,
} from "../_actions/doctor-services";
import { currencyConverter } from "@/utils/currencyConverter";
import { formatCurrency } from "@/utils/formatCurrency";

// Formato da linha vinda da página. O tipo fica aqui porque o DAL usa Prisma e não pode ser importado no cliente.
export type DoctorServiceItem = {
    id: string;
    name: string;
    price: number;
    duration: number;
    status: boolean;
};

type DoctorServicesPanelProps = {
    services: DoctorServiceItem[];
};

type FormState = {
    name: string;
    price: string;
    duration: string;
};

const EMPTY_FORM: FormState = { name: "", price: "", duration: "" };
const GENERIC_ERROR = "Não foi possível salvar o serviço. Tente novamente.";

// Mantém só os dígitos e formata como 1.234,56 (mesmo padrão do cadastro de serviços da clínica).
function maskPrice(raw: string): string {
    const digits = raw.replace(/\D/g, "");
    if (!digits) return "";
    const reais = (parseInt(digits, 10) / 100).toFixed(2).replace(".", ",");
    return reais.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function DoctorServicesPanel({ services }: DoctorServicesPanelProps) {
    const router = useRouter();
    const [form, setForm] = useState<FormState>(EMPTY_FORM);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    function startEdit(service: DoctorServiceItem) {
        setEditingId(service.id);
        setForm({
            name: service.name,
            price: maskPrice(String(service.price)),
            duration: String(service.duration),
        });
        setError(null);
        setSuccess(null);
    }

    function cancelEdit() {
        setEditingId(null);
        setForm(EMPTY_FORM);
        setError(null);
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError(null);
        setSuccess(null);

        const price = currencyConverter(form.price);
        const duration = Number(form.duration);
        // Valor vazio gera NaN. Checo antes do envio para a mensagem não cair na validação do Zod.
        if (!Number.isInteger(price)) {
            setError("Preço inválido");
            return;
        }

        const fields = { name: form.name, price, duration };
        setBusy(true);
        try {
            const result = editingId
                ? await updateDoctorService({ serviceId: editingId, ...fields })
                : await createDoctorService(fields);

            if ("error" in result) {
                setError(result.error);
                return;
            }
            setSuccess(editingId ? "Serviço atualizado." : "Serviço cadastrado.");
            setEditingId(null);
            setForm(EMPTY_FORM);
            router.refresh();
        } catch {
            setError(GENERIC_ERROR);
        } finally {
            setBusy(false);
        }
    }

    async function handleDeactivate(serviceId: string) {
        setError(null);
        setSuccess(null);
        setBusy(true);
        try {
            const result = await deactivateDoctorService({ serviceId });
            if ("error" in result) {
                setError(result.error);
                return;
            }
            if (editingId === serviceId) {
                setEditingId(null);
                setForm(EMPTY_FORM);
            }
            setSuccess("Serviço desativado.");
            router.refresh();
        } catch {
            setError(GENERIC_ERROR);
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="space-y-6">
            <div className="space-y-3">
                <h2 className="text-lg font-semibold">Meus serviços</h2>
                {services.length === 0 ? (
                    <p className="text-sm text-gray-600">Nenhum serviço cadastrado.</p>
                ) : (
                    <ul className="divide-y rounded-md border">
                        {services.map((service) => (
                            <li key={service.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                                <div className="flex flex-col">
                                    <span className="font-medium">{service.name}</span>
                                    <span className="text-sm text-gray-600">
                                        {formatCurrency(service.price / 100)} · {service.duration} min
                                    </span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span
                                        className={`rounded px-2 py-0.5 text-xs ${service.status ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-700"}`}
                                    >
                                        {service.status ? "Ativo" : "Inativo"}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => startEdit(service)}
                                        disabled={busy}
                                        className="rounded-md border px-3 py-1 text-sm disabled:opacity-60"
                                    >
                                        Editar
                                    </button>
                                    {service.status && (
                                        <button
                                            type="button"
                                            onClick={() => void handleDeactivate(service.id)}
                                            disabled={busy}
                                            className="rounded-md border border-red-300 px-3 py-1 text-sm text-red-700 disabled:opacity-60"
                                        >
                                            Desativar
                                        </button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {error && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}
            {success && (
                <p role="status" className="text-sm text-green-700">
                    {success}
                </p>
            )}

            <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3 rounded-md border p-4">
                <h3 className="font-semibold">{editingId ? "Editar serviço" : "Novo serviço"}</h3>

                <div className="flex flex-col gap-1">
                    <label htmlFor="doctor-service-name" className="text-sm font-medium">
                        Nome
                    </label>
                    <input
                        id="doctor-service-name"
                        type="text"
                        maxLength={100}
                        value={form.name}
                        onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                        className="rounded-md border px-3 py-2 text-sm"
                    />
                </div>

                <div className="flex flex-col gap-1">
                    <label htmlFor="doctor-service-price" className="text-sm font-medium">
                        Preço (R$)
                    </label>
                    <input
                        id="doctor-service-price"
                        type="text"
                        inputMode="numeric"
                        placeholder="0,00"
                        value={form.price}
                        onChange={(event) =>
                            setForm((prev) => ({ ...prev, price: maskPrice(event.target.value) }))
                        }
                        className="rounded-md border px-3 py-2 text-sm"
                    />
                </div>

                <div className="flex flex-col gap-1">
                    <label htmlFor="doctor-service-duration" className="text-sm font-medium">
                        Duração (minutos)
                    </label>
                    <input
                        id="doctor-service-duration"
                        type="number"
                        min={1}
                        step={1}
                        value={form.duration}
                        onChange={(event) => setForm((prev) => ({ ...prev, duration: event.target.value }))}
                        className="w-fit rounded-md border px-3 py-2 text-sm"
                    />
                </div>

                <div className="flex gap-2">
                    <button
                        type="submit"
                        disabled={busy}
                        className="rounded-md bg-black px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                    >
                        {busy ? "Salvando..." : editingId ? "Salvar alterações" : "Adicionar serviço"}
                    </button>
                    {editingId && (
                        <button
                            type="button"
                            onClick={cancelEdit}
                            disabled={busy}
                            className="rounded-md border px-4 py-2 text-sm disabled:opacity-60"
                        >
                            Cancelar edição
                        </button>
                    )}
                </div>
            </form>
        </section>
    );
}
