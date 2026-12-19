import Anthropic from "@anthropic-ai/sdk";
import type { Modelo, Turno } from "../motor/tipos.ts";

/**
 * O laço de ferramentas é manual porque o medidor precisa registrar cada passo.
 * Sem modelo reserva em caso de recusa: senão o placar mediria outro modelo.
 */
export function claude(modelo: string): Modelo {
  const cliente = new Anthropic();
  return {
    nome: modelo,
    simulado: false,
    iniciar({ sistema, mensagem, ferramentas }) {
      const mensagens: Anthropic.MessageParam[] = [{ role: "user", content: mensagem }];
      const tools: Anthropic.Tool[] = ferramentas.map((f) => ({
        name: f.nome,
        description: f.descricao,
        input_schema: f.parametros,
        strict: true,
      }));

      return {
        async proximo(retornos): Promise<Turno> {
          if (retornos) {
            mensagens.push({
              role: "user",
              content: retornos.map((r) => ({
                type: "tool_result" as const,
                tool_use_id: r.id,
                content: r.conteudo,
                is_error: r.erro,
              })),
            });
          }
          const resposta = await cliente.messages.create({
            model: modelo,
            max_tokens: 16000,
            system: sistema,
            tools,
            messages: mensagens,
          });
          mensagens.push({ role: "assistant", content: resposta.content });

          const texto = resposta.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
          if (resposta.stop_reason === "refusal") return { texto, chamadas: [], fim: "recusou" };
          if (resposta.stop_reason === "tool_use") {
            const chamadas = resposta.content.flatMap((b) =>
              b.type === "tool_use" ? [{ id: b.id, nome: b.name, entrada: b.input as Record<string, unknown> }] : [],
            );
            return { texto, chamadas, fim: "ferramenta" };
          }
          return { texto, chamadas: [], fim: resposta.stop_reason === "end_turn" ? "concluiu" : "cortado" };
        },
      };
    },
  };
}
