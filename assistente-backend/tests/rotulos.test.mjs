// Confere se cada botão, tela ou campo citado entre ** existe de verdade no sistema.
// Falhou? A tela mudou de nome e a resposta indicada precisa ser atualizada.
// Para conferir outra cópia do projeto: CRV_RAIZ=/caminho npm test
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { artigos, ausentes, iniciais, ondeConferir } from "../conhecimento.mjs";

const raiz = process.env.CRV_RAIZ || fileURLToPath(new URL("../../", import.meta.url));
const arquivos = [
  ...readdirSync(raiz).filter(nome => nome.endsWith(".html")).map(nome => join(raiz, nome)),
  ...["js", "js/core"].flatMap(pasta => readdirSync(join(raiz, pasta)).filter(nome => nome.endsWith(".js")).map(nome => join(raiz, pasta, nome)))
].filter(caminho => !/js[\\/]core[\\/]assistente\.js$/.test(caminho));
const limpar = texto => texto.replace(/\\u([0-9a-f]{4})/gi, (_, codigo) => String.fromCharCode(parseInt(codigo, 16)))
  .replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&larr;/g, "←").replace(/&rarr;/g, "→").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").toLowerCase();
const fontes = arquivos.map(caminho => readFileSync(caminho, "utf8"));
const telas = fontes.map(texto => limpar(texto) + " " + texto.replace(/\s+/g, " ").toLowerCase()).join("\n");
const existe = rotulo => rotulo === "Falar com suporte CRV" || telas.includes(rotulo.replace(/\s+/g, " ").toLowerCase());

const textos = [...artigos, ...ausentes].flatMap(item => [item.texto, item.seNaoAparece, ...(item.seguimento || []).map(passo => passo.texto)]
  .filter(Boolean).map(texto => [item.id, texto]))
  .concat(ondeConferir.map(([, texto]) => ["ondeConferir", texto]));

test("todo rótulo citado existe nas telas do sistema", () => {
  const faltando = [];
  for (const [id, texto] of textos) {
    for (const [, trecho] of texto.matchAll(/\*\*([^*]+)\*\*/g)) {
      if (existe(trecho)) continue;
      for (const parte of trecho.split("→").map(valor => valor.trim()).filter(Boolean)) {
        if (!existe(parte)) faltando.push(id + ": " + parte);
      }
    }
  }
  assert.deepEqual([...new Set(faltando)], []);
});

test("ligações entre artigos apontam para artigos existentes", () => {
  const todos = [...artigos, ...ausentes];
  const ids = todos.map(item => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const item of todos) {
    assert.ok(item.pergunta && item.texto && item.direto?.length, item.id);
    for (const id of [...(item.relacionados || []), ...(item.seguimento || []).map(passo => passo.id).filter(Boolean)]) assert.ok(ids.includes(id), item.id + " → " + id);
  }
  for (const id of Object.values(iniciais).flat()) assert.ok(ids.includes(id), id);
});

test("sugestões iniciais da janela são as mesmas do conhecimento", () => {
  const janela = readFileSync(fileURLToPath(new URL("../../js/core/assistente.js", import.meta.url)), "utf8");
  for (const id of Object.values(iniciais).flat()) {
    const { pergunta } = [...artigos, ...ausentes].find(item => item.id === id);
    assert.ok(janela.includes(JSON.stringify(pergunta)), pergunta);
  }
});

test("a resposta sobre instalar acompanha a versão instalável", () => {
  const instalavel = fontes.some(texto => /rel=["']?manifest/.test(texto)) || existsSync(join(raiz, "manifest.webmanifest")) || existsSync(join(raiz, "manifest.json"));
  const { texto } = artigos.find(item => item.id === "instalar");
  assert.equal(/adicionar|instalar (?:o )?(?:app|aplicativo|sistema)/i.test(texto), instalavel,
    instalavel ? "O sistema já pode ser instalado: atualize o artigo instalar." : "O artigo instalar promete algo que o sistema não tem.");
});

test("textos seguem o padrão: sem travessão solto, sem prazo prometido e sem telas que não existem", () => {
  for (const [id, texto] of textos) {
    assert.doesNotMatch(texto.replace(/\*\*[^*]+\*\*/g, ""), /—/, id);
    assert.doesNotMatch(texto, /em breve|próxima versão|semana que vem/i, id);
    assert.ok(texto.length <= 1400, id + " tem " + texto.length);
  }
});
