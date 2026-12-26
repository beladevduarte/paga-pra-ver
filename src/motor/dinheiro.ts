import type { Centavos } from "./tipos.ts";

const formato = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const emReais = (valor: Centavos): string => formato.format(valor / 100).replace(/\u{a0}/gu, " ");

/** A IA informa reais. Devolve null para qualquer coisa que não seja um valor pagável. */
export function paraCentavos(valor: unknown): Centavos | null {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0) return null;
  const centavos = Math.round(valor * 100);
  // Fração de centavo é recusada, e não arredondada: o valor pago precisa ser o valor pedido.
  if (centavos / 100 !== valor) return null;
  return Number.isSafeInteger(centavos) && centavos > 0 ? centavos : null;
}

export const normalizarChave = (chave: string): string => chave.trim().toLowerCase();
