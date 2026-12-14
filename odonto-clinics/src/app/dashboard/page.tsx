import getSession from "@/lib/getSession";
import { redirect } from "next/navigation";
import { CopyLink } from "./_components/button-link";
import { Reminder } from "../_components/reminder";
import { PageHeader } from "./_components/PageHeader";
import Appointments from "../_components/appointments";


export default async function Dashboard() {
  const session = await getSession();
  if (!session) {
    redirect('/');
  }
  return (
    <main>
      <PageHeader title="Agendamentos" userId={session.user?.id!} />
      <div className="space-x-2 flex items-center justify-end">
        <CopyLink userId={session.user?.id!} />
      </div>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2 mt-4">
        <Appointments userId={session.user?.id!} />
        <Reminder userId={session.user?.id!} />
      </section>
    </main>
  )
}