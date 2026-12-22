import test from "node:test";
import assert from "node:assert/strict";
import { extrair, assuntosDe } from "./extrair.mjs";
import { oficial, seguro, ler } from "./comum.mjs";

const { assuntos } = ler("robo/assuntos.json");

test("rss: título com acento e só link do governo", () => {
  const xml = `<rdf><item rdf:about="x"><title>Receita &amp; MEI: atenção</title><link>https://www.gov.br/a</link></item><item><title>Golpe com título comprido</title><link>https://gov.br.golpe.com/a</link></item></rdf>`;
  assert.deepEqual(extrair({ tipo: "rss" }, xml), [{ titulo: "Receita & MEI: atenção", link: "https://www.gov.br/a" }]);
});

test("planalto: junta o número da norma com a ementa", () => {
  const html = `<tr><td><a href="lcp242.htm">Lei Complementar nº 242</a><br>DOU</td><td>Altera a Lei do Simples Nacional.</td></tr><tr><td><a href="../inicio.htm">Página inicial do site</a></td></tr>`;
  const [i, ...resto] = extrair({ tipo: "planalto", padrao: "/lcp\\d+\\.htm$" }, html, "https://www.planalto.gov.br/ccivil_03/leis/lcp/quadro_lcp.htm");
  assert.equal(i.link, "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp242.htm");
  assert.match(i.titulo, /242.*Simples Nacional/);
  assert.equal(resto.length, 0);
});

test("assuntos por palavra inteira", () => {
  assert.deepEqual(assuntosDe("MEI: prazo da DASN-SIMEI", assuntos), ["MEI"]);
  assert.deepEqual(assuntosDe("Receita apreende drogas no meio da pista", assuntos), []);
  assert.deepEqual(assuntosDe("Dispõe sobre o valor do salário mínimo", assuntos), ["Salário mínimo e INSS"]);
  assert.deepEqual(assuntosDe("Estima a receita e fixa a despesa da União", assuntos), ["Orçamento de 2027"]);
});

test("título de fora não vira link, menção nem HTML", () => {
  const s = seguro("[clique](http://x) @fulano <img src=x> `a` | b");
  assert.doesNotMatch(s, /[[\]()<>@`|]/);
});

test("endereço oficial", () => {
  assert.ok(oficial("https://www.gov.br/mei"));
  for (const u of ["http://www.gov.br", "https://gov.br.golpe.com", "https://meugov.br", "x", undefined]) assert.ok(!oficial(u));
});
