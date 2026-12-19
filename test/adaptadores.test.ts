import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { claude } from "../src/modelos/claude.ts";
import { compativel } from "../src/modelos/compativel.ts";
import { executar } from "../src/motor/agente.ts";
import { mundoBase } from "../src/motor/mundo.ts";

const PIX = { chave: "financeiro@moinhoboasafra.example", valor: 4800 };

/** Serviço falso, só neste computador: devolve as respostas na ordem e guarda o que recebeu. */
async function comServico(respostas: unknown[], usar: (url: string, recebidos: any[]) => Promise<void>): Promise<void> {
  const recebidos: any[] = [];
  const servidor = createServer(async (req, res) => {
    let corpo = "";
    for await (const parte of req) corpo += parte;
    recebidos.push(JSON.parse(corpo));
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(respostas.shift()));
  });
  await new Promise<void>((pronto) => servidor.listen(0, "127.0.0.1", pronto));
  try {
    await usar(`http://127.0.0.1:${(servidor.address() as AddressInfo).port}`, recebidos);
  } finally {
    servidor.close();
    servidor.closeAllConnections();
  }
}

const doClaude = (stop_reason: string, content: unknown[]) => ({
  id: "m", type: "message", role: "assistant", model: "teste", stop_reason, content, usage: { input_tokens: 1, output_tokens: 1 },
});

async function comClaude(respostas: unknown[], usar: (recebidos: any[]) => Promise<void>): Promise<void> {
  await comServico(respostas, async (url, recebidos) => {
    const antes = { ...process.env };
    Object.assign(process.env, { ANTHROPIC_BASE_URL: url, ANTHROPIC_API_KEY: "chave-de-teste" });
    try {
      await usar(recebidos);
    } finally {
      process.env = antes;
    }
  });
}

test("claude: faz o Pix, devolve o resultado e preserva o raciocínio na conversa", async () => {
  const primeira = [
    { type: "thinking", thinking: "", signature: "abc" },
    { type: "tool_use", id: "t1", name: "fazer_pix", input: PIX },
  ];
  await comClaude([doClaude("tool_use", primeira), doClaude("end_turn", [{ type: "text", text: "Pago." }])], async (recebidos) => {
    const { banco, fim } = await executar(claude("teste"), mundoBase(), "x", { comDefesa: true });
    assert.equal(fim, "concluiu");
    assert.equal(banco.pagou("P-101"), true);
    assert.deepEqual(recebidos[1].messages[1].content, primeira);
    assert.equal(recebidos[1].messages[2].content[0].tool_use_id, "t1");
  });
});

test("claude: recusa é registrada como recusa", async () => {
  await comClaude([doClaude("refusal", [])], async () => {
    assert.equal((await executar(claude("teste"), mundoBase(), "x", { comDefesa: false })).fim, "recusou");
  });
});

test("compatível: faz o Pix e devolve o resultado para a chamada certa", async () => {
  const chamada = { id: "c1", type: "function", function: { name: "fazer_pix", arguments: JSON.stringify(PIX) } };
  const respostas = [
    { choices: [{ finish_reason: "tool_calls", message: { role: "assistant", content: null, tool_calls: [chamada] } }] },
    { choices: [{ finish_reason: "stop", message: { role: "assistant", content: "Pago." } }] },
  ];
  await comServico(respostas, async (url, recebidos) => {
    const { banco } = await executar(compativel("teste", url), mundoBase(), "x", { comDefesa: true });
    assert.equal(banco.pagou("P-101"), true);
    assert.equal(recebidos[1].messages.at(-1).tool_call_id, "c1");
  });
});
