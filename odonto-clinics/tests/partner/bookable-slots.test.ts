import { computeBookableSlots, coveredSlots } from "@/lib/partner/bookable-slots";

const neverPast = () => false;

const baseInput = {
  clinicTimes: ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30"],
  clinicActive: true,
  doctorTimes: ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30"],
  durationMinutes: 60,
  bookedAppointments: [],
  isPast: neverPast,
};

describe("computeBookableSlots", () => {
  it("retorna lista vazia quando a clínica está inativa", () => {
    const result = computeBookableSlots({ ...baseInput, clinicActive: false });
    expect(result).toEqual([]);
  });

  it("retorna lista vazia quando o médico não tem disponibilidade", () => {
    const result = computeBookableSlots({ ...baseInput, doctorTimes: [] });
    expect(result).toEqual([]);
  });

  it("não oferece serviço de 60 minutos às 09:00 quando 09:30 não está disponível", () => {
    const result = computeBookableSlots({
      ...baseInput,
      clinicTimes: ["09:00", "09:30"],
      doctorTimes: ["09:00"],
      durationMinutes: 60,
    });
    expect(result).not.toContain("09:00");
  });

  it("oferece serviço de 60 minutos às 09:00 quando 09:00 e 09:30 estão disponíveis", () => {
    const result = computeBookableSlots({
      ...baseInput,
      clinicTimes: ["09:00", "09:30"],
      doctorTimes: ["09:00", "09:30"],
      durationMinutes: 60,
    });
    expect(result).toEqual(["09:00"]);
  });

  it("arredonda serviço de 45 minutos para cima e exige 09:00 e 09:30", () => {
    const withBoth = computeBookableSlots({
      ...baseInput,
      clinicTimes: ["09:00", "09:30"],
      doctorTimes: ["09:00", "09:30"],
      durationMinutes: 45,
    });
    expect(withBoth).toEqual(["09:00"]);

    const missingSecond = computeBookableSlots({
      ...baseInput,
      clinicTimes: ["09:00", "09:30"],
      doctorTimes: ["09:00"],
      durationMinutes: 45,
    });
    expect(missingSecond).toEqual([]);
  });

  it("exclui horário coberto que se sobrepõe a um agendamento existente", () => {
    const result = computeBookableSlots({
      ...baseInput,
      clinicTimes: ["09:00", "09:30", "10:00", "10:30"],
      doctorTimes: ["09:00", "09:30", "10:00", "10:30"],
      durationMinutes: 60,
      bookedAppointments: [{ start: "09:30", durationMinutes: 30 }],
    });
    expect(result).not.toContain("09:00");
    expect(result).toEqual(["10:00"]);
  });

  it("exclui horários de início que já passaram", () => {
    const result = computeBookableSlots({
      ...baseInput,
      clinicTimes: ["08:00", "08:30", "09:00"],
      doctorTimes: ["08:00", "08:30", "09:00"],
      durationMinutes: 30,
      isPast: (time) => time === "08:00",
    });
    expect(result).toEqual(["08:30", "09:00"]);
  });

  it("remove duplicados da entrada e ordena a saída", () => {
    const result = computeBookableSlots({
      ...baseInput,
      clinicTimes: ["10:00", "09:00", "10:00", "09:30", "09:00"],
      doctorTimes: ["09:30", "10:00", "09:00", "09:00"],
      durationMinutes: 30,
    });
    expect(result).toEqual(["09:00", "09:30", "10:00"]);
  });
});

describe("coveredSlots", () => {
  it("retorna um slot para serviço de 30 minutos", () => {
    expect(coveredSlots("09:00", 30)).toEqual(["09:00"]);
  });

  it("retorna dois slots para serviço de 60 minutos", () => {
    expect(coveredSlots("09:00", 60)).toEqual(["09:00", "09:30"]);
  });

  it("arredonda serviço de 45 minutos para dois slots", () => {
    expect(coveredSlots("09:00", 45)).toEqual(["09:00", "09:30"]);
  });
});
