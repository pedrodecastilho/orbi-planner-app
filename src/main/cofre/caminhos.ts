// Onde ficam as notas de tarefa dentro do cofre.
//
//   Orbi/Tarefas/   as tarefas que você captura ou cria
//   Orbi/Rotinas/   as notas geradas pela rotina (Rotina.md)
//   Orbi/AMS/Chamados/   os chamados AMS (com SLA)
//
// O campo `arquivo` de uma tarefa identifica a nota: "Ligar para o cliente.md" para uma tarefa de
// Tarefas/, "Rotinas/Ler e-mails.md" para uma da rotina e "Chamados/INC-4821 Erro.md" para um chamado. Assim dois arquivos com o mesmo nome em
// pastas diferentes nunca se confundem.

import { basename, join } from 'node:path'
import { NOME_DA_PASTA } from './estrutura'

export const PASTA_DE_TAREFAS = 'Tarefas'
export const PASTA_DE_ROTINAS = 'Rotinas'
export const PASTA_DE_CHAMADOS = 'Chamados'

const PREFIXO_DAS_ROTINAS = `${PASTA_DE_ROTINAS}/`
const PREFIXO_DOS_CHAMADOS = `${PASTA_DE_CHAMADOS}/`

/** A nota é da rotina (fica em Orbi/Rotinas/)? */
export function ehDeRotina(arquivo: string): boolean {
  return arquivo.startsWith(PREFIXO_DAS_ROTINAS)
}

/** A nota é um chamado AMS (fica em Orbi/AMS/Chamados/)? */
export function ehDeChamado(arquivo: string): boolean {
  return arquivo.startsWith(PREFIXO_DOS_CHAMADOS)
}

/** "Rotinas/Ler e-mails.md" vira "Ler e-mails.md"; "Chamados/INC-1.md" vira "INC-1.md". */
export function nomeSimples(arquivo: string): string {
  if (ehDeRotina(arquivo)) return arquivo.slice(PREFIXO_DAS_ROTINAS.length)
  if (ehDeChamado(arquivo)) return arquivo.slice(PREFIXO_DOS_CHAMADOS.length)
  return arquivo
}

/** O `arquivo` de um chamado: "INC-1.md" vira "Chamados/INC-1.md". */
export function arquivoDeChamado(nome: string): string {
  return `${PREFIXO_DOS_CHAMADOS}${nome}`
}

/** Um novo nome de nota na mesma pasta de `arquivo` (Tarefas/, Rotinas/ ou Chamados/). */
export function novoNomeNaMesmaPasta(arquivo: string, nome: string): string {
  if (ehDeChamado(arquivo)) return arquivoDeChamado(nome)
  return arquivoNaPasta(nome, ehDeRotina(arquivo))
}

/** O inverso de nomeSimples: junta o prefixo da pasta da rotina, se for o caso. */
export function arquivoNaPasta(nome: string, deRotina: boolean): string {
  return deRotina ? `${PREFIXO_DAS_ROTINAS}${nome}` : nome
}

/**
 * O nome vem da tela ("de fora"): só aceitamos um nome de nota .md simples, de Tarefas/, de
 * Rotinas/ ou de Chamados/, sem outras pastas e sem tentar sair delas.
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

/** A pasta dos chamados AMS (Orbi/AMS/Chamados/). */
export function pastaDosChamados(pastaDoCofre: string): string {
  return join(pastaDoCofre, NOME_DA_PASTA, 'AMS', PASTA_DE_CHAMADOS)
}

/** O caminho completo da nota. Chame só com nome já conferido por nomeDeNotaValido. */
export function caminhoCompleto(pastaDoCofre: string, arquivo: string): string {
  const pasta = ehDeChamado(arquivo)
    ? pastaDosChamados(pastaDoCofre)
    : pastaDasNotas(pastaDoCofre, ehDeRotina(arquivo))
  return join(pasta, nomeSimples(arquivo))
}
