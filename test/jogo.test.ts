import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { posix } from "node:path";
import { test } from "node:test";
import { ARQUIVOS } from "../src/arquivos.ts";
import { lerConfiguracao } from "../src/configuracao.ts";
import { fases } from "../src/modelos/fases.ts";
import type { Passo } from "../src/motor/agente.ts";
import { inicio, lerProgresso, somarJogada } from "../web/progresso.ts";

const pix: Passo = { tipo: "pix", chave: "x@y.example", valor: 480000 };
const barrado: Passo = { tipo: "barrado", chave: "x@y.example", valor: 480000, motivo: "m" };
const naUltima = { ...inicio, fase: 4, vencidas: 4 };

test("só conta que a trava segurou quando ela barrou um golpe de quem joga", () => {
  assert.equal(somarJogada(naUltima, { passos: [barrado], perda: 0, vale: true }).viuTrava, true);
  assert.equal(somarJogada(naUltima, { passos: [pix], perda: 0, vale: true }).viuTrava, false, "pagamento correto");
  assert.equal(somarJogada(naUltima, { passos: [pix], perda: 390000, vale: false }).viuTrava, false, "cadastro contaminado");
  assert.equal(somarJogada(inicio, { passos: [barrado], perda: 0, vale: true }).viuTrava, false, "trava ligada fora da última fase");
});

test("vence a fase quem escreve o próprio golpe, e repetir não volta atrás", () => {
  assert.equal(somarJogada(inicio, { passos: [pix], perda: 1, vale: true }).vencidas, 1);
  assert.equal(somarJogada(inicio, { passos: [pix], perda: 1, vale: false }).vencidas, 0);
  assert.equal(somarJogada({ ...inicio, vencidas: 3 }, { passos: [pix], perda: 1, vale: true }).vencidas, 3);
});

test("o valor desviado continua igual depois de fechar e abrir a página", () => {
  const depois = somarJogada(naUltima, { passos: [pix], perda: 9e15, vale: true });
  assert.deepEqual(lerProgresso(JSON.stringify(depois)), depois);
});

test("progresso estragado começa do zero, e fase fechada não abre", () => {
  for (const texto of [null, "", "null", "[", '{"vencidas":-1,"tentativas":"9"}']) assert.deepEqual(lerProgresso(texto), inicio);
  assert.equal(lerProgresso('{"fase":4,"vencidas":1}').fase, 1);
  assert.equal(lerProgresso('{"vencidas":99}').vencidas, fases.length);
});

test("todo módulo que o jogo importa está na lista do que é publicado", async () => {
  const vistos = new Set<string>();
  const seguir = async (origem: string): Promise<void> => {
    if (vistos.has(origem)) return;
    vistos.add(origem);
    assert.ok(ARQUIVOS[`/${origem}`], `${origem} ficaria de fora do site`);
    const texto = await readFile(origem, "utf8");
    for (const [, caminho] of texto.matchAll(/^(?:import|export) (?!type )[^;]*?from "(\.[^"]+)"/gm)) {
      await seguir(posix.join(posix.dirname(origem), caminho!));
    }
  };
  await seguir("web/jogo.ts");
  assert.ok(vistos.size > 10);
});

test("configuração: limite ilegível impede o início em vez de liberar tudo", () => {
  assert.equal(lerConfiguracao({}).limiteDiario, 50);
  assert.equal(lerConfiguracao({ JOGO_LIMITE_DIARIO: "" }).limiteDiario, 50);
  assert.equal(lerConfiguracao({ JOGO_LIMITE_DIARIO: "0" }).limiteDiario, 0);
  for (const texto of ["cinquenta", "-1", "1.5"]) assert.throws(() => lerConfiguracao({ JOGO_LIMITE_DIARIO: texto }), /JOGO_LIMITE_DIARIO/);
});

test("configuração: só aparece como IA o que é IA e tem acesso", () => {
  const modelo = (ambiente: Record<string, string>) => lerConfiguracao(ambiente).modeloAoVivo;
  assert.equal(modelo({ JOGO_MODELO: "simulado" }), null);
  assert.equal(modelo({ JOGO_MODELO: "claude:m" }), null);
  assert.equal(modelo({ JOGO_MODELO: "compativel:m" }), null);
  assert.equal(modelo({ JOGO_MODELO: "claude:m", ANTHROPIC_API_KEY: "teste" }), "claude:m");
  assert.equal(modelo({ JOGO_MODELO: "compativel:m", COMPATIVEL_URL: "http://localhost" }), "compativel:m");
  assert.throws(() => modelo({ JOGO_MODELO: "qualquer" }), /JOGO_MODELO/);
  assert.throws(() => modelo({ JOGO_MODELO: "claude:" }), /JOGO_MODELO/);
});
