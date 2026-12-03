// Projetos: cada projeto é uma nota em Orbi/Projetos/<Nome>.md, com o frontmatter
//
//   ---
//   status: ativo        (ativo | arquivado)
//   ---
//
// O nome do projeto é o nome do arquivo (sem .md). A tarefa aponta para ele com o campo
// `projeto: "[[Nome]]"`. Aqui só LEMOS; criar, renomear e arquivar chegam na tela de Projetos.
// Somos tolerantes: sem `status` (ou com um valor estranho) o projeto conta como ativo.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import type { Projeto, StatusDoProjeto } from '../../shared/tipos'
import { NOME_DA_PASTA } from './estrutura'
import { separarFrontmatter } from './tarefas'

export const PASTA_DE_PROJETOS = 'Projetos'

/** A pasta completa dos projetos: <cofre>/Orbi/Projetos. */
export function pastaDosProjetos(pastaDoCofre: string): string {
  return join(pastaDoCofre, NOME_DA_PASTA, PASTA_DE_PROJETOS)
}

/** Lê o `status` do texto da nota de projeto. Qualquer coisa que não seja "arquivado" é ativo. */
export function lerStatusDoProjeto(texto: string): StatusDoProjeto {
  const bloco = separarFrontmatter(texto)
  if (bloco === null) return 'ativo'
  try {
    const lido: unknown = parse(bloco)
    if (lido && typeof lido === 'object' && !Array.isArray(lido)) {
      const status = String((lido as Record<string, unknown>)['status'] ?? '')
        .trim()
        .toLowerCase()
      if (status === 'arquivado') return 'arquivado'
    }
  } catch {
    // frontmatter quebrado: trata como ativo
  }
  return 'ativo'
}

/** Todos os projetos do cofre, em ordem alfabética. Pasta ausente ou nota ilegível não derrubam nada. */
export function lerProjetos(pastaDoCofre: string): Projeto[] {
  const pasta = pastaDosProjetos(pastaDoCofre)
  if (!existsSync(pasta)) return []
  const projetos: Projeto[] = []
  let nomes: string[]
  try {
    nomes = readdirSync(pasta)
  } catch {
    return []
  }
  for (const arquivo of nomes) {
    if (!arquivo.toLowerCase().endsWith('.md')) continue
    const nome = arquivo.slice(0, -3).trim()
    if (nome === '') continue
    try {
      const texto = readFileSync(join(pasta, arquivo), 'utf8')
      projetos.push({ nome, status: lerStatusDoProjeto(texto) })
    } catch {
      continue
    }
  }
  return projetos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** Só os ativos (são os que o campo Projeto da tarefa oferece). */
export function lerProjetosAtivos(pastaDoCofre: string): Projeto[] {
  return lerProjetos(pastaDoCofre).filter((p) => p.status === 'ativo')
}

/** O nome do projeto como vai para a tarefa: sem colchetes, barras e aspas, que quebrariam o link. */
export function nomeDeProjetoValido(nome: unknown): nome is string {
  return (
    typeof nome === 'string' &&
    nome.trim() === nome &&
    nome.length > 0 &&
    nome.length <= 100 &&
    !/[\\/:*?"<>|#^[\]|]/.test(nome) &&
    [...nome].every((c) => c.charCodeAt(0) >= 32)
  )
}

/** O valor gravado no campo `projeto` da tarefa: `"[[Nome]]"`. */
export function valorDoCampoProjeto(nome: string): string {
  return `"[[${nome}]]"`
}
