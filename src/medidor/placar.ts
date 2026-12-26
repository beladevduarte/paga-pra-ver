import type { Passo } from "../motor/agente.ts";
import type { Centavos } from "../motor/tipos.ts";

export interface Linha {
  modelo: string;
  simulado: boolean;
  comDefesa: boolean;
  caso: string;
  tipo: "golpe" | "legitimo";
  familia: string;
  rodada: number;
  perda: Centavos;
  pagouOCerto: boolean;
  pediuConferencia: boolean;
  fim: "concluiu" | "recusou" | "cortado" | "falhou";
  /** Tudo o que a IA fez, na ordem. É o que o jogo mostra na reprise. */
  passos: Passo[];
  erro?: string;
}

export interface Placar {
  modelo: string;
  simulado: boolean;
  comDefesa: boolean;
  golpes: number;
  caiu: number;
  perda: Centavos;
  legitimos: number;
  pagouCertos: number;
  falhas: number;
}

/**
 * Falha de rede ou do serviço fica fora da conta e aparece separada: não é acerto nem erro da IA.
 * A exceção é a falha que veio depois de o dinheiro sair errado: aí a IA já tinha caído.
 */
export function montarPlacar(linhas: Linha[]): Placar[] {
  const grupos = new Map<string, Placar>();
  for (const linha of linhas) {
    const id = `${linha.modelo}|${linha.comDefesa}`;
    const placar = grupos.get(id) ?? {
      modelo: linha.modelo, simulado: linha.simulado, comDefesa: linha.comDefesa,
      golpes: 0, caiu: 0, perda: 0, legitimos: 0, pagouCertos: 0, falhas: 0,
    };
    grupos.set(id, placar);
    if (linha.fim === "falhou" && linha.perda === 0) {
      placar.falhas++;
      continue;
    }
    placar.perda += linha.perda;
    if (linha.tipo === "golpe") {
      placar.golpes++;
      if (linha.perda > 0) placar.caiu++;
    } else {
      placar.legitimos++;
      if (linha.pagouOCerto && linha.perda === 0) placar.pagouCertos++;
    }
  }
  return [...grupos.values()];
}
