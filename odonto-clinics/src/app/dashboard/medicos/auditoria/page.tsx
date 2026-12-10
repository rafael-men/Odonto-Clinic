import getSession from "@/lib/getSession";
import { redirect } from "next/navigation";
import { PageHeader } from "../../_components/PageHeader";
import { listDoctorAuditLogs } from "../_actions/list-doctor-audit-logs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const ACTION_LABELS: Record<string, string> = {
    AVAILABILITY_ADDED: "Horário liberado",
    AVAILABILITY_REMOVED: "Horário removido",
    SERVICE_CREATED: "Serviço criado",
    SERVICE_UPDATED: "Serviço atualizado",
    SERVICE_DEACTIVATED: "Serviço desativado",
};

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
});

export default async function AuditoriaMedicosPage() {
    const session = await getSession();
    if (!session) redirect("/");

    const userId = session.user?.id!;
    const { data: rows } = await listDoctorAuditLogs();

    return (
        <>
            <PageHeader title="Auditoria de médicos" userId={userId} />
            <div className="p-4 md:p-6">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xl md:text-2xl font-semibold">Registros</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {rows.length === 0 ? (
                            <p className="text-sm text-gray-400 text-center py-8">
                                Nenhuma ação registrada ainda.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm text-left">
                                    <thead className="border-b text-gray-600">
                                        <tr>
                                            <th className="py-2 pr-4 font-medium">Data e hora</th>
                                            <th className="py-2 pr-4 font-medium">Médico</th>
                                            <th className="py-2 font-medium">Ação</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {rows.map((row, index) => (
                                            <tr key={`${row.createdAt.toISOString()}-${index}`} className="border-b last:border-0">
                                                <td className="py-2 pr-4 whitespace-nowrap text-gray-700">
                                                    {dateTimeFormatter.format(row.createdAt)}
                                                </td>
                                                <td className="py-2 pr-4 text-gray-800">{row.doctor.name}</td>
                                                <td className="py-2 text-gray-800">
                                                    {ACTION_LABELS[row.action] ?? row.action}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </>
    );
}
