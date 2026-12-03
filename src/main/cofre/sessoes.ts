// As sessões de foco no Diário, em Markdown legível no Obsidian. Só texto, sem disco.
//
// No corpo do diário, entre `<!-- orbi:sessoes -->` e `<!-- /orbi:sessoes -->`, uma linha por sessão:
//   - 09:15 a 09:40 · Relatório de faturamento · 25 min
// O que você escrever fora do bloco fica como está.

import type { TempoPorProjeto, TempoPorTarefa } from '../../shared/resumo'
import type { SessaoDeFoco } from '../pomodoro/sessoes'

export const COMECO_DAS_SESSOES = '<!-- orbi:sessoes -->'
export const FIM_DAS_SESSOES = '<!-- /orbi:sessoes -->'
export const SEM_TAREFA = 'Sem tarefa'

function hhmm(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Minutos da sessão, arredondados (no mínimo 1). */
export function minutosDaSessao(s: SessaoDeFoco): number {
  return Math.max(1, Math.round((s.fimMs - s.inicioMs) / 60_000))
}

export function linhaDaSessao(s: SessaoDeFoco): string {
  const titulo = (s.tarefa ?? SEM_TAREFA).replace(/\s+/g, ' ').trim() || SEM_TAREFA
  return `- ${hhmm(s.inicioMs)} a ${hhmm(s.fimMs)} · ${titulo} · ${minutosDaSessao(s)} min`
}

/** O diário com a linha da sessão no fim do bloco de sessões (que é criado se não existe). */
export function comMaisUmaSessao(texto: string, sessao: SessaoDeFoco): string {
  const linha = linhaDaSessao(sessao)
  const inicio = texto.indexOf(COMECO_DAS_SESSOES)
  const fim = texto.indexOf(FIM_DAS_SESSOES)
  if (inicio >= 0 && fim > inicio) {
    const antes = texto.slice(0, fim).replace(/\n*$/, '\n')
    return `${antes}${linha}\n${texto.slice(fim)}`
  }
  const separador =
    texto === '' || texto.endsWith('\n\n') ? '' : texto.endsWith('\n') ? '\n' : '\n\n'
  return `${texto}${separador}${COMECO_DAS_SESSOES}\n## Sessões\n\n${linha}\n${FIM_DAS_SESSOES}\n`
}

export interface SessaoLida {
  titulo: string
  minutos: number
}

/** As sessões escritas no bloco de um diário. Linha que não segue o formato é ignorada. */
export function lerSessoes(texto: string): SessaoLida[] {
  const inicio = texto.indexOf(COMECO_DAS_SESSOES)
  const fim = texto.indexOf(FIM_DAS_SESSOES)
  if (inicio < 0 || fim <= inicio) return []
  const sessoes: SessaoLida[] = []
  for (const linha of texto.slice(inicio, fim).split(/\r?\n/)) {
    const m = /^- \d{2}:\d{2} a \d{2}:\d{2} · (.+) · (\d+) min\s*$/.exec(linha)
    if (m) sessoes.push({ titulo: m[1], minutos: Number(m[2]) })
  }
  return sessoes
}

/** Soma por tarefa (mesmo título), da que mais tempo levou para a que menos. */
export function tempoPorTarefa(sessoes: SessaoLida[]): TempoPorTarefa[] {
  const mapa = new Map<string, TempoPorTarefa>()
  for (const s of sessoes) {
    const atual = mapa.get(s.titulo) ?? { titulo: s.titulo, minutos: 0, sessoes: 0 }
    atual.minutos += s.minutos
    atual.sessoes += 1
    mapa.set(s.titulo, atual)
  }
  return [...mapa.values()].sort(
    (a, b) => b.minutos - a.minutos || a.titulo.localeCompare(b.titulo, 'pt-BR')
  )
}

/**
 * Soma por projeto. `projetoDoTitulo` diz o projeto de cada título de tarefa; título que não está lá
 * (tarefa renomeada ou apagada depois) e tarefa sem projeto contam como "sem projeto". Se nenhuma sessão
 * é de um projeto, devolve vazio (o resumo não mostra a seção).
 */
export function tempoPorProjeto(
  sessoes: SessaoLida[],
  projetoDoTitulo: Map<string, string>
): TempoPorProjeto[] {
  const mapa = new Map<string | null, TempoPorProjeto>()
  for (const s of sessoes) {
    const projeto = projetoDoTitulo.get(s.titulo) ?? null
    const atual = mapa.get(projeto) ?? { projeto, minutos: 0, sessoes: 0 }
    atual.minutos += s.minutos
    atual.sessoes += 1
    mapa.set(projeto, atual)
  }
  const lista = [...mapa.values()]
  if (lista.every((p) => p.projeto === null)) return []
  return lista.sort(
    (a, b) =>
      Number(a.projeto === null) - Number(b.projeto === null) ||
      b.minutos - a.minutos ||
      (a.projeto ?? '').localeCompare(b.projeto ?? '', 'pt-BR')
  )
}
