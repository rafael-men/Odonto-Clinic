'use client'

import { useState } from "react";
import { Mail, Loader2 } from "lucide-react";
import { resendPatientVerification } from "../../_actions/verify-email";
import { useToast } from "@/components/toast-provider";

export function VerifyEmailNotice({ email }: { email: string }) {
    const [loading, setLoading] = useState(false);
    const { addToast } = useToast();

    async function handleResend() {
        setLoading(true);
        try {
            const res = await resendPatientVerification();
            if ("error" in res) {
                addToast(res.error, 'error');
            } else {
                addToast('Enviamos um novo link de confirmação.', 'success');
            }
        } catch {
            addToast('Erro inesperado. Tente novamente.', 'error');
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="bg-white rounded-2xl border border-amber-100 shadow-sm p-10 text-center space-y-3">
            <Mail className="w-10 h-10 mx-auto text-amber-500" />
            <p className="font-bold text-gray-900">Confirme seu e-mail para ver suas consultas</p>
            <p className="text-sm text-gray-500">
                Enviamos um link para <strong>{email}</strong>. Ele expira em 24 horas.
            </p>
            <button
                type="button"
                onClick={handleResend}
                disabled={loading}
                className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:underline disabled:opacity-50"
            >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                Reenviar e-mail de confirmação
            </button>
        </div>
    );
}