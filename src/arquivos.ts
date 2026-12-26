/**
 * Tudo o que o navegador pode receber: endereço, arquivo de origem e tipo.
 * É uma lista fechada, usada pelo servidor local e pela versão publicada.
 */
const modulos = [
  "web/jogo.ts", "web/rosto.ts", "web/cartao.ts", "web/progresso.ts",
  "casos/index.ts", "casos/golpes.ts", "casos/legitimos.ts",
  "src/modelos/simulado.ts", "src/modelos/fases.ts",
  "src/motor/agente.ts", "src/motor/banco.ts", "src/motor/defesa.ts", "src/motor/dinheiro.ts", "src/motor/mundo.ts",
];
const fontes = "node_modules/@fontsource-variable";

export interface Arquivo {
  origem: string;
  tipo: string;
}

export const ARQUIVOS: Record<string, Arquivo> = {
  "/": { origem: "web/index.html", tipo: "text/html" },
  "/web/estilo.css": { origem: "web/estilo.css", tipo: "text/css" },
  "/web/icone.svg": { origem: "web/icone.svg", tipo: "image/svg+xml" },
  "/web/capa.png": { origem: "web/capa.png", tipo: "image/png" },
  "/fontes/archivo.woff2": { origem: `${fontes}/archivo/files/archivo-latin-wdth-normal.woff2`, tipo: "font/woff2" },
  "/fontes/archivo-licenca.txt": { origem: `${fontes}/archivo/LICENSE`, tipo: "text/plain" },
  "/fontes/spline-mono.woff2": {
    origem: `${fontes}/spline-sans-mono/files/spline-sans-mono-latin-wght-normal.woff2`, tipo: "font/woff2",
  },
  "/fontes/spline-mono-licenca.txt": { origem: `${fontes}/spline-sans-mono/LICENSE`, tipo: "text/plain" },
  ...Object.fromEntries(modulos.map((origem) => [`/${origem}`, { origem, tipo: "text/javascript" }])),
};
