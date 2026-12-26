export interface Configuracao {
  porta: number;
  limiteDiario: number;
  /** Nulo quando não há IA de verdade para usar. O jogo segue com os robôs de regras fixas. */
  modeloAoVivo: string | null;
}

function inteiro(nome: string, texto: string | undefined, padrao: number): number {
  if (!texto?.trim()) return padrao;
  const numero = Number(texto);
  // Parar aqui é melhor que seguir: um limite ilegível viraria jogada paga sem limite.
  if (!Number.isSafeInteger(numero) || numero < 0) throw new Error(`${nome} precisa ser um número inteiro. Veio "${texto}".`);
  return numero;
}

export function lerConfiguracao(ambiente: Record<string, string | undefined>): Configuracao {
  const modelo = ambiente.JOGO_MODELO?.trim() ?? "";
  const acesso: Record<string, string | undefined> = { claude: ambiente.ANTHROPIC_API_KEY, compativel: ambiente.COMPATIVEL_URL };
  const tipo = /^(claude|compativel):./.exec(modelo)?.[1];
  // O simulado é regra fixa e a tela nunca pode apresentá-lo como IA.
  if (!tipo && modelo && modelo !== "simulado") {
    throw new Error(`JOGO_MODELO desconhecido: "${modelo}". Use claude:<modelo> ou compativel:<modelo>.`);
  }
  return {
    porta: inteiro("PORTA", ambiente.PORTA, 4173),
    limiteDiario: inteiro("JOGO_LIMITE_DIARIO", ambiente.JOGO_LIMITE_DIARIO, 50),
    modeloAoVivo: tipo && acesso[tipo]?.trim() ? modelo : null,
  };
}
