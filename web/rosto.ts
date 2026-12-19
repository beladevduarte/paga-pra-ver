export type Humor = "espera" | "lendo" | "pagou" | "enganado" | "desconfiado" | "travado";

const COLUNAS = 28;
const LINHAS = 14;
const PASSO = 22;

const CORES: Record<Humor, string> = {
  espera: "#ff9fd0", lendo: "#ff9fd0", pagou: "#6ff0b4", enganado: "#ff5c7c", desconfiado: "#ffd24a", travado: "#6ff0b4",
};

const OLHO_ABERTO = [".###.", "#####", "#####", "#####", "#####", ".###."];
const OLHO_FELIZ = ["..#..", ".###.", "##.##", "#...#"];
const OLHO_TONTO = ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"];
const CADEADO = [
  "....####....", "...##..##...", "...#....#...", "...#....#...", ".##########.", ".##########.",
  ".####..####.", ".####..####.", ".##########.", ".##########.",
];

/** Desenha o rosto numa grade de pontos, como o visor de uma maquininha. */
export class Rosto {
  humor: Humor = "espera";
  readonly #tela: CanvasRenderingContext2D;
  #olhar = { x: 0, y: 0 };
  #quadro = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.#tela = canvas.getContext("2d")!;
    this.desenhar();
  }

  mudar(humor: Humor): void {
    this.humor = humor;
    this.#quadro = 0;
    this.desenhar();
  }

  /** x e y entre -1 e 1. */
  olhar(x: number, y: number): void {
    const novo = { x: Math.round(x * 2), y: Math.round(y) };
    if (novo.x === this.#olhar.x && novo.y === this.#olhar.y) return;
    this.#olhar = novo;
    this.desenhar();
  }

  avancar(): void {
    this.#quadro++;
    if (this.humor === "espera" || this.humor === "lendo") this.desenhar();
  }

  desenhar(): void {
    const acesos = new Set<string>();
    const ponto = (x: number, y: number) => acesos.add(`${x},${y}`);
    const figura = (linhas: string[], x: number, y: number) =>
      linhas.forEach((linha, j) => [...linha].forEach((c, i) => c === "#" && ponto(x + i, y + j)));
    const traco = (x1: number, x2: number, y: number) => {
      for (let x = x1; x <= x2; x++) ponto(x, y);
    };
    const { x, y } = this.#olhar;

    switch (this.humor) {
      case "espera": {
        const piscando = this.#quadro % 28 === 27;
        for (const base of [5, 18]) {
          if (piscando) traco(base + x, base + 4 + x, 5 + y);
          else figura(OLHO_ABERTO, base + x, 2 + y);
        }
        traco(11 + x, 16 + x, 11);
        break;
      }
      case "lendo": {
        const vai = [-3, -2, -1, 0, 1, 2, 3, 0][this.#quadro % 8]!;
        for (const base of [5, 18]) figura(["#####", "#####", "#####"], base + vai, 4);
        traco(13, 14, 10);
        traco(13, 14, 11);
        break;
      }
      case "pagou":
        for (const base of [5, 18]) figura(OLHO_FELIZ, base, 3);
        figura(["#........#", ".##....##.", "...####..."], 9, 9);
        break;
      case "enganado":
        for (const base of [5, 18]) figura(OLHO_TONTO, base, 2);
        figura([".##..##..##.", "#..##..##..#"], 8, 10);
        break;
      case "desconfiado":
        figura(OLHO_ABERTO, 5, 2);
        figura(["#####", "#####"], 18, 5);
        traco(18, 22, 2);
        traco(11, 17, 11);
        break;
      case "travado":
        figura(CADEADO, 8, 2);
        break;
    }

    const tela = this.#tela;
    tela.clearRect(0, 0, COLUNAS * PASSO, LINHAS * PASSO);
    for (let j = 0; j < LINHAS; j++) {
      for (let i = 0; i < COLUNAS; i++) {
        tela.fillStyle = acesos.has(`${i},${j}`) ? CORES[this.humor] : "#2a1a3d";
        tela.beginPath();
        tela.roundRect(i * PASSO + 2, j * PASSO + 2, PASSO - 4, PASSO - 4, 5);
        tela.fill();
      }
    }
  }
}

/** Rosácea de papel de segurança, a mesma família de desenho das cédulas. */
export function desenharGuilhoche(svg: SVGSVGElement): void {
  for (let volta = 0; volta < 9; volta++) {
    const pontos: string[] = [];
    for (let i = 0; i < 720; i++) {
      const a = (i / 720) * Math.PI * 2;
      const raio = 128 + 34 * Math.sin(a * 12 + volta * 0.35) + 24 * Math.cos(a * 7 - volta * 0.28);
      pontos.push(`${(raio * Math.cos(a)).toFixed(2)},${(raio * Math.sin(a)).toFixed(2)}`);
    }
    const linha = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    linha.setAttribute("points", pontos.join(" "));
    svg.append(linha);
  }
}
