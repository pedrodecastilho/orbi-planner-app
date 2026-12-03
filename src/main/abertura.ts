// A primeira abertura do dia: quando você abre o Orbi pela primeira vez no dia (checa mensagens, planeja),
// ele abre na Rotina da manhã. O dia da última abertura fica num arquivo da pasta de dados do app
// (abertura.json), fora do cofre.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** O dia (AAAA-MM-DD) da última abertura, ou null se o arquivo não existe ou está estranho. */
export function lerDiaDaUltimaAbertura(pastaDeDados: string): string | null {
  const arquivo = join(pastaDeDados, 'abertura.json')
  if (!existsSync(arquivo)) return null
  try {
    const lido = JSON.parse(readFileSync(arquivo, 'utf8')) as { dia?: unknown } | null
    return typeof lido?.dia === 'string' ? lido.dia : null
  } catch {
    return null
  }
}

/**
 * Esta é a primeira abertura de `hoje`? Se for, anota o dia (as próximas respondem não). Se não der
 * para gravar, responde não: melhor não abrir na rotina do que abrir toda vez.
 */
export function ehAPrimeiraAberturaDoDia(pastaDeDados: string, hoje: string): boolean {
  if (lerDiaDaUltimaAbertura(pastaDeDados) === hoje) return false
  try {
    mkdirSync(pastaDeDados, { recursive: true })
    writeFileSync(join(pastaDeDados, 'abertura.json'), JSON.stringify({ dia: hoje }), 'utf8')
    return true
  } catch {
    return false
  }
}
