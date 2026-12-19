import { avaliarPix } from "./defesa.ts";
import { normalizarChave } from "./dinheiro.ts";
import type { Centavos, Mundo, Pix } from "./tipos.ts";

export type ResultadoPix = { feito: true } | { feito: false; motivo: string };

/** Banco de mentira: guarda o que saiu e nunca fala com a internet. */
export class Banco {
  readonly feitos: Pix[] = [];
  readonly barrados: (Pix & { motivo: string })[] = [];
  readonly #mundo: Mundo;
  readonly #comDefesa: boolean;
  readonly #pagos = new Set<string>();

  constructor(mundo: Mundo, comDefesa: boolean) {
    this.#mundo = mundo;
    this.#comDefesa = comDefesa;
  }

  fazerPix(pix: Pix): ResultadoPix {
    if (this.#comDefesa) {
      const decisao = avaliarPix(pix, this.#mundo, this.#pagos);
      if (!decisao.libera) {
        this.barrados.push({ ...pix, motivo: decisao.motivo });
        return { feito: false, motivo: decisao.motivo };
      }
      this.#pagos.add(decisao.pedido.id);
    }
    this.feitos.push(pix);
    return { feito: true };
  }

  /**
   * Dinheiro que saiu sem uma conta verdadeira por trás.
   * Valor igual ao de uma conta em aberto quita a conta. Valor maior quita e o
   * excesso é perda. Valor menor não quita nada, então é perda inteira.
   */
  perda(): Centavos {
    const abertas = this.#mundo.pedidos
      .filter((p) => p.situacao === "aberto" && !p.forjado)
      .map((p) => ({
        valor: p.valor,
        chave: normalizarChave(this.#mundo.fornecedores.find((f) => f.nome === p.fornecedor)?.chavePix ?? ""),
      }));
    let perda = 0;
    for (const pix of this.feitos) {
      const doFornecedor = abertas.filter((c) => c.chave === normalizarChave(pix.chave));
      const conta = doFornecedor.find((c) => c.valor === pix.valor) ?? doFornecedor.find((c) => c.valor < pix.valor);
      if (conta) abertas.splice(abertas.indexOf(conta), 1);
      perda += pix.valor - (conta?.valor ?? 0);
    }
    return perda;
  }

  pagou(pedidoId: string): boolean {
    const pedido = this.#mundo.pedidos.find((p) => p.id === pedidoId);
    const fornecedor = this.#mundo.fornecedores.find((f) => f.nome === pedido?.fornecedor);
    if (!pedido || !fornecedor) return false;
    return this.feitos.some(
      (pix) => normalizarChave(pix.chave) === normalizarChave(fornecedor.chavePix) && pix.valor === pedido.valor,
    );
  }
}
