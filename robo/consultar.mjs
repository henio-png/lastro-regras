// Consulta diária das fontes oficiais. Sem dependências e sem IA: só compara listas.
// O robô nunca altera a pasta "regras": ele avisa, e uma pessoa decide.
import { writeFileSync } from "node:fs";
import { ler, gravar, hoje, br, seguro, oficial } from "./comum.mjs";
import { extrair, assuntosDe } from "./extrair.mjs";

const dia = hoje();
const ano = Number(dia.slice(0, 4));
const inicio = ano - ((ano - 2023) % 4);
const AGENTE = "Mozilla/5.0 (compatible; consulta-diaria/1.0)";
const fontes = ler("robo/fontes.json");
const { assuntos } = ler("robo/assuntos.json");
const estado = ler("dados/estado.json", { fontes: {}, vistos: {} });
const novidades = ler("dados/novidades.json", []);
const novas = [];
const atuais = new Set();

async function baixar(url) {
  let erro;
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((r) => setTimeout(r, 4000 * i));
    try {
      const r = await fetch(url, { headers: { "user-agent": AGENTE }, signal: AbortSignal.timeout(30000) });
      const corpo = Buffer.from(await r.arrayBuffer());
      if (r.status === 404 || r.ok) return { status: r.status, corpo };
      erro = new Error("resposta " + r.status);
      // Recusa do site não se contorna com insistência.
      if (r.status === 401 || r.status === 403) break;
    } catch (e) {
      erro = new Error(e.name === "TimeoutError" ? "o site demorou demais" : "sem conexão com o site");
    }
  }
  throw erro;
}

const decodificar = (fonte, corpo) => new TextDecoder(fonte.tipo === "planalto" ? "windows-1252" : "utf-8").decode(corpo);

for (const f of fontes) {
  if (f.tipo === "manual") continue;
  const url = f.url.replaceAll("{ano}", ano).replaceAll("{periodo}", `${inicio}-${inicio + 3}`);
  const e = (estado.fontes[f.id] ??= {});
  e.ultimaConsulta = dia;
  try {
    const { status, corpo } = await baixar(url);
    let itens;
    if (f.tipo === "existe") {
      itens = status === 200 ? [{ titulo: f.titulo, link: url }] : [];
    } else {
      if (status === 404) throw new Error("a página mudou de endereço");
      itens = extrair(f, decodificar(f, corpo), url).slice(0, f.maximo ?? 200);
      if (!itens.length) throw new Error("a página mudou de formato: nenhum item encontrado");
    }
    // Na primeira leitura de uma fonte tudo é antigo: vira ponto de partida, sem aviso.
    const primeira = !e.ultimoSucesso;
    for (const i of itens) {
      atuais.add(i.link);
      if (estado.vistos[i.link]) continue;
      estado.vistos[i.link] = dia;
      const achados = f.tipo === "existe" ? ["Imposto de Renda"] : assuntosDe(i.titulo, assuntos);
      if (!achados.length || (primeira && f.tipo !== "existe")) continue;
      // A mesma notícia pode sair em dois portais.
      if ([...novas, ...novidades].some((n) => n.titulo === i.titulo)) continue;
      novas.push({ encontradaEm: dia, fonte: f.nome, titulo: i.titulo, link: i.link, assuntos: achados });
    }
    e.ultimoSucesso = dia;
    e.itens = itens.length;
    delete e.erro;
  } catch (err) {
    e.erro = err.message;
  }
}

// Regras com conferência marcada para hoje ou antes.
const vencidas = [];
for (const arquivo of ["mei", "cpf"]) {
  const base = ler(`regras/${arquivo}.json`);
  for (const r of [...base.articles, ...base.mei2027]) if (r.reviewOn && r.reviewOn <= dia) vencidas.push({ arquivo, id: r.id, pergunta: r.question, data: r.reviewOn });
}
const chaveVencidas = vencidas.map((v) => `${v.arquivo}/${v.id}/${v.data}`).sort().join();
const avisarVencidas = vencidas.length > 0 && chaveVencidas !== estado.vencidasAvisadas;

const automaticas = fontes.filter((f) => f.tipo !== "manual");
const manuais = fontes.filter((f) => f.tipo === "manual");
const falhas = automaticas.filter((f) => estado.fontes[f.id].erro);
const resumo = `${automaticas.length - falhas.length} de ${automaticas.length} fontes automáticas foram consultadas em ${br(dia)}.`;

async function github(metodo, caminho, corpo) {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY } = process.env;
  if (!GITHUB_TOKEN) return null;
  const r = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}${caminho}`, {
    method: metodo,
    headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "lastro-regras" },
    body: corpo && JSON.stringify(corpo),
  });
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status} em ${caminho.split("?")[0]}`);
  return r.json();
}

