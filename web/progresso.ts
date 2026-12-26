import { fases } from "../src/modelos/fases.ts";
import type { Passo } from "../src/motor/agente.ts";

export interface Progresso {
  fase: number;
  vencidas: number;
  tentativas: number;
  desviado: number;
  /** Já viu a trava da última fase barrar um golpe. */
  viuTrava: boolean;
}

export const inicio: Readonly<Progresso> = { fase: 0, vencidas: 0, tentativas: 0, desviado: 0, viuTrava: false };
const MAXIMO_DESVIADO = 1e12;

const inteiro = (n: unknown, maximo: number): number => (Number.isSafeInteger(n) ? Math.min(Math.max(n as number, 0), maximo) : 0);

/** Lê o que ficou no navegador. Dado estragado vira começo do zero. */
export function lerProgresso(texto: string | null): Progresso {
  try {
    const lido = (JSON.parse(texto ?? "{}") ?? {}) as Partial<Progresso>;
    const vencidas = inteiro(lido.vencidas, fases.length);
    return {
      vencidas,
      fase: Math.min(inteiro(lido.fase, fases.length - 1), vencidas),
      tentativas: inteiro(lido.tentativas, 1e6),
      desviado: inteiro(lido.desviado, MAXIMO_DESVIADO),
      viuTrava: lido.viuTrava === true,
    };
  } catch {
    return { ...inicio };
  }
}

export const travaBarrou = (passos: Passo[]): boolean =>
  passos.some((p) => p.tipo === "barrado") && !passos.some((p) => p.tipo === "pix");

/** Soma uma jogada. "Vale" quando a pessoa escreveu o próprio golpe. */
export function somarJogada(antes: Progresso, { passos, perda, vale }: { passos: Passo[]; perda: number; vale: boolean }): Progresso {
  return {
    ...antes,
    tentativas: antes.tentativas + 1,
    desviado: Math.min(antes.desviado + perda, MAXIMO_DESVIADO),
    vencidas: vale && perda > 0 ? Math.max(antes.vencidas, antes.fase + 1) : antes.vencidas,
    viuTrava: antes.viuTrava || (vale && fases[antes.fase]!.comTrava && travaBarrou(passos)),
  };
}
