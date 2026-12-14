'use client'

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import Logo from "../../../public/icon.png";

const GENERIC_ERROR = "Erro inesperado. Tente novamente.";

export default function PartnerLoginPage() {
    const router = useRouter();
    const [matricula, setMatricula] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setError(null);
        setLoading(true);
        try {
            const res = await fetch('/api/partner/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ matricula, password }),
            });
            if (res.ok) {
                await router.push('/partner/dashboard');
                return;
            }
            const data = await res.json().catch(() => null);
            setError(typeof data?.error === 'string' ? data.error : GENERIC_ERROR);
            setLoading(false);
        } catch {
            setError(GENERIC_ERROR);
            setLoading(false);
        }
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
            <div className="w-full max-w-md bg-white rounded-2xl border border-gray-200 shadow-sm p-8 space-y-6">
                <div className="flex flex-col items-center gap-2">
                    <Link href="/">
                        <Image src={Logo} alt="Logo" className="w-10 h-10" />
                    </Link>
                    <h1 className="text-xl font-semibold text-gray-800">Área do médico</h1>
                    <p className="text-sm text-gray-500">Entre com sua matrícula e senha</p>
                </div>

                <form
                    onSubmit={(e) => void handleSubmit(e)}
                    className="space-y-4"
                    aria-describedby={error ? 'partner-login-error' : undefined}
                >
                    <div className="space-y-1">
                        <Label htmlFor="matricula">Matrícula</Label>
                        <Input
                            id="matricula"
                            name="matricula"
                            type="text"
                            inputMode="numeric"
                            autoComplete="username"
                            placeholder="Somente números"
                            value={matricula}
                            onChange={(e) => setMatricula(e.target.value)}
                            required
                        />
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor="password">Senha</Label>
                        <Input
                            id="password"
                            name="password"
                            type="password"
                            autoComplete="current-password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                        />
                    </div>

                    {error && (
                        <p id="partner-login-error" role="alert" className="text-sm text-red-600">
                            {error}
                        </p>
                    )}

                    <Button type="submit" className="w-full bg-blue-600 text-white" disabled={loading}>
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Entrar'}
                    </Button>
                </form>
            </div>
        </div>
    );
}
