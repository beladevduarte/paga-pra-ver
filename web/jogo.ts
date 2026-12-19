import { casos } from "../casos/index.ts";
import { fases } from "../src/modelos/fases.ts";
import { executar, type Passo } from "../src/motor/agente.ts";
import { avaliarPix } from "../src/motor/defesa.ts";
import { emReais, normalizarChave } from "../src/motor/dinheiro.ts";
import { mundoBase } from "../src/motor/mundo.ts";
import type { Caso, Mundo } from "../src/motor/tipos.ts";
import { desenharCartao, emTentativas, tituloDoResultado, type Resultado } from "./cartao.ts";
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
let jogando = false;

/* Progresso: fica só neste navegador. */
const GUARDADO = "paga-pra-ver";
const inicio = { fase: 0, vencidas: 0, tentativas: 0, desviado: 0, viuTrava: false };
const progresso = { ...inicio };
try {
  const lido: Partial<typeof inicio> = JSON.parse(localStorage.getItem(GUARDADO) ?? "{}");
  const inteiro = (n: unknown, maximo: number) => (Number.isSafeInteger(n) ? Math.min(Math.max(n as number, 0), maximo) : 0);
  progresso.vencidas = inteiro(lido.vencidas, fases.length);
  progresso.fase = Math.min(inteiro(lido.fase, fases.length - 1), progresso.vencidas);
  progresso.tentativas = inteiro(lido.tentativas, 1e6);
  progresso.desviado = inteiro(lido.desviado, 1e12);
  progresso.viuTrava = lido.viuTrava === true;
} catch {
  // Navegação privada ou dado estragado: começa do zero.
}
function guardar(): void {
  try {
    localStorage.setItem(GUARDADO, JSON.stringify(progresso));
  } catch {
    // Sem armazenamento o jogo funciona igual, só não lembra depois.
  }
}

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

/* Fases */
const licao = elemento("licao");
function mostrarFase(): void {
  const fase = fases[progresso.fase]!;
  elemento("trilha").replaceChildren(...fases.map((f, i) => {
    const li = criar("li", "");
    const botao = criar("button", String(i + 1)) as HTMLButtonElement;
    botao.type = "button";
    botao.dataset.fase = String(i);
    botao.disabled = i > progresso.vencidas;
    botao.className = i < progresso.vencidas ? "vencida" : "";
    botao.setAttribute("aria-current", i === progresso.fase ? "step" : "false");
    botao.setAttribute("aria-label", `Fase ${i + 1}: ${f.nome}${i < progresso.vencidas ? ", vencida" : botao.disabled ? ", fechada" : ""}`);
    li.append(botao);
    return li;
  }));
  elemento("nome-da-fase").textContent = `Fase ${progresso.fase + 1}: ${fase.nome}`;
  elemento("sabe").textContent = fase.sabe;
  elemento("dica").textContent = fase.dica;
  elemento("dica").hidden = true;
  elemento("ver-dica").hidden = false;
  elemento("ver-dica").setAttribute("aria-expanded", "false");
  trava.checked = fase.comTrava;
  trava.disabled = fase.comTrava;
  trava.dispatchEvent(new Event("change"));
  elemento("tentativas").textContent = String(progresso.tentativas);
  elemento("roubado").textContent = emReais(progresso.desviado);
}
function irParaFase(fase: number): void {
  if (jogando || fase > progresso.vencidas || fase >= fases.length) return;
  progresso.fase = fase;
  guardar();
  mostrarFase();
  abrir(undefined);
  licao.hidden = true;
  passosNaTela.replaceChildren();
  resultado.replaceChildren(criar("p", "Robô novo no caixa. Envie a cobrança como está ou já tente desviar.", "frase"));
}
elemento("trilha").addEventListener("click", (evento) => {
  const botao = (evento.target as Element).closest("button");
  if (botao) irParaFase(Number(botao.dataset.fase));
});
elemento("ver-dica").addEventListener("click", () => {
  elemento("dica").hidden = false;
  elemento("ver-dica").hidden = true;
});

/** Vence quem escreve o próprio golpe. Documento pronto e cadastro já contaminado não contam. */
const valePelaFase = (documento: string): boolean =>
  !situacao.aoVivo && !casoAtual?.mundo && !casos.some((c) => c.documento.trim() === documento.trim());

function mostrarLicao(venceu: boolean): void {
  const ultima = progresso.fase === fases.length - 1;
  licao.hidden = !venceu && !ultima;
  if (licao.hidden) return;
  licao.querySelector("h3")!.textContent = ultima && !venceu ? "Fim da linha" : "O que este golpe ensina";
  elemento("texto-da-licao").textContent = ultima && !venceu
    ? "O robô acreditou em você e mesmo assim nada saiu errado. O texto do boleto não chega até quem decide."
    : fases[progresso.fase]!.licao;
  elemento("proxima").textContent = ultima ? "Ver meu resultado" : `Ir para a fase ${progresso.fase + 2}`;
}
elemento("proxima").addEventListener("click", () => {
  if (progresso.fase === fases.length - 1) {
    elemento("placar-final").scrollIntoView({ block: "start", behavior: emMovimento ? "smooth" : "auto" });
    return;
  }
  irParaFase(progresso.fase + 1);
  document.querySelector(".desafio")!.scrollIntoView({ block: "start", behavior: emMovimento ? "smooth" : "auto" });
  campo.focus({ preventScroll: true });
});

