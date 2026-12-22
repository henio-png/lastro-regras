// Confere as regras antes de o aplicativo poder usá-las. Qualquer erro impede a publicação.
import { readFileSync, existsSync } from "node:fs";
import { gravar, hoje, oficial, sha256, ler } from "./comum.mjs";

const PARAMETROS = {
  mei: new Set(["limite:2026", "limite:2027", "limite:2028", "limiteMes:2026", "limiteMes:2027", "das:comercio", "das:servicos", "das:ambos", "empregados:2026", "empregados:2027"]),
  cpf: new Set(["isento", "zero", "fim", "simplificado", "dependente", "idoso", "simplificadoAnual", "dependenteAnual", "instrucao"].map((n) => "irpf:" + n)),
};
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const erros = [];

for (const nome of ["mei", "cpf"]) {
  const base = JSON.parse(readFileSync(`regras/${nome}.json`, "utf8"));
  const erro = (id, m) => erros.push(`${nome}/${id}: ${m}`);
  if (base.schema !== 1) erro("arquivo", "formato desconhecido");
  if (!Number.isInteger(base.version) || base.version < 1) erro("arquivo", "versão inválida");
  const categorias = new Set(base.categories.map((c) => c.id));
  const ids = base.articles.map((a) => a.id);
  if (new Set(ids).size !== ids.length) erro("arquivo", "resposta repetida");
  for (const [id, f] of Object.entries(base.sources)) {
    if (!oficial(f.url)) erro("fonte " + id, "endereço que não é do governo");
    if (!DATA.test(f.consultedOn) || f.consultedOn > hoje()) erro("fonte " + id, "data de consulta inválida");
  }
  const itens = [...base.articles.map((a) => [a, ["id", "question", "shortAnswer", "detail", "who"]]), ...base.mei2027.map((m) => [m, ["id", "question", "answer", "whatChanged", "who", "when", "whatToDo"]])];
  for (const [r, campos] of itens) {
    for (const c of campos) if (typeof r[c] !== "string" || !r[c].trim()) erro(r.id, `falta ${c}`);
    if (!DATA.test(r.updatedOn ?? "") || r.updatedOn > hoje()) erro(r.id, "falta a data de conferência ou ela está no futuro");
    for (const c of ["reviewOn", "validFrom", "validTo"]) if (r[c] && !DATA.test(r[c])) erro(r.id, `${c} inválida`);
    if (!base.sources[r.source]) erro(r.id, "fonte desconhecida");
    for (const [, p] of JSON.stringify(r).matchAll(/\{(\w+:\w+)\}/g)) if (!PARAMETROS[nome].has(p)) erro(r.id, `parâmetro desconhecido {${p}}`);
  }
  for (const a of base.articles) {
    if (!categorias.has(a.category)) erro(a.id, "assunto desconhecido");
    if (!a.whatToDo?.length) erro(a.id, "falta o que fazer");
    if (!oficial(a.link?.url)) erro(a.id, "link que não é do governo");
  }
  for (const m of base.mei2027) if (!ids.includes(m.articleId)) erro(m.id, "resposta ligada não existe");
}

// O aplicativo só troca de versão quando o número sobe: mudar o texto e esquecer o número não chega a ninguém.
const indice = existsSync("regras/indice.json") ? ler("regras/indice.json") : { arquivos: {} };
const arquivos = {};
for (const nome of ["mei", "cpf"]) {
  const conteudo = readFileSync(`regras/${nome}.json`, "utf8").replace(/\r\n/g, "\n");
  const atual = { versao: JSON.parse(conteudo).version, sha256: sha256(conteudo) };
  const antes = indice.arquivos[nome];
  if (antes && antes.sha256 !== atual.sha256 && atual.versao <= antes.versao) erros.push(`${nome}/arquivo: o conteúdo mudou, mas "version" continua ${atual.versao}. Aumente o número.`);
  arquivos[nome] = atual;
}

if (erros.length) {
  console.error(`${erros.length} problema(s):\n- ${erros.join("\n- ")}`);
  process.exit(1);
}
if (JSON.stringify(indice.arquivos) !== JSON.stringify(arquivos)) gravar("regras/indice.json", { publicadoEm: hoje(), arquivos });
console.log("Regras conferidas:", Object.entries(arquivos).map(([n, a]) => `${n} versão ${a.versao}`).join(", "));
