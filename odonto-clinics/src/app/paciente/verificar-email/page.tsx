import Link from "next/link";
import { verifyPatientEmail } from "../_actions/verify-email";

export default async function VerifyEmailPage({
    searchParams,
}: {
    searchParams: Promise<{ token?: string }>;
}) {
    const { token } = await searchParams;
    const result = await verifyPatientEmail(token ?? "");

    return (
        <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
            <div className="bg-white rounded-2xl border shadow-sm p-8 max-w-md w-full text-center space-y-4">
                {"success" in result ? (
                    <>
                        <h1 className="text-xl font-bold text-gray-900">E-mail confirmado!</h1>
                        <p className="text-sm text-gray-500">Agora você já pode acompanhar suas consultas.</p>
                    </>
                ) : (
                    <>
                        <h1 className="text-xl font-bold text-gray-900">Não foi possível confirmar</h1>
                        <p className="text-sm text-gray-500">{result.error}</p>
                    </>
                )}
                <Link href="/paciente/consultas" className="inline-block text-sm font-semibold text-blue-600 hover:underline">
                    Ir para minhas consultas
                </Link>
            </div>
        </main>
    );
}