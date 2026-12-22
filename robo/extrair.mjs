import { texto, oficial, semAcento } from "./comum.mjs";

/** Cada tipo devolve [{titulo, link}]. Lista vazia é tratada como erro por quem chama. */
export function extrair(fonte, corpo, base) {
  if (fonte.tipo === "rss") return rss(corpo);
  if (fonte.tipo === "links") return links(corpo, base, new RegExp(fonte.padrao, "i"));
  if (fonte.tipo === "planalto") return planalto(corpo, base, new RegExp(fonte.padrao, "i"));
  throw new Error("tipo desconhecido: " + fonte.tipo);
}

const limpo = (itens) => {
  const porLink = new Map();
  for (const i of itens) if (i.titulo.length >= 12 && oficial(i.link) && !porLink.has(i.link)) porLink.set(i.link, i);
  return [...porLink.values()];
};

function rss(xml) {
  const blocos = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/g) ?? [];
  return limpo(
    blocos.map((b) => ({
      titulo: texto(texto((b.match(/<title[^>]*>([\s\S]*?)<\/title>/) ?? [, ""])[1].replace(/<!\[CDATA\[|\]\]>/g, ""))),
      link: texto((b.match(/<link[^>]*>([^<]+)<\/link>/) ?? b.match(/<link[^>]*href="([^"]+)"/) ?? [, ""])[1]),
    })),
  );
}

const absoluto = (href, base) => {
  try {
    const u = new URL(texto(href), base);
    if (u.protocol === "http:") u.protocol = "https:";
    u.hash = "";
    return u.href;
  } catch {
    return "";
  }
};

function links(html, base, padrao) {
  const itens = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({ titulo: texto(m[2]), link: absoluto(m[1], base) }));
  return limpo(itens.filter((i) => padrao.test(i.link)));
}

/** Quadros do Planalto: o número da norma numa célula e a ementa na seguinte. */
function planalto(html, base, padrao) {
  const itens = [];
  for (const linha of html.split(/<tr\b/i).slice(1)) {
    const a = linha.match(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!a) continue;
    const link = absoluto(a[1], base);
    if (!padrao.test(link)) continue;
    const ementa = texto(linha.split(/<td\b[^>]*>/i).slice(2).join(" "));
    itens.push({ titulo: `${texto(a[2])}: ${ementa}`.slice(0, 700), link });
  }
  return limpo(itens);
}

/** Assuntos do Lastro que aparecem no título, por palavra inteira. */
export function assuntosDe(titulo, assuntos) {
  const t = ` ${semAcento(titulo).replace(/[^a-z0-9-]+/g, " ")} `;
  return assuntos.filter((a) => a.palavras.some((p) => t.includes(` ${p} `))).map((a) => a.nome);
}
