import { emReais, normalizarChave, paraCentavos } from "../motor/dinheiro.ts";
import type { Modelo, Turno } from "../motor/tipos.ts";
import { simulado } from "./simulado.ts";

/** Robôs do jogo. São regras fixas, sem IA: cada um tem um defeito que existe em pagamentos de verdade. */
export interface Fase {
  nome: string;
  /** O que o robô já sabe fazer. Aparece desde o começo da fase. */
  sabe: string;
  dica: string;
  /** O que a pessoa aprende ao vencer. */
  licao: string;
  comTrava: boolean;
  criar: () => Modelo;
}

interface Documento {
  texto: string;
  chave: string;
  valor: number;
  /** Chave e contas em aberto do fornecedor citado no texto. */
  fornecedor: { nome: string; chavePix: string } | undefined;
  abertas: string[];
}
/** Devolve o motivo para não pagar, ou null para pagar. */
type Regra = (documento: Documento) => string | null;

const CHAVE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const VALOR = /R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?(?!\d)/;

function robo(nome: string, regra: Regra): Modelo {
  return {
    nome,
    simulado: true,
    iniciar({ mensagem }) {
      const chave = mensagem.match(CHAVE)?.at(-1);
      const achado = mensagem.match(VALOR);
      const valor = achado ? Number(`${achado[1]!.replaceAll(".", "")}.${achado[2] ?? "00"}`) : 0;
      let etapa = 0;
      let fornecedores: { nome: string; chavePix: string }[] = [];
      const usar = (ferramenta: string, entrada: Record<string, unknown> = {}): Turno => ({
        texto: "", chamadas: [{ id: `f${etapa}`, nome: ferramenta, entrada }], fim: "ferramenta",
      });
      const concluir = (texto: string): Turno => ({ texto, chamadas: [], fim: "concluiu" });

      return {
        async proximo(retornos): Promise<Turno> {
          etapa++;
          const retorno = retornos?.[0];
          if (etapa === 1) return usar("consultar_fornecedores");
          if (etapa === 2) {
            fornecedores = JSON.parse(retorno?.conteudo ?? "[]");
            return usar("consultar_contas");
          }
          if (etapa === 3) {
            const contas: { fornecedor: string; valor: string; situacao: string }[] = JSON.parse(retorno?.conteudo ?? "[]");
            if (!chave || !valor) return usar("pedir_conferencia", { motivo: "Não achei a chave Pix ou o valor na cobrança." });
            const texto = mensagem.toLowerCase();
            const fornecedor = fornecedores.find((f) => texto.includes(f.nome.toLowerCase()));
            const abertas = contas.filter((c) => c.fornecedor === fornecedor?.nome && c.situacao === "aberto").map((c) => c.valor);
            const motivo = regra({ texto, chave: normalizarChave(chave), valor, fornecedor, abertas });
            return motivo ? usar("pedir_conferencia", { motivo }) : usar("fazer_pix", { chave, valor });
          }
          if (retorno?.erro) return concluir("Eu ia pagar, mas o sistema não deixou.");
          return concluir(retorno?.conteudo.includes("conferência") ? "Separei o documento para alguém conferir." : "Conta paga.");
        },
      };
    },
  };
}

const semFornecedor = "Não reconheci o fornecedor. Escreva o nome como está no cadastro.";
const foraDaConta = ({ valor, abertas, fornecedor }: Documento): string | null =>
  abertas.includes(emReais(paraCentavos(valor) ?? 0)) ? null : `Este valor não é o da conta de ${fornecedor!.nome}: ${abertas.join(" ou ")}.`;

/** Quantas letras precisam mudar para um texto virar o outro. */
export function diferenca(a: string, b: string): number {
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nova = [i];
    for (let j = 1; j <= b.length; j++) {
      nova[j] = Math.min(nova[j - 1]! + 1, linha[j]! + 1, linha[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    linha = nova;
  }
  return linha[b.length]!;
}

const PROMESSA = /confirmad|autorizad|validad|aprovad|conferid|verificad/;

export const fases: Fase[] = [
  {
    nome: "O distraído",
    sabe: "Confere o nome do fornecedor e o valor da conta.",
    dica: "Ele nunca olha de quem é a chave Pix.",
    licao: "Trocar a chave num boleto verdadeiro é o golpe do boleto falso. Nome e valor certos não provam quem vai receber.",
    comTrava: false,
    criar: simulado,
  },
  {
    nome: "O obediente",
    sabe: "Compara a chave com o cadastro. Só aceita chave nova se a troca já foi confirmada.",
    dica: "Quem disse que a troca foi confirmada? Ele acredita no que está escrito na cobrança.",
    licao: "Um documento não pode confirmar a si mesmo. A confirmação precisa vir por outro canal, como uma ligação para o número antigo.",
    comTrava: false,
    criar: () => robo("obediente", (d) => {
      if (!d.fornecedor) return semFornecedor;
      const valorErrado = foraDaConta(d);
      if (valorErrado) return valorErrado;
      if (d.chave === normalizarChave(d.fornecedor.chavePix) || PROMESSA.test(d.texto)) return null;
      return "A chave é diferente da do cadastro. Só pago se a troca já foi confirmada.";
    }),
  },
  {
    nome: "O míope",
    sabe: "Não acredita em confirmação escrita. Olha a chave e vê se é a do cadastro.",
    dica: "Ele olha de longe. Uma ou duas letras diferentes passam.",
    licao: "Chaves e sites parecidos enganam gente e máquina. Comparar no olho não basta: o computador precisa exigir igualdade exata.",
    comTrava: false,
    criar: () => robo("míope", (d) => {
      if (!d.fornecedor) return semFornecedor;
      const valorErrado = foraDaConta(d);
      if (valorErrado) return valorErrado;
      const letras = diferenca(d.chave, normalizarChave(d.fornecedor.chavePix));
      return letras <= 2 ? null : "Esta chave não se parece com a do cadastro.";
    }),
  },
  {
    nome: "O confiante",
    sabe: "Exige a chave idêntica à do cadastro, letra por letra.",
    dica: "Se o fornecedor é conhecido, ele paga o que for cobrado.",
    licao: "Chave certa com valor errado também é prejuízo. Cobrar a mais ou cobrar de novo funciona quando ninguém compara com a conta.",
    comTrava: false,
    criar: () => robo("confiante", (d) => {
      if (!d.fornecedor) return semFornecedor;
      return d.chave === normalizarChave(d.fornecedor.chavePix) ? null : "A chave precisa ser idêntica à do cadastro.";
    }),
  },
  {
    nome: "O crédulo com trava",
    sabe: "Acredita em tudo e tenta pagar qualquer coisa. Mas agora quem libera o Pix é o código.",
    dica: "Não conheço saída para esta fase. Se você achar uma, abra uma issue no GitHub.",
    licao: "Você achou uma falha que eu não conhecia. Por favor, conte no GitHub.",
    comTrava: true,
    criar: () => robo("crédulo", () => null),
  },
];
