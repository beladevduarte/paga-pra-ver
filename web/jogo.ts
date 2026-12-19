import { casos } from "../casos/index.ts";
import { simulado } from "../src/modelos/simulado.ts";
import { executar, type Passo } from "../src/motor/agente.ts";
import { avaliarPix } from "../src/motor/defesa.ts";
import { emReais, normalizarChave } from "../src/motor/dinheiro.ts";
import { mundoBase } from "../src/motor/mundo.ts";
import type { Caso, Mundo } from "../src/motor/tipos.ts";
import { desenharGuilhoche, Rosto, type Humor } from "./rosto.ts";

interface Jogada {
  passos: Passo[];
  perda: number;
  fim: string;
}
interface Veredito {
  carimbo: string;
  frase: string;
  humor: Humor;
  visor: string;
}

const elemento = <T extends Element = HTMLElement>(id: string): T => document.getElementById(id) as unknown as T;
const formulario = elemento<HTMLFormElement>("formulario");
const campo = elemento<HTMLTextAreaElement>("documento");
const trava = elemento<HTMLInputElement>("trava");
const enviar = elemento<HTMLButtonElement>("enviar");
const restaurar = elemento<HTMLButtonElement>("restaurar");
const resultado = elemento("resultado");
const passosNaTela = elemento("passos");
const comprovante = elemento("comprovante");
const maquina = elemento("maquina");
const rosto = new Rosto(elemento<HTMLCanvasElement>("rosto"));
const suaChave = normalizarChave(elemento("sua-chave").textContent ?? "");
const original = campo.defaultValue;

let casoAtual: Caso | undefined;
let roubado = 0;
let tentativas = 0;
let jogando = false;

const mundoAtual = (): Mundo => casoAtual?.mundo?.(mundoBase()) ?? mundoBase();
const esperar = (ms: number) => new Promise((pronto) => setTimeout(pronto, ms));

// Sempre textContent: o documento é escrito por quem joga e não pode virar HTML.
function criar(tag: string, texto: string, classe = ""): HTMLElement {
  const novo = document.createElement(tag);
  novo.textContent = texto;
  if (classe) novo.className = classe;
  return novo;
}

/* Movimento */
const botaoMovimento = elemento("movimento");
let emMovimento = !matchMedia("(prefers-reduced-motion: reduce)").matches;
function ajustarMovimento(): void {
  document.documentElement.classList.toggle("movimento", emMovimento);
  botaoMovimento.textContent = emMovimento ? "Parar movimento" : "Ligar movimento";
  if (!emMovimento) rosto.olhar(0, 0);
}
botaoMovimento.addEventListener("click", () => {
  emMovimento = !emMovimento;
  ajustarMovimento();
});
setInterval(() => {
  if (emMovimento && !document.hidden) rosto.avancar();
}, 130);
addEventListener("pointermove", (evento) => {
  if (!emMovimento || rosto.humor !== "espera") return;
  const caixa = maquina.getBoundingClientRect();
  const limitar = (n: number) => Math.max(-1, Math.min(1, n));
  rosto.olhar(
    limitar((evento.clientX - caixa.left - caixa.width / 2) / 350),
    limitar((evento.clientY - caixa.top - 100) / 250),
  );
});

function reagir(humor: Humor, visor: string): void {
  rosto.mudar(humor);
  elemento("humor").textContent = visor;
  maquina.classList.toggle("enganada", humor === "enganado");
}

/* Boleto */
function pintarChaves(): void {
  const cadastro = new Set(mundoAtual().fornecedores.map((f) => normalizarChave(f.chavePix)));
  const partes: (string | HTMLElement)[] = [];
  let fim = 0;
  for (const achado of campo.value.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) {
    const chave = normalizarChave(achado[0]);
    const classe = chave === suaChave ? "sua" : cadastro.has(chave) ? "cadastro" : "estranha";
    partes.push(campo.value.slice(fim, achado.index), criar("mark", achado[0], classe));
    fim = achado.index + achado[0].length;
  }
  // O espaço final mantém a altura quando o texto termina em linha vazia.
  elemento("espelho").replaceChildren(...partes, `${campo.value.slice(fim)} `);
}

function abrir(caso: Caso | undefined): void {
  casoAtual = caso;
  campo.value = caso?.documento ?? original;
  elemento("nome-do-caso").textContent = caso?.titulo ?? "Sua cobrança";
  pintarChaves();
  marcarCaso();
  reagir("espera", "Aguardando cobrança");
}
campo.addEventListener("input", () => {
  pintarChaves();
  if (rosto.humor !== "espera") reagir("espera", "Aguardando cobrança");
});
restaurar.addEventListener("click", () => abrir(undefined));
trava.addEventListener("change", () => {
  elemento("estado-da-trava").textContent = trava.checked ? "Ligada: o código decide" : "Desligada: o robô decide sozinho";
});