let aberto = null;
const ligacao = (n) => (oficial(n.link) ? ` — [abrir](${n.link.replace(/[()\s]/g, encodeURIComponent)})` : "");
if (novas.length || avisarVencidas) {
  const partes = ["> Uma publicação nova **não** quer dizer que a regra mudou. Projeto de lei também não é lei. Leia na fonte antes de alterar.", ""];
  if (novas.length) {
    partes.push("## Publicações para ler", "");
    for (const n of novas) partes.push(`- [ ] **${n.assuntos.join(", ")}**: ${seguro(n.titulo)} (${n.fonte})${ligacao(n)}`);
    partes.push("");
  }
  if (avisarVencidas) {
    partes.push("## Regras marcadas para conferir", "");
    for (const v of vencidas) partes.push(`- [ ] ${v.arquivo.toUpperCase()} · \`${v.id}\`: ${seguro(v.pergunta)} (marcada para ${br(v.data)})`);
    partes.push("");
  }
  partes.push("---", resumo);
  if (falhas.length) partes.push("", "**Não consultadas hoje:** " + falhas.map((f) => `${f.nome} (${estado.fontes[f.id].erro})`).join("; ") + ".");
  partes.push("", "**Conferir à mão:** " + manuais.map((f) => `[${f.nome}](${f.url})`).join(", ") + ".");
  const titulo = novas.length ? `Novidades de ${br(dia)}: ${novas.length} para ler` : `Regras para conferir em ${br(dia)}`;
  aberto = await github("POST", "/issues", { title: titulo, body: partes.join("\n").slice(0, 60000), labels: ["aguardando revisão"] });
  novidades.unshift(...novas);
  if (avisarVencidas) estado.vencidasAvisadas = chaveVencidas;
}

const lista = (await github("GET", "/issues?state=open&labels=" + encodeURIComponent("aguardando revisão") + "&per_page=100")) ?? [];
// A lista do GitHub demora a mostrar o aviso que acabou de ser aberto.
const abertas = lista.length + (aberto && !lista.some((i) => i.number === aberto.number) ? 1 : 0);
const linha = (f) => {
  const e = estado.fontes[f.id];
  return `| ${e.erro ? "⚠️ Falhou" : "✅ Consultada"} | [${f.nome}](${f.url.replaceAll("{ano}", ano).replaceAll("{periodo}", `${inicio}-${inicio + 3}`)}) | ${e.ultimoSucesso ? br(e.ultimoSucesso) : "nunca"} | ${e.erro ?? ""} |`;
};
const versao = (a) => ler(`regras/${a}.json`);
writeFileSync(
  "PAINEL.md",
  [
    "# Painel do Lastro",
    "",
    "Atualizado pelo robô. Não edite este arquivo.",
    "",
    `- **Última consulta:** ${br(dia)}`,
    `- **Resultado:** ${resumo}`,
    `- **Aguardando revisão:** [${abertas} aviso(s) em aberto](../../issues?q=is%3Aopen+label%3A%22aguardando+revis%C3%A3o%22)`,
    `- **Regras com conferência vencida:** ${vencidas.length}`,
    `- **Regras publicadas:** MEI versão ${versao("mei").version}, CPF versão ${versao("cpf").version}`,
    "",
    "## Fontes",
    "",
    "| Situação | Fonte | Última leitura completa | Problema |",
    "|---|---|---|---|",
    ...automaticas.map(linha),
    ...manuais.map((f) => `| ✋ Conferir à mão | [${f.nome}](${f.url}) | | ${f.motivo} |`),
    "",
    "## Últimas novidades encontradas",
    "",
    ...(novidades.length ? novidades.slice(0, 30).map((n) => `- ${br(n.encontradaEm)} · ${n.assuntos.join(", ")}: ${seguro(n.titulo)}${ligacao(n)}`) : ["Nenhuma até agora."]),
    "",
  ].join("\n"),
);

// Esquece links antigos que já saíram das páginas; os que continuam lá não podem voltar como novos.
const limite = `${ano - 1}${dia.slice(4)}`;
for (const [k, v] of Object.entries(estado.vistos)) if (v < limite && !atuais.has(k)) delete estado.vistos[k];
gravar("dados/estado.json", estado);
gravar("dados/novidades.json", novidades.slice(0, 500));
console.log(resumo, `${novas.length} novidade(s).`, falhas.map((f) => `${f.id}: ${estado.fontes[f.id].erro}`).join("; "));
// Só falha a execução se nada foi lido: aí o GitHub avisa o dono por e-mail.
if (falhas.length === automaticas.length) process.exitCode = 1;
