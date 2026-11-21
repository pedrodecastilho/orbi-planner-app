// O Diário do dia: Orbi/Diario/AAAA-MM-DD.md. Nesta etapa só guarda quantas vezes cada lembrete foi
// marcado como Feito (campo `lembretes_feitos`, uma linha). O resumo do dia e a lista de tarefas
// entram na fatia 6, que acrescenta ao mesmo arquivo sem apagar isto.
//
// Mexe só no campo `lembretes_feitos` (ver campos.ts); o resto da nota fica como está.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import { definirCamposNoTexto } from './campos'
import { dataComTracos } from './datas'
import { NOME_DA_PASTA, cofreEstaPronto } from './estrutura'
import { separarFrontmatter } from './tarefas'

export const PASTA_DO_DIARIO = 'Diario'

export function caminhoDoDiario(pastaDoCofre: string, dia: string): string {
  return join(pastaDoCofre, NOME_DA_PASTA, PASTA_DO_DIARIO, `${dia}.md`)
}

/** O mapa "lembrete -> quantas vezes" que está no texto de um diário. Valor ruim é ignorado. */
export function lerLembretesFeitos(texto: string): Record<string, number> {
  const bloco = separarFrontmatter(texto)
  if (bloco === null) return {}
  try {
    const campos: unknown = parse(bloco)
    const mapa = (campos as Record<string, unknown> | null)?.['lembretes_feitos']
    if (!mapa || typeof mapa !== 'object' || Array.isArray(mapa)) return {}
    const feitos: Record<string, number> = {}
    for (const [titulo, vezes] of Object.entries(mapa)) {
      const n = Number(vezes)
      if (Number.isInteger(n) && n > 0) feitos[titulo] = n
    }
    return feitos
  } catch {
    return {}
  }
}

/** O texto do diário com mais um Feito para `titulo`. Não mexe em disco (por isso é fácil de testar). */
export function comMaisUmFeito(texto: string | null, dia: string, titulo: string): string {
  const base = texto ?? ['---', `data: ${dia}`, '---', ''].join('\n')
  const feitos = lerLembretesFeitos(base)
  feitos[titulo] = (feitos[titulo] ?? 0) + 1
  // JSON numa linha só é YAML válido e cabe no campo de uma linha.
  return definirCamposNoTexto(base, [['lembretes_feitos', JSON.stringify(feitos)]]).texto
}

/** Registra um "Feito" no diário de hoje. Devolve se gravou. */
export function registrarLembreteFeito(
  pastaDoCofre: string,
  titulo: string,
  agora = new Date()
): boolean {
  if (!cofreEstaPronto(pastaDoCofre)) return false
  const dia = dataComTracos(agora)
  const arquivo = caminhoDoDiario(pastaDoCofre, dia)
  try {
    mkdirSync(join(pastaDoCofre, NOME_DA_PASTA, PASTA_DO_DIARIO), { recursive: true })
    const atual = existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : null
    writeFileSync(arquivo, comMaisUmFeito(atual, dia, titulo), 'utf8')
    return true
  } catch {
    return false
  }
}
