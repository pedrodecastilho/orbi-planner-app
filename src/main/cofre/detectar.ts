// Detectar o cofre do Obsidian.
// O Obsidian guarda a lista de cofres que você já abriu em %APPDATA%\obsidian\obsidian.json.
// Esse arquivo é do Obsidian (não documentado oficialmente): aqui só LEMOS, nunca gravamos.
// Se o formato mudar ou o arquivo não existir, devolvemos lista vazia e a tela pede a pasta.

import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

export interface CofreDoObsidian {
  caminho: string
  /** O cofre que estava aberto no Obsidian quando ele foi fechado pela última vez. */
  aberto: boolean
}

/** Lê o texto do obsidian.json e devolve os cofres. Não toca em disco (por isso é fácil de testar). */
export function lerCofresDoJson(texto: string): CofreDoObsidian[] {
  let dados: unknown
  try {
    dados = JSON.parse(texto)
  } catch {
    return []
  }
  const cofres = (dados as { vaults?: Record<string, { path?: unknown; open?: unknown }> })?.vaults
  if (!cofres || typeof cofres !== 'object') return []

  const lista: CofreDoObsidian[] = []
  for (const cofre of Object.values(cofres)) {
    if (typeof cofre?.path === 'string' && cofre.path.length > 0) {
      lista.push({ caminho: cofre.path, aberto: cofre.open === true })
    }
  }
  return lista
}

/** Escolhe o melhor cofre: o que estava aberto; senão o primeiro da lista. */
export function escolherCofre(cofres: CofreDoObsidian[]): CofreDoObsidian | null {
  return cofres.find((c) => c.aberto) ?? cofres[0] ?? null
}

function ehPasta(caminho: string): boolean {
  try {
    return statSync(caminho).isDirectory()
  } catch {
    return false
  }
}

/** Procura o cofre do Obsidian no computador. `appData` é a pasta %APPDATA% do usuário. */
export function detectarCofreDoObsidian(appData: string): string | null {
  const arquivo = join(appData, 'obsidian', 'obsidian.json')
  if (!existsSync(arquivo)) return null
  const existentes = lerCofresDoJson(readFileSync(arquivo, 'utf8')).filter((c) =>
    ehPasta(c.caminho)
  )
  return escolherCofre(existentes)?.caminho ?? null
}
