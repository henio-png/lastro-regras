import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

export const ler = (f, padrao) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : padrao);
export const gravar = (f, v) => writeFileSync(f, JSON.stringify(v, null, 1) + "\n");
export const sha256 = (t) => createHash("sha256").update(t).digest("hex");
export const semAcento = (t) => t.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase();

/** Data em Brasília, AAAA-MM-DD. */
export const hoje = (d = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(d);
export const br = (iso) => iso.split("-").reverse().join("/");

/** Só endereço do governo, por conexão segura. */
export function oficial(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "gov.br" || u.hostname.endsWith(".gov.br"));
  } catch {
    return false;
  }
}

const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ordm: "º", ordf: "ª" };
/** HTML para texto simples de uma linha. */
export const texto = (html) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(\w+);/g, (m, n) => ENTIDADES[n] ?? m)
    .replace(/\s+/g, " ")
    .trim();

/** Títulos vêm de fora: nada neles pode virar link, menção, HTML ou formatação no painel. */
export const seguro = (t) => t.replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, " ").replace(/[\\`*_{}[\]()<>#|~!@]/g, (c) => `&#${c.codePointAt(0)};`).slice(0, 400);
