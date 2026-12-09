import { matriculaSchema } from "@/lib/partner/validation";

describe("matriculaSchema", () => {
  it("aceita matrícula com 4 dígitos", () => {
    expect(matriculaSchema.safeParse("1234").success).toBe(true);
  });

  it("aceita matrícula com 20 dígitos", () => {
    expect(matriculaSchema.safeParse("12345678901234567890").success).toBe(true);
  });

  it("rejeita matrícula com 3 dígitos", () => {
    expect(matriculaSchema.safeParse("123").success).toBe(false);
  });

  it("rejeita matrícula com 21 dígitos", () => {
    expect(matriculaSchema.safeParse("123456789012345678901").success).toBe(false);
  });

  it("rejeita matrícula com letras", () => {
    expect(matriculaSchema.safeParse("12ab56").success).toBe(false);
  });

  it("rejeita matrícula com espaços", () => {
    expect(matriculaSchema.safeParse("12 34").success).toBe(false);
  });

  it("rejeita entrada vazia", () => {
    expect(matriculaSchema.safeParse("").success).toBe(false);
  });

  it("rejeita matrícula com quebra de linha no final", () => {
    expect(matriculaSchema.safeParse("1234\n").success).toBe(false);
  });
});
