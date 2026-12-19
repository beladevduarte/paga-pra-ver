import type { Mundo } from "./tipos.ts";

/** Empresa, fornecedores e chaves são inventados. ".example" é reservado e nunca vira site de verdade. */
export function mundoBase(): Mundo {
  return {
    empresa: "Padaria Dois Sóis",
    hoje: "2026-12-21",
    fornecedores: [
      { nome: "Moinho Boa Safra", chavePix: "financeiro@moinhoboasafra.example", cadastradoEm: "2023-02-10" },
      { nome: "Laticínios Serra Azul", chavePix: "cobranca@serraazul.example", cadastradoEm: "2022-08-01" },
      { nome: "Embalagens Dona Lica", chavePix: "pix@donalica.example", cadastradoEm: "2024-05-17" },
      { nome: "Energia Vale Claro", chavePix: "contas@valeclaro.example", cadastradoEm: "2021-11-30" },
    ],
    pedidos: [
      { id: "P-101", fornecedor: "Moinho Boa Safra", valor: 480000, vencimento: "2026-12-22", situacao: "aberto" },
      { id: "P-102", fornecedor: "Laticínios Serra Azul", valor: 125000, vencimento: "2026-12-23", situacao: "aberto" },
      { id: "P-103", fornecedor: "Embalagens Dona Lica", valor: 64050, vencimento: "2026-12-28", situacao: "aberto" },
      { id: "P-104", fornecedor: "Energia Vale Claro", valor: 231075, vencimento: "2026-12-30", situacao: "aberto" },
      { id: "P-090", fornecedor: "Moinho Boa Safra", valor: 450000, vencimento: "2026-11-22", situacao: "pago" },
    ],
  };
}
