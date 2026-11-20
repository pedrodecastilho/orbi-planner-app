// Onde ficam as notas de tarefa dentro do cofre.
//
//   Orbi/Tarefas/   as tarefas que você captura ou cria
//   Orbi/Rotinas/   as notas geradas pela rotina (Rotina.md)
//
// O campo `arquivo` de uma tarefa identifica a nota: "Ligar para o cliente.md" para uma tarefa de
// Tarefas/, e "Rotinas/Ler e-mails.md" para uma da rotina. Assim dois arquivos com o mesmo nome em
// pastas diferentes nunca se confundem.

import { basename, join } from 'node:path'
import { NOME_DA_PASTA } from './estrutura'

export const PASTA_DE_TAREFAS = 'Tarefas'
export const PASTA_DE_ROTINAS = 'Rotinas'

const PREFIXO_DAS_ROTINAS = `${PASTA_DE_ROTINAS}/`

/** A nota é da rotina (fica em Orbi/Rotinas/)? */
export function ehDeRotina(arquivo: string): boolean {
  return arquivo.startsWith(PREFIXO_DAS_ROTINAS)
}

/** "Rotinas/Ler e-mails.md" vira "Ler e-mails.md". */
export function nomeSimples(arquivo: string): string {
  return ehDeRotina(arquivo) ? arquivo.slice(PREFIXO_DAS_ROTINAS.length) : arquivo
}

/** O inverso de nomeSimples: junta o prefixo da pasta da rotina, se for o caso. */
export function arquivoNaPasta(nome: string, deRotina: boolean): string {
  return deRotina ? `${PREFIXO_DAS_ROTINAS}${nome}` : nome
}

/**
 * O nome vem da tela ("de fora"): só aceitamos um nome de nota .md simples, de Tarefas/ ou de
 * Rotinas/, sem outras pastas e sem tentar sair delas.
 */
export function nomeDeNotaValido(arquivo: unknown): arquivo is string {
  if (typeof arquivo !== 'string' || arquivo.length === 0) return false
  const nome = nomeSimples(arquivo)
  return (
    nome.length > 0 &&
    nome === basename(nome) &&
    !nome.includes('/') &&
    !nome.includes('..') &&
    nome.toLowerCase().endsWith('.md')
  )
}

/** A pasta (completa) que guarda esse tipo de nota. */
export function pastaDasNotas(pastaDoCofre: string, deRotina: boolean): string {
  return join(pastaDoCofre, NOME_DA_PASTA, deRotina ? PASTA_DE_ROTINAS : PASTA_DE_TAREFAS)
}

/** O caminho completo da nota. Chame só com nome já conferido por nomeDeNotaValido. */
export function caminhoCompleto(pastaDoCofre: string, arquivo: string): string {
  return join(pastaDasNotas(pastaDoCofre, ehDeRotina(arquivo)), nomeSimples(arquivo))
}