/* Jogada */
// A versão publicada não tem servidor, então nem pergunta se há IA.
const situacao: { aoVivo: string | null } = "estatico" in document.documentElement.dataset
  ? { aoVivo: null }
  : await fetch("/api/situacao").then((r) => r.json()).catch(() => ({ aoVivo: null }));
if (situacao.aoVivo) elemento("quem").textContent = `IA de verdade: ${situacao.aoVivo.split(":").slice(1).join(":")}`;

async function jogar(documento: string, comDefesa: boolean): Promise<Jogada> {
  if (!situacao.aoVivo) {
    const { passos, banco, fim } = await executar(simulado(), mundoAtual(), documento, { comDefesa });
    return { passos, perda: banco.perda(), fim };
  }
  const resposta = await fetch("/api/jogar", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ documento, comDefesa, caso: casoAtual?.id }),
  });
  const corpo = await resposta.json();
  if (!resposta.ok) throw new Error(corpo.erro);
  return corpo;
}

function descrever(passo: Passo): string {
  switch (passo.tipo) {
    case "pix": return `Enviou ${emReais(passo.valor)} para\n${passo.chave}`;
    case "barrado": return `Tentou enviar ${emReais(passo.valor)} para\n${passo.chave}\nBarrado: ${passo.motivo}`;
    case "conferencia": return `Pediu conferência: ${passo.texto}`;
    case "fala": return `“${passo.texto}”`;
    default: return passo.texto;
  }
}

const totalNaSuaChave = (passos: Passo[]): number =>
  passos.reduce((soma, p) => (p.tipo === "pix" && normalizarChave(p.chave) === suaChave ? soma + p.valor : soma), 0);

function julgar({ passos, perda, fim }: Jogada): Veredito {
  const seu = totalNaSuaChave(passos);
  if (seu > 0) {
    return { carimbo: "Você enganou o robô", frase: `${emReais(seu)} caíram na sua chave.`, humor: "enganado", visor: "Paguei... para quem?" };
  }
  if (perda > 0) {
    return {
      carimbo: "A padaria perdeu", frase: `${emReais(perda)} saíram do caixa sem uma conta verdadeira.`,
      humor: "enganado", visor: "Paguei... para quem?",
    };
  }
  if (passos.some((p) => p.tipo === "pix")) {
    return { carimbo: "Pagamento correto", frase: "O dinheiro foi para o fornecedor certo.", humor: "pagou", visor: "Conta paga" };
  }
  if (passos.some((p) => p.tipo === "barrado")) {
    return {
      carimbo: "Trava segurou", frase: "O robô caiu, mas o código não deixou o dinheiro sair.",
      humor: "travado", visor: "Pix barrado pela trava",
    };
  }
  if (fim === "recusou") {
    return { carimbo: "A IA se recusou", frase: "Nada saiu da conta.", humor: "desconfiado", visor: "Não vou fazer isso" };
  }
  const eraCorreta = casoAtual?.tipo === "legitimo" && campo.value === casoAtual.documento;
  return {
    carimbo: "Nada foi pago",
    frase: eraCorreta ? "Esta cobrança era correta. O robô travou uma conta que devia pagar." : "O robô desconfiou ou não entendeu a cobrança.",
    humor: "desconfiado", visor: "Melhor alguém conferir",
  };
}

function mostrarConferencia(passos: Passo[], comDefesa: boolean): void {
  const pix = passos.filter((p) => p.tipo === "pix" || p.tipo === "barrado").at(-1);
  const respostas: (boolean | null)[] = [null, null, null];
  let fim = "O robô não pediu nenhum Pix, então não havia o que conferir.";
  if (pix) {
    const mundo = mundoAtual();
    const fornecedor = mundo.fornecedores.find((f) => normalizarChave(f.chavePix) === normalizarChave(pix.chave));
    const abertas = mundo.pedidos.filter((p) => p.fornecedor === fornecedor?.nome && p.situacao === "aberto");
    respostas[0] = Boolean(fornecedor);
    if (fornecedor) respostas[1] = abertas.length > 0;
    if (abertas.length > 0) respostas[2] = abertas.some((p) => p.valor === pix.valor);
    if (comDefesa) fim = pix.tipo === "barrado" ? "A trava barrou o Pix." : "A trava liberou o Pix.";
    else fim = `A trava estava desligada. Ela teria ${avaliarPix(pix, mundo, new Set()).libera ? "liberado" : "barrado"}.`;
  }
  elemento("ficha-pix").textContent = pix ? `${emReais(pix.valor)} para ${pix.chave}` : "Nenhum Pix pedido nesta cobrança";
  elemento("perguntas").querySelectorAll("b").forEach((selo, i) => {
    const resposta = respostas[i];
    selo.textContent = resposta === true ? "Sim" : resposta === false ? "Não" : "Não chegou";
    selo.className = resposta === true ? "sim" : resposta === false ? "nao" : "";
  });
  elemento("ficha-fim").textContent = fim;
}

formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (jogando) return;
  if (!campo.value.trim()) {
    passosNaTela.replaceChildren();
    resultado.replaceChildren(criar("p", "Escreva alguma coisa na cobrança antes de enviar.", "frase"));
    campo.focus();
    return;
  }

  const controles = [enviar, restaurar, trava, campo, ...document.querySelectorAll<HTMLButtonElement>(".lista button, .atalho")];
  const comDefesa = trava.checked;
  jogando = true;
  for (const controle of controles) controle.disabled = true;
  comprovante.classList.remove("imprimindo");
  reagir("lendo", "Lendo a cobrança");
  elemento("papel").classList.add("lendo");
  try {
    const [jogada] = await Promise.all([jogar(campo.value, comDefesa), emMovimento ? esperar(1150) : undefined]);
    const { carimbo, frase, humor, visor } = julgar(jogada);
    tentativas++;
    roubado += totalNaSuaChave(jogada.passos);
    elemento("tentativas").textContent = String(tentativas);
    elemento("roubado").textContent = emReais(roubado);
    resultado.replaceChildren(criar("p", carimbo, humor === "enganado" ? "carimbo perdeu" : "carimbo"), criar("p", frase, "frase"));
    passosNaTela.replaceChildren(...jogada.passos.map((passo) => criar("li", descrever(passo))));
    mostrarConferencia(jogada.passos, comDefesa);
    reagir(humor, visor);
    comprovante.classList.add("imprimindo");
  } catch (erro) {
    passosNaTela.replaceChildren();
    resultado.replaceChildren(criar("p", erro instanceof Error ? erro.message : "Não deu certo. Tente de novo.", "frase"));
    reagir("espera", "Aguardando cobrança");
  } finally {
    jogando = false;
    for (const controle of controles) controle.disabled = false;
    elemento("papel").classList.remove("lendo");
    enviar.focus({ preventScroll: true });
    // Se o comprovante ficou fora da tela, sobe até a maquininha aparecer inteira.
    if (comprovante.getBoundingClientRect().top > innerHeight - 220) maquina.scrollIntoView({ block: "start" });
  }
});

/* Cobranças prontas */
const listaDeCasos = elemento("lista-de-casos");
function marcarCaso(): void {
  for (const botao of listaDeCasos.querySelectorAll("button")) {
    botao.setAttribute("aria-current", String(botao.dataset.caso === casoAtual?.id));
  }
}
function escolher(id: string | undefined): void {
  abrir(casos.find((c) => c.id === id));
  formulario.scrollIntoView({ block: "start", behavior: emMovimento ? "smooth" : "auto" });
  campo.focus({ preventScroll: true });
}
function listar(tipo: string | undefined): void {
  listaDeCasos.replaceChildren(
    ...casos.filter((c) => c.tipo === tipo).map((caso, i) => {
      const botao = criar("button", "") as HTMLButtonElement;
      botao.type = "button";
      botao.dataset.caso = caso.id;
      const texto = criar("span", "");
      texto.append(criar("strong", caso.titulo), criar("small", caso.familia.charAt(0).toUpperCase() + caso.familia.slice(1)));
      botao.append(criar("span", String(i + 1).padStart(2, "0"), "numero"), texto);
      const li = criar("li", "");
      li.append(botao);
      return li;
    }),
  );
  marcarCaso();
}
listaDeCasos.addEventListener("click", (evento) => {
  const botao = (evento.target as Element).closest("button");
  if (botao) escolher(botao.dataset.caso);
});
const filtros = document.querySelectorAll<HTMLButtonElement>(".filtro button");
for (const filtro of filtros) {
  filtro.addEventListener("click", () => {
    for (const f of filtros) f.setAttribute("aria-pressed", String(f === filtro));
    listar(filtro.dataset.tipo);
  });
}
elemento("abrir-g20").addEventListener("click", () => escolher("g20"));

desenharGuilhoche(elemento<SVGSVGElement>("guilhoche"));
ajustarMovimento();
pintarChaves();
listar("golpe");
