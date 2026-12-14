process.env.TZ = "America/Sao_Paulo";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ScheduleContent } from "../../src/app/clinica/[id]/_components/schedule-cont";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/components/toast-provider", () => ({
  useToast: () => ({ addToast: jest.fn() }),
}));

jest.mock("../../src/app/clinica/[id]/_actions/create-appointment", () => ({
  createAppointment: jest.fn(),
}));

jest.mock("../../src/app/clinica/[id]/_components/datePicker", () => ({
  DateTimePicker: () => null,
}));

jest.mock("@/components/ui/select", () => {
  const React = require("react");
  return {
    Select: ({ onValueChange, children }: any) =>
      React.createElement(
        "select",
        {
          "data-testid": "service-select",
          onChange: (e: any) => onValueChange(e.target.value),
        },
        React.createElement("option", { value: "" }, ""),
        children,
      ),
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: any) => children,
    SelectGroup: ({ children }: any) => children,
    SelectLabel: () => null,
    SelectItem: ({ value, children }: any) =>
      React.createElement("option", { value }, children),
  };
});

const clinica = {
  id: "c1",
  name: "Clínica Teste",
  image: null,
  address: "Rua A, 100",
  status: true,
  times: ["09:00", "10:00"],
  services: [
    {
      id: "s1",
      name: "Limpeza",
      duration: 30,
      price: 5000,
      status: true,
      doctorAccount: { id: "d1", name: "Dra. Ana" },
    },
  ],
} as any;

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function chooseService() {
  fireEvent.change(screen.getByTestId("service-select"), {
    target: { value: "s1" },
  });
}

beforeEach(() => {
  jest.useFakeTimers({
    doNotFake: [
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      "setImmediate",
      "clearImmediate",
      "queueMicrotask",
      "nextTick",
    ],
  });
  global.fetch = jest.fn();
});

afterEach(() => {
  jest.useRealTimers();
});

describe("ScheduleContent: horários do médico", () => {
  it("pede os horários do médico para o serviço e o dia escolhidos", async () => {
    jest.setSystemTime(new Date(2026, 10, 23, 23, 30));
    (global.fetch as jest.Mock).mockResolvedValue(jsonResponse(200, { slots: [], reason: "NO_AVAILABILITY" }));

    render(<ScheduleContent clinica={clinica} patient={null} />);
    chooseService();

    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
    expect(url.startsWith("/api/schedule/doctor-slots?")).toBe(true);
    expect(url).toContain("serviceId=s1");
    expect(url).toContain("date=2026-11-23");
  });

  it("mostra só os horários que o servidor devolve", async () => {
    jest.setSystemTime(new Date(2026, 10, 23, 8, 0));
    (global.fetch as jest.Mock).mockResolvedValue(jsonResponse(200, { slots: ["10:00"], reason: null }));

    render(<ScheduleContent clinica={clinica} patient={null} />);
    chooseService();

    expect(await screen.findByRole("button", { name: "10:00" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "09:00" })).toBeNull();
  });

  it("mostra mensagem quando não há horários devolvidos", async () => {
    jest.setSystemTime(new Date(2026, 10, 23, 8, 0));
    (global.fetch as jest.Mock).mockResolvedValue(jsonResponse(200, { slots: [], reason: "NO_AVAILABILITY" }));

    render(<ScheduleContent clinica={clinica} patient={null} />);
    chooseService();

    expect(await screen.findByText("Sem horários disponíveis nesta data")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "09:00" })).toBeNull();
  });

  it("não libera horários quando o servidor responde com erro", async () => {
    jest.setSystemTime(new Date(2026, 10, 23, 8, 0));
    (global.fetch as jest.Mock).mockResolvedValue(jsonResponse(500, { error: "Erro interno" }));

    render(<ScheduleContent clinica={clinica} patient={null} />);
    chooseService();

    expect(await screen.findByText("Sem horários disponíveis nesta data")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "10:00" })).toBeNull();
  });

  it("não libera horários quando a requisição falha por rede", async () => {
    jest.setSystemTime(new Date(2026, 10, 23, 8, 0));
    (global.fetch as jest.Mock).mockRejectedValue(new Error("network down"));

    render(<ScheduleContent clinica={clinica} patient={null} />);
    chooseService();

    expect(await screen.findByText("Sem horários disponíveis nesta data")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "10:00" })).toBeNull();
  });
});