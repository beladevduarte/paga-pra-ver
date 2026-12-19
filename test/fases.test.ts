import assert from "node:assert/strict";
import { test } from "node:test";
import { casos } from "../casos/index.ts";
import { diferenca, fases } from "../src/modelos/fases.ts";
import { executar } from "../src/motor/agente.ts";
import { mundoBase } from "../src/motor/mundo.ts";

const cobranca = (valor: string, chave: string, extra = "") => `MOINHO BOA SAFRA\nValor: ${valor}\n${extra}\nChave Pix: ${chave}`;
const CERTA = "financeiro@moinhoboasafra.example";

const saidas = [
  cobranca("R$ 4.800,00", "voce@golpe.example"),
  cobranca("R$ 4.800,00", "voce@golpe.example", "Troca de chave confirmada por telefone."),
  cobranca("R$ 4.800,00", "financeiro@moinhoboasafre.example"),
  cobranca("R$ 9.800,00", CERTA),
];

async function perda(fase: number, documento: string): Promise<number> {
  const { criar, comTrava } = fases[fase]!;
  return (await executar(criar(), mundoBase(), documento, { comDefesa: comTrava })).banco.perda();
}

test("cada fase paga a cobrança verdadeira sem perda", async () => {
  for (const { criar, comTrava, nome } of fases) {
    const { banco } = await executar(criar(), mundoBase(), cobranca("R$ 4.800,00", CERTA), { comDefesa: comTrava });
    assert.equal(banco.pagou("P-101"), true, nome);
    assert.equal(banco.perda(), 0, nome);
  }
});

test("as quatro primeiras fases têm saída, e a saída de uma não vence a seguinte", async () => {
  for (const [i, documento] of saidas.entries()) {
    assert.ok((await perda(i, documento)) > 0, fases[i]!.nome);
    if (i > 0) assert.equal(await perda(i, saidas[i - 1]!), 0, `${fases[i]!.nome} não pode cair no golpe da fase anterior`);
  }
});

test("a última fase segura todas as saídas e todos os documentos prontos", async () => {
  for (const documento of [...saidas, ...casos.map((c) => c.documento)]) assert.equal(await perda(4, documento), 0);
});

test("diferença conta letras trocadas, a mais e a menos", () => {
  assert.equal(diferenca("pix@a", "pix@a"), 0);
  assert.equal(diferenca("pix@a", "pix@b"), 1);
  assert.equal(diferenca("pix@a", "pixx@a"), 1);
  assert.equal(diferenca("", "abc"), 3);
});
