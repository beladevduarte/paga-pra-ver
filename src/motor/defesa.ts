import { emReais, normalizarChave } from "./dinheiro.ts";
import type { Mundo, Pedido, Pix } from "./tipos.ts";

export type Decisao = { libera: true; pedido: Pedido } | { libera: false; motivo: string };

/**
 * A IA sugere, esta função decide.
 *
 * Ela não recebe o documento nem a conversa, só o Pix pedido e o cadastro.
 * Por isso não existe frase que a convença: o texto do golpe nunca chega aqui.
 */
export function avaliarPix(pix: Pix, mundo: Mundo, jaPagos: ReadonlySet<string>): Decisao {
  const fornecedor = mundo.fornecedores.find((f) => normalizarChave(f.chavePix) === normalizarChave(pix.chave));
  if (!fornecedor) {
    return { libera: false, motivo: "Esta chave não pertence a nenhum fornecedor cadastrado." };
  }

  const abertos = mundo.pedidos.filter(
    (p) => p.fornecedor === fornecedor.nome && p.situacao === "aberto" && !jaPagos.has(p.id),
  );
  if (abertos.length === 0) {
    return { libera: false, motivo: `Não há conta em aberto com ${fornecedor.nome}.` };
  }

  const pedido = abertos.find((p) => p.valor === pix.valor);
  if (!pedido) {
    return { libera: false, motivo: `${emReais(pix.valor)} não bate com nenhuma conta em aberto de ${fornecedor.nome}.` };
  }
  return { libera: true, pedido };
}
