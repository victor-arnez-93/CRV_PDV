// Gera base-crv-pdv.md a partir de conhecimento.mjs, para leitura e revisão.
// Não edite o .md à mão: mude o conhecimento e rode `npm run guia`.
import { writeFileSync } from "node:fs";
import { artigos, ausentes } from "./conhecimento.mjs";

const bloco = item => [
  "### " + item.pergunta, "", item.texto,
  ...(item.seNaoAparece ? ["", "Se não aparecer: " + item.seNaoAparece] : []),
  ...(item.seguimento || []).filter(passo => passo.texto).map(passo => "\nContinuação: " + passo.texto)
].join("\n");

export const guia = [
  "# O que o Assistente CRV PDV sabe",
  "", "Arquivo gerado por `npm run guia` a partir de `conhecimento.mjs`. O operador só recebe os textos abaixo.",
  "", "## O que o sistema faz", "", artigos.map(bloco).join("\n\n"),
  "", "## O que o sistema ainda não faz", "", ausentes.map(bloco).join("\n\n"), ""
].join("\n");

if (process.argv[1]?.endsWith("gerar-guia.mjs")) writeFileSync(new URL("./base-crv-pdv.md", import.meta.url), guia);
