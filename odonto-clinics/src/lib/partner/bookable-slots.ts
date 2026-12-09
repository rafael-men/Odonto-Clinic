export const SLOT_MINUTES = 30;

function toMinutes(time: string): number {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
}

function fromMinutes(total: number): string {
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}


export function coveredSlots(start: string, durationMinutes: number): string[] {
    const count = Math.ceil(durationMinutes / SLOT_MINUTES);
    const startMinutes = toMinutes(start);
    const slots: string[] = [];
    for (let k = 0; k < count; k++) {
        slots.push(fromMinutes(startMinutes + k * SLOT_MINUTES));
    }
    return slots;
}

export function computeBookableSlots(input: {
    clinicTimes: string[];
    clinicActive: boolean;
    doctorTimes: string[];
    durationMinutes: number;
    bookedAppointments: { start: string; durationMinutes: number }[];
    isPast: (time: string) => boolean;
}): string[] {
    if (!input.clinicActive) return [];

    const doctorTimes = new Set(input.doctorTimes);
    const candidates = new Set(input.clinicTimes.filter((time) => doctorTimes.has(time)));

    const booked = input.bookedAppointments.map((appointment) => {
        const start = toMinutes(appointment.start);
        return { start, end: start + appointment.durationMinutes };
    });

    const duration = input.durationMinutes;

    return [...candidates]
        .filter((start) => !input.isPast(start))
        .filter((start) => coveredSlots(start, duration).every((slot) => candidates.has(slot)))
        .filter((start) => {
            const startMinutes = toMinutes(start);
            const endMinutes = startMinutes + duration;
            return booked.every((b) => !(startMinutes < b.end && b.start < endMinutes));
        })
        .sort((a, b) => toMinutes(a) - toMinutes(b));
}
