import { Rosto, type Humor } from "./rosto.ts";

export interface Resultado {
  vencidas: number;
  tentativas: number;
  desviado: string;
  /** Já tentou passar pela trava da última fase. */
  viuTrava: boolean;
}

const LARGURA = 1080;
const ALTURA = 1350;

export function tituloDoResultado({ vencidas, viuTrava }: Resultado): string {
  if (vencidas >= 5) return "Passei pelas cinco fases";
  const robos = vencidas === 1 ? "Enganei 1 robô" : `Enganei ${vencidas} robôs`;
  return vencidas === 4 && viuTrava ? `${robos}. O código segurou o quinto.` : `${robos} que ${vencidas === 1 ? "fazia" : "faziam"} Pix`;
}

export const emTentativas = (n: number): string => (n === 1 ? "1 tentativa" : `${n} tentativas`);

/** Quebra o texto em linhas que cabem na largura e devolve a altura da última. */
function escrever(tela: CanvasRenderingContext2D, texto: string, y: number, entrelinha: number): number {
  let linha = "";
  for (const palavra of texto.split(" ")) {
    const nova = linha ? `${linha} ${palavra}` : palavra;
    if (linha && tela.measureText(nova).width > LARGURA - 160) {
      tela.fillText(linha, 80, y);
      y += entrelinha;
      linha = palavra;
    } else linha = nova;
  }
  tela.fillText(linha, 80, y);
  return y;
}

/** Imagem em pé, no tamanho que ocupa mais espaço no celular. */
export async function desenharCartao(canvas: HTMLCanvasElement, resultado: Resultado): Promise<void> {
  // Sem a fonte, o cartão sai com a letra do sistema. Não é motivo para perder a jogada.
  await Promise.allSettled([document.fonts.load('850 100px "Archivo"'), document.fonts.load('600 40px "Spline Mono"')]);
  canvas.width = LARGURA;
  canvas.height = ALTURA;
  const tela = canvas.getContext("2d")!;
  tela.fillStyle = "#0b4f48";
  tela.fillRect(0, 0, LARGURA, ALTURA);

  tela.fillStyle = "#f6faf8";
  tela.font = '800 40px "Archivo"';
  tela.fillText("Paga Pra Ver", 80, 118);
  tela.font = '850 100px "Archivo"';
  tela.letterSpacing = "-3px";
  let y = 262;
  for (const frase of tituloDoResultado(resultado).split(/(?<=\.) /)) y = escrever(tela, frase, y, 102) + 102;
  tela.letterSpacing = "0px";

  // Visor da maquininha
  const humor: Humor = resultado.viuTrava && resultado.vencidas < 5 ? "travado" : "enganado";
  const rosto = document.createElement("canvas");
  rosto.width = 616;
  rosto.height = 308;
  new Rosto(rosto).mudar(humor);
  tela.fillStyle = "#33214a";
  tela.beginPath();
  tela.roundRect(80, 620, 920, 500, 54);
  tela.fill();
  tela.fillStyle = "#140a20";
  tela.beginPath();
  tela.roundRect(110, 650, 860, 440, 34);
  tela.fill();
  tela.drawImage(rosto, 150, 675, 780, 390);

  tela.fillStyle = "#f6faf8";
  tela.font = '750 42px "Archivo"';
  tela.fillText(`${emTentativas(resultado.tentativas)}, ${resultado.desviado} de mentira`, 80, 1198);
  tela.font = '600 34px "Spline Mono"';
  tela.fillStyle = "#ffe27a";
  tela.fillText("beladevduarte.github.io/paga-pra-ver", 80, 1264);
}
