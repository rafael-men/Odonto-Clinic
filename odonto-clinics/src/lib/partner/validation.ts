import { z } from "zod";

export const matriculaSchema = z
  .string()
  .regex(/^\d{4,20}$/, "Matrícula deve conter de 4 a 20 dígitos");

export const partnerPasswordSchema = z
  .string()
  .min(12, "Senha inválida")
  .max(128, "Senha inválida");

export const doctorNameSchema = z
  .string()
  .trim()
  .min(3, "Nome inválido");

export const serviceNameSchema = z
  .string()
  .trim()
  .min(1, "O nome do serviço é obrigatório")
  .max(100, "O nome do serviço deve ter no máximo 100 caracteres");

export const servicePriceSchema = z
  .number()
  .int("Preço inválido")
  .min(0, "Preço inválido");

export const serviceDurationSchema = z
  .number()
  .int("Duração inválida")
  .min(1, "Duração inválida");
