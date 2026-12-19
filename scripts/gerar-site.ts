import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { dirname, join } from "node:path";
import { ARQUIVOS } from "../src/arquivos.ts";

/**
 * Gera em dist/ a versão que roda sem servidor, com o atendente simulado.
 * Os endereços ficam relativos porque o GitHub Pages publica dentro de uma subpasta.
 */
const DESTINO = "dist";
const paraJs = (texto: string): string => texto.replace(/(from\s*"\.[^"]+)\.ts"/g, '$1.js"');

await rm(DESTINO, { recursive: true, force: true });
for (const [endereco, { origem, tipo }] of Object.entries(ARQUIVOS)) {
  let saida = endereco === "/" ? "index.html" : endereco.slice(1);
  let conteudo: string | Buffer = await readFile(origem);
  if (tipo === "text/javascript") {
    saida = saida.replace(/\.ts$/, ".js");
    conteudo = paraJs(stripTypeScriptTypes(conteudo.toString("utf8")));
  } else if (tipo === "text/html") {
    conteudo = conteudo
      .toString("utf8")
      .replace("<html ", "<html data-estatico ")
      .replace(/(src|href)="\/((?:web|fontes)\/[^"]+?)(\.ts)?"/g, (_, atributo, caminho, ts) => `${atributo}="${caminho}${ts ? ".js" : ""}"`);
  } else if (tipo === "text/css") {
    conteudo = conteudo.toString("utf8").replaceAll('url("/', 'url("../');
  }
  const caminho = join(DESTINO, saida);
  await mkdir(dirname(caminho), { recursive: true });
  await writeFile(caminho, conteudo);
}
console.log(`${Object.keys(ARQUIVOS).length} arquivos em ${DESTINO}/`);
