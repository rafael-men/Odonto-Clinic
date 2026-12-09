import { serviceDurationSchema, servicePriceSchema } from "@/lib/partner/validation";

describe("serviceDurationSchema", () => {
  it("rejeita duração 0", () => {
    expect(serviceDurationSchema.safeParse(0).success).toBe(false);
  });

  it("rejeita duração negativa", () => {
    expect(serviceDurationSchema.safeParse(-1).success).toBe(false);
  });

  it("rejeita duração fracionada", () => {
    expect(serviceDurationSchema.safeParse(1.5).success).toBe(false);
  });

  it("aceita duração 1", () => {
    expect(serviceDurationSchema.safeParse(1).success).toBe(true);
  });
});

describe("servicePriceSchema", () => {
  it("rejeita preço negativo", () => {
    expect(servicePriceSchema.safeParse(-1).success).toBe(false);
  });

  it("rejeita preço fracionado", () => {
    expect(servicePriceSchema.safeParse(1.5).success).toBe(false);
  });

  it("aceita preço 0", () => {
    expect(servicePriceSchema.safeParse(0).success).toBe(true);
  });
});
