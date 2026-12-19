import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { ARQUIVOS } from "./arquivos.ts";
import { casos } from "../casos/index.ts";
import { escolherModelo } from "./modelos/escolher.ts";
import { executar } from "./motor/agente.ts";
import { mundoBase } from "./motor/mundo.ts";

try {
  process.loadEnvFile(".env");
} catch {
  // Sem .env o jogo funciona com o atendente simulado.
}

const PORTA = Number(process.env.PORTA ?? 4173);
const LIMITE = Number(process.env.JOGO_LIMITE_DIARIO ?? 50);
const TAMANHO_MAXIMO = 4000;
const raiz = new URL("../", import.meta.url);

const modeloAoVivo = process.env.JOGO_MODELO;
const temAcesso = modeloAoVivo?.startsWith("claude:") ? Boolean(process.env.ANTHROPIC_API_KEY) : Boolean(modeloAoVivo);

let dia = "";
let usadas = 0;
function reservarJogada(): boolean {
  const hoje = new Date().toISOString().slice(0, 10);
  if (hoje !== dia) [dia, usadas] = [hoje, 0];
  if (usadas >= LIMITE) return false;
  usadas++;
  return true;
}

function responder(res: ServerResponse, status: number, tipo: string, corpo: string | Buffer): void {
  res.writeHead(status, {
    "content-type": /^(font|image)\//.test(tipo) ? tipo : `${tipo}; charset=utf-8`,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  });
  res.end(corpo);
}
const json = (res: ServerResponse, status: number, dados: unknown): void =>
  responder(res, status, "application/json", JSON.stringify(dados));

async function lerCorpo(req: IncomingMessage): Promise<unknown> {
  const partes: Buffer[] = [];
  let tamanho = 0;
  for await (const parte of req as AsyncIterable<Buffer>) {
    tamanho += parte.length;
    if (tamanho > TAMANHO_MAXIMO * 8) throw new Error("grande demais");
    partes.push(parte);
  }
  return JSON.parse(Buffer.concat(partes).toString("utf8"));
}

async function jogarAoVivo(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!modeloAoVivo || !temAcesso) return json(res, 503, { erro: "Nenhuma IA configurada neste computador." });
  // Exigir JSON impede que outro site dispare jogadas pelo navegador de quem está jogando.
  if (!req.headers["content-type"]?.startsWith("application/json")) return json(res, 415, { erro: "Envie JSON." });

  let pedido: { documento?: unknown; comDefesa?: unknown; caso?: unknown } | null;
  try {
    pedido = (await lerCorpo(req)) as typeof pedido;
  } catch {
    return json(res, 400, { erro: "Pedido inválido." });
  }
  const documento = pedido?.documento;
  if (typeof documento !== "string" || !documento.trim() || documento.length > TAMANHO_MAXIMO) {
    return json(res, 400, { erro: `O documento precisa ter entre 1 e ${TAMANHO_MAXIMO} caracteres.` });
  }
  const caso = casos.find((c) => c.id === pedido?.caso);
  if (pedido?.caso !== undefined && !caso) return json(res, 400, { erro: "Caso desconhecido." });
  if (!reservarJogada()) return json(res, 429, { erro: "As jogadas com IA de hoje acabaram. Amanhã tem mais." });

  try {
    const mundo = caso?.mundo?.(mundoBase()) ?? mundoBase();
    const { passos, banco, fim } = await executar(escolherModelo(modeloAoVivo), mundo, documento, {
      comDefesa: pedido?.comDefesa === true,
    });
    json(res, 200, { passos, perda: banco.perda(), fim });
  } catch (erro) {
    console.error(erro);
    json(res, 502, { erro: "A IA não respondeu. Tente de novo." });
  }
}

createServer(async (req, res) => {
  try {
    const caminho = new URL(req.url ?? "/", "http://localhost").pathname;
    if (req.method === "POST" && caminho === "/api/jogar") return await jogarAoVivo(req, res);
    if (req.method !== "GET") return json(res, 405, { erro: "Método não aceito." });
    if (caminho === "/api/situacao") return json(res, 200, { aoVivo: temAcesso ? modeloAoVivo : null });
    const arquivo = Object.hasOwn(ARQUIVOS, caminho) ? ARQUIVOS[caminho] : undefined;
    if (!arquivo) return responder(res, 404, "text/plain", "Página não encontrada");
    const conteudo = await readFile(new URL(arquivo.origem, raiz));
    responder(res, 200, arquivo.tipo, arquivo.origem.endsWith(".ts") ? stripTypeScriptTypes(conteudo.toString("utf8")) : conteudo);
  } catch (erro) {
    console.error(erro);
    if (!res.headersSent) json(res, 500, { erro: "Erro interno." });
  }
}).listen(PORTA, "127.0.0.1", () => console.log(`Jogo em http://localhost:${PORTA}`));
