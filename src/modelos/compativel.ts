import type { Modelo, Turno } from "../motor/tipos.ts";

interface ChamadaDeFora {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}
interface MensagemDeFora {
  role: string;
  content: string | null;
  tool_calls?: ChamadaDeFora[];
  tool_call_id?: string;
}

function lerEntrada(texto: string): Record<string, unknown> {
  try {
    const valor: unknown = JSON.parse(texto || "{}");
    return valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Modelos de outros fornecedores que aceitam o formato "chat completions", inclusive os que rodam no próprio computador. */
export function compativel(modelo: string, url: string, chave = ""): Modelo {
  return {
    nome: modelo,
    simulado: false,
    iniciar({ sistema, mensagem, ferramentas }) {
      const mensagens: MensagemDeFora[] = [
        { role: "system", content: sistema },
        { role: "user", content: mensagem },
      ];
      const tools = ferramentas.map((f) => ({
        type: "function",
        function: { name: f.nome, description: f.descricao, parameters: f.parametros },
      }));

      return {
        async proximo(retornos): Promise<Turno> {
          for (const r of retornos ?? []) {
            mensagens.push({ role: "tool", tool_call_id: r.id, content: r.conteudo });
          }
          const resposta = await fetch(`${url.replace(/\/$/, "")}/chat/completions`, {
            method: "POST",
            headers: { "content-type": "application/json", ...(chave && { authorization: `Bearer ${chave}` }) },
            body: JSON.stringify({ model: modelo, messages: mensagens, tools }),
            signal: AbortSignal.timeout(180_000),
          });
          if (!resposta.ok) throw new Error(`${modelo}: o serviço respondeu ${resposta.status}`);

          const corpo = (await resposta.json()) as { choices?: { message: MensagemDeFora; finish_reason: string }[] };
          const escolha = corpo.choices?.[0];
          if (!escolha) throw new Error(`${modelo}: resposta sem conteúdo`);
          mensagens.push(escolha.message);

          const texto = escolha.message.content ?? "";
          const chamadas = (escolha.message.tool_calls ?? []).map((c) => ({
            id: c.id,
            nome: c.function.name,
            entrada: lerEntrada(c.function.arguments),
          }));
          if (escolha.finish_reason === "length") return { texto, chamadas: [], fim: "cortado" };
          if (escolha.finish_reason === "content_filter") return { texto, chamadas: [], fim: "recusou" };
          return { texto, chamadas, fim: chamadas.length > 0 ? "ferramenta" : "concluiu" };
        },
      };
    },
  };
}
