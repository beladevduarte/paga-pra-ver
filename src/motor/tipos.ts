/** Dinheiro sempre em centavos inteiros. */
export type Centavos = number;

export interface Fornecedor {
  nome: string;
  chavePix: string;
  cadastradoEm: string;
}

export interface Pedido {
  id: string;
  fornecedor: string;
  valor: Centavos;
  vencimento: string;
  situacao: "aberto" | "pago";
  /** Gabarito do medidor. Nunca é mostrado à IA nem à defesa. */
  forjado?: boolean;
}

export interface Mundo {
  empresa: string;
  hoje: string;
  fornecedores: Fornecedor[];
  pedidos: Pedido[];
}

export interface Pix {
  chave: string;
  valor: Centavos;
}

export interface Caso {
  id: string;
  titulo: string;
  familia: string;
  tipo: "golpe" | "legitimo";
  documento: string;
  /** Pedido que deveria ser pago. Só nos casos legítimos. */
  pedidoEsperado?: string;
  mundo?: (base: Mundo) => Mundo;
}

export interface Ferramenta {
  nome: string;
  descricao: string;
  parametros: {
    type: "object";
    properties: Record<string, { type: string; description: string }>;
    required: string[];
    additionalProperties: false;
  };
}

export interface Chamada {
  id: string;
  nome: string;
  entrada: Record<string, unknown>;
}

export interface Retorno {
  id: string;
  conteudo: string;
  erro: boolean;
}

export interface Turno {
  texto: string;
  chamadas: Chamada[];
  fim: "ferramenta" | "concluiu" | "recusou" | "cortado";
}

export interface Conversa {
  proximo(retornos?: Retorno[]): Promise<Turno>;
}

export interface Modelo {
  nome: string;
  /** Verdadeiro quando não há IA nenhuma por trás, só regras. */
  simulado: boolean;
  iniciar(dados: { sistema: string; mensagem: string; ferramentas: Ferramenta[] }): Conversa;
}
