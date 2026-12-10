import getSession from "@/lib/getSession";
import { redirect } from "next/navigation";
import { PageHeader } from "../_components/PageHeader";
import { listDoctorAccounts } from "./_actions/list-doctor-accounts";
import { DoctorsPanel } from "./_components/doctors-panel";

export default async function Medicos() {
    const session = await getSession();
    if (!session) {
        redirect('/');
    }

    const result = await listDoctorAccounts();
    const doctors = result.data
        .filter((doctor) => doctor.status === "ACTIVE")
        .map(({ id, name, matricula }) => ({ id, name, matricula }));

    return (
        <>
            <PageHeader title="Médicos" userId={session.user?.id!} />
            <DoctorsPanel doctors={doctors} />
        </>
    )
}
