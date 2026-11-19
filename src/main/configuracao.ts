// Memória do app: qual cofre o Orbi usa. Fica num arquivo da pasta de dados do app
// (%APPDATA%\orbi-planner-app\orbi.json), fora do cofre. As tarefas ficam no cofre; isto é só um ponteiro.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

interface Memoria {
  cofre?: string
}

export function lerCofreEscolhido(pastaDeDados: string): string | null {
  const arquivo = join(pastaDeDados, 'orbi.json')
  if (!existsSync(arquivo)) return null
  try {
    const memoria = JSON.parse(readFileSync(arquivo, 'utf8')) as Memoria
    return typeof memoria.cofre === 'string' ? memoria.cofre : null
  } catch {
    return null
  }
}

export function gravarCofreEscolhido(pastaDeDados: string, cofre: string): void {
  const memoria: Memoria = { cofre }
  mkdirSync(pastaDeDados, { recursive: true })
  writeFileSync(join(pastaDeDados, 'orbi.json'), JSON.stringify(memoria, null, 2), 'utf8')
}