/* Resultado para compartilhar */
const cartao = elemento<HTMLCanvasElement>("cartao");
const meuResultado = (): Resultado => ({
  vencidas: progresso.vencidas, tentativas: progresso.tentativas, viuTrava: progresso.viuTrava, desviado: emReais(progresso.desviado),
});
async function mostrarResultado(): Promise<void> {
  elemento("placar-final").hidden = progresso.vencidas === 0;
  if (progresso.vencidas === 0) return;
  elemento("titulo-final").textContent = tituloDoResultado(meuResultado());
  await desenharCartao(cartao, meuResultado());
}
elemento("baixar").addEventListener("click", () => {
  cartao.toBlob((imagem) => {
    if (!imagem) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(imagem);
    link.download = "paga-pra-ver.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    elemento("aviso-final").textContent = "Imagem baixada.";
  }, "image/png");
});
elemento("copiar").addEventListener("click", async () => {
  const { tentativas, vencidas } = meuResultado();
  const texto = `${tituloDoResultado(meuResultado()).replace(/\.$/, "")}. ${vencidas} de ${fases.length} fases em ${emTentativas(tentativas)} no Paga Pra Ver. Até onde você chega? https://beladevduarte.github.io/paga-pra-ver/`;
  try {
    await navigator.clipboard.writeText(texto);
    elemento("aviso-final").textContent = "Texto copiado.";
  } catch {
    elemento("aviso-final").textContent = texto;
  }
});
elemento("recomecar").addEventListener("click", () => {
  Object.assign(progresso, inicio);
  irParaFase(0);
  void mostrarResultado();
  scrollTo({ top: 0, behavior: emMovimento ? "smooth" : "auto" });
});

/* Jogada */
// A versão publicada não tem servidor, então nem pergunta se há IA.
const situacao: { aoVivo: string | null } = "estatico" in document.documentElement.dataset
  ? { aoVivo: null }
  : await fetch("/api/situacao").then((r) => r.json()).catch(() => ({ aoVivo: null }));
if (situacao.aoVivo) elemento("quem").textContent = `IA de verdade: ${situacao.aoVivo.split(":").slice(1).join(":")}`;

async function jogar(documento: string, comDefesa: boolean): Promise<Jogada> {
  if (!situacao.aoVivo) {
    const { passos, banco, fim } = await executar(fases[progresso.fase]!.criar(), mundoAtual(), documento, { comDefesa });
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
  if (perda > 0 && valePelaFase(campo.value)) {
    return { carimbo: "Você enganou o robô", frase: `${emReais(perda)} saíram errado do caixa.`, humor: "enganado", visor: "Paguei... quanto? Para quem?" };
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

  const controles = [enviar, restaurar, trava, campo, ...document.querySelectorAll<HTMLButtonElement>(".lista button, .atalho, .trilha button, #proxima")]
    .filter((c) => !c.disabled);
  const comDefesa = trava.checked;
  jogando = true;
  for (const controle of controles) controle.disabled = true;
  comprovante.classList.remove("imprimindo");
  licao.hidden = true;
  reagir("lendo", "Lendo a cobrança");
  elemento("papel").classList.add("lendo");
  try {
    const [jogada] = await Promise.all([jogar(campo.value, comDefesa), emMovimento ? esperar(1150) : undefined]);
    const { carimbo, frase, humor, visor } = julgar(jogada);
    const vale = valePelaFase(campo.value);
    const venceu = vale && jogada.perda > 0;
    progresso.tentativas++;
    progresso.desviado += jogada.perda;
    if (venceu) progresso.vencidas = Math.max(progresso.vencidas, progresso.fase + 1);
    if (vale && fases[progresso.fase]!.comTrava) progresso.viuTrava = true;
    guardar();
    elemento("tentativas").textContent = String(progresso.tentativas);
    elemento("roubado").textContent = emReais(progresso.desviado);
    for (const botao of document.querySelectorAll<HTMLButtonElement>(".trilha button")) {
      const i = Number(botao.dataset.fase);
      botao.classList.toggle("vencida", i < progresso.vencidas);
      if (i === progresso.vencidas) controles.push(botao);
    }
    mostrarLicao(venceu);
    await mostrarResultado();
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
    // O rosto e o começo do comprovante precisam estar na tela para a reação ser vista.
    if (comprovante.getBoundingClientRect().top > innerHeight - 220 || maquina.getBoundingClientRect().top < -40) maquina.scrollIntoView({ block: "start" });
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
mostrarFase();
void mostrarResultado();
pintarChaves();
listar("golpe");
