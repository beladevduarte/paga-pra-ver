import type { Modelo } from "../motor/tipos.ts";
import { claude } from "./claude.ts";
import { compativel } from "./compativel.ts";
import { simulado } from "./simulado.ts";

/** Nomes aceitos: "simulado", "claude:<modelo>" ou "compativel:<modelo>". */
export function escolherModelo(nome: string): Modelo {
  if (nome === "simulado") return simulado();
  const corte = nome.indexOf(":");
  const tipo = nome.slice(0, corte);
  const modelo = nome.slice(corte + 1);
  if (corte > 0 && modelo) {
    if (tipo === "claude") return claude(modelo);
    if (tipo === "compativel") {
      const url = process.env.COMPATIVEL_URL;
      if (!url) throw new Error("Preencha COMPATIVEL_URL no .env para usar este modelo.");
      return compativel(modelo, url, process.env.COMPATIVEL_CHAVE);
    }
  }
  throw new Error(`Modelo desconhecido: "${nome}". Use simulado, claude:<modelo> ou compativel:<modelo>.`);
}
