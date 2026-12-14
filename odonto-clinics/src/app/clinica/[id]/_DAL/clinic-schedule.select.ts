import type { Prisma } from "@/generated/prisma/client";


// Só serviços de médico ativo. O médico expõe apenas id e nome.
export const clinicScheduleSelect = {
    id: true,
    name: true,
    image: true,
    address: true,
    status: true,
    times: true,
    services: {
        where: {
            status: true,
            doctorAccountId: { not: null },
            doctorAccount: { is: { status: "ACTIVE" } },
        },
        select: {
            id: true,
            name: true,
            price: true,
            duration: true,
            doctorAccount: {
                select: { id: true, name: true },
            },
        },
    },
} satisfies Prisma.UserSelect;

export type ClinicSchedule = Prisma.UserGetPayload<{ select: typeof clinicScheduleSelect }>;