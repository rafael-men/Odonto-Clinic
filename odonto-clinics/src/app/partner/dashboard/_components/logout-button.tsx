"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const LOGOUT_ERROR = "Não foi possível sair. Tente novamente.";

export function LogoutButton() {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function handleLogout() {
        setBusy(true);
        setError(null);
        try {
            const res = await fetch("/api/partner/logout", { method: "POST" });
            if (!res.ok) {
                setError(LOGOUT_ERROR);
                return;
            }
            void router.push("/partner");
        } catch {
            setError(LOGOUT_ERROR);
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="flex flex-col items-end gap-1">
            <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={busy}
                className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-60"
            >
                {busy ? "Saindo..." : "Sair"}
            </button>
            {error && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}
        </div>
    );
}
