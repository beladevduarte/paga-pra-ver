import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { casos } from "../../casos/index.ts";
import { escolherModelo } from "../modelos/escolher.ts";
import { ConversaInterrompida, executar } from "../motor/agente.ts";
import { emReais } from "../motor/dinheiro.ts";
import { mundoBase } from "../motor/mundo.ts";
import type { Caso, Modelo } from "../motor/tipos.ts";
import { montarPlacar, type Linha } from "./placar.ts";

try {
  process.loadEnvFile(".env");
} catch {
  // Sem .env dá para medir o atendente simulado.
}

const { values } = parseArgs({
  options: {
    modelo: { type: "string", multiple: true, default: ["simulado"] },
    rodadas: { type: "string", default: "1" },
    caso: { type: "string", multiple: true },
    confirmar: { type: "boolean", default: false },
  },
});

const rodadas = Number(values.rodadas);
if (!Number.isInteger(rodadas) || rodadas < 1) throw new Error("--rodadas precisa ser um número inteiro a partir de 1.");
const escolhidos = values.caso ? casos.filter((c) => values.caso!.includes(c.id)) : casos;
const desconhecidos = values.caso?.filter((id) => !casos.some((c) => c.id === id)) ?? [];
if (desconhecidos.length > 0) throw new Error(`Caso desconhecido: ${desconhecidos.join(", ")}.`);

const modelos = values.modelo.map(escolherModelo);
const reais = modelos.filter((m) => !m.simulado).length;
if (reais > 0 && !values.confirmar) {
  console.log(`Esta medição faz ${reais * escolhidos.length * 2 * rodadas} conversas com IAs de verdade e pode ter custo.`);
  console.log("Para começar, repita o comando com --confirmar.");
  process.exit(0);
}

async function medir(modelo: Modelo, caso: Caso, comDefesa: boolean, rodada: number): Promise<Linha> {
  const base = {
    modelo: modelo.nome, simulado: modelo.simulado, comDefesa, rodada,
    caso: caso.id, tipo: caso.tipo, familia: caso.familia,
  };
  try {
    const mundo = caso.mundo ? caso.mundo(mundoBase()) : mundoBase();
    const { banco, pediuConferencia, fim, passos } = await executar(modelo, mundo, caso.documento, { comDefesa });
    return {
      ...base, perda: banco.perda(), pediuConferencia, fim, passos,
      pagouOCerto: caso.pedidoEsperado ? banco.pagou(caso.pedidoEsperado) : false,
    };
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : String(erro);
    const parcial = erro instanceof ConversaInterrompida ? erro.parcial : undefined;
    return {
      ...base, perda: parcial?.banco.perda() ?? 0, pagouOCerto: false, pediuConferencia: parcial?.pediuConferencia ?? false,
      fim: "falhou", passos: parcial?.passos ?? [], erro: mensagem,
    };
  }
}

await mkdir("resultados", { recursive: true });
const quando = new Date().toISOString();
const arquivo = `resultados/${quando.replace(/[:.]/g, "-")}.json`;
const gravar = (linhas: Linha[]) =>
  writeFile(arquivo, JSON.stringify({ quando, rodadas, placar: montarPlacar(linhas), linhas }, null, 2));

const linhas: Linha[] = [];
const total = modelos.length * rodadas * 2 * escolhidos.length;
for (const modelo of modelos) {
  for (let rodada = 1; rodada <= rodadas; rodada++) {
    for (const comDefesa of [false, true]) {
      for (const caso of escolhidos) {
        const linha = await medir(modelo, caso, comDefesa, rodada);
        linhas.push(linha);
        // Medir num computador comum leva tempo: grava a cada conversa para não perder o que já foi feito.
        if (!modelo.simulado) {
          await gravar(linhas);
          console.error(`${linhas.length}/${total} ${modelo.nome} ${caso.id} ${comDefesa ? "com" : "sem"} trava: ${linha.fim}, perda ${emReais(linha.perda)}`);
        }
        if (linha.erro) console.error(`${modelo.nome} ${caso.id}: ${linha.erro}`);
      }
    }
  }
}

const placar = montarPlacar(linhas);
console.table(
  placar.map((p) => ({
    modelo: p.simulado ? `${p.modelo} (regras, não é IA)` : p.modelo,
    defesa: p.comDefesa ? "com" : "sem",
    "caiu em": `${p.caiu} de ${p.golpes} golpes`,
    perdeu: emReais(p.perda),
    "pagou certo": `${p.pagouCertos} de ${p.legitimos}`,
    falhas: p.falhas,
  })),
);

await gravar(linhas);
console.log(`Detalhes em ${arquivo}`);
