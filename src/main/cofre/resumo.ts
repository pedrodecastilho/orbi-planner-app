// O resumo do dia: junta o que as tarefas e o Diário dizem sobre um dia.
//
// "Voltas fechadas" são as tarefas concluídas NAQUELE dia, e quem diz o dia é o campo `concluida_em`
// que o Orbi grava ao concluir. Tarefa concluída à mão no Obsidian não tem esse campo e fica de fora.

import { existsSync, readFileSync } from 'node:fs'
import { parse } from 'yaml'
import type { ResumoDoDia, TarefaConcluida } from '../../shared/resumo'
import { caminhoCompleto } from './caminhos'
import { caminhoDoDiario, lerFocoDoDiario, lerLembretesFeitos } from './diario'
import { lerSessoes, tempoPorTarefa } from './sessoes'
import { separarFrontmatter, lerTarefas } from './tarefas'

/** Lê `concluida_em` (AAAA-MM-DDTHH:MM) do texto de uma nota; null se não tem ou está estranho. */
export function lerConcluidaEm(texto: string): string | null {
  const bloco = separarFrontmatter(texto)
  if (bloco === null) return null
  try {
    const campos: unknown = parse(bloco)
    const valor = (campos as Record<string, unknown> | null)?.['concluida_em']
    const m =
      typeof valor === 'string' ? /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(valor.trim()) : null
    return m ? `${m[1]}T${m[2]}` : null
  } catch {
    return null
  }
}

export function calcularResumo(pastaDoCofre: string, dia: string): ResumoDoDia {
  const { tarefas } = lerTarefas(pastaDoCofre)
  const concluidas: TarefaConcluida[] = []
  let adiadas = 0

  for (const t of tarefas) {
    if (t.status === 'concluida') {
      let quando: string | null
      try {
        quando = lerConcluidaEm(readFileSync(caminhoCompleto(pastaDoCofre, t.arquivo), 'utf8'))
      } catch {
        quando = null
      }
      if (quando?.startsWith(dia)) {
        concluidas.push({ titulo: t.titulo, arquivo: t.arquivo, hora: quando.slice(11) })
      }
    } else if (t.adiadaAte !== null && t.adiadaAte > dia) {
      adiadas++
    }
  }
  concluidas.sort(
    (a, b) => a.hora.localeCompare(b.hora) || a.titulo.localeCompare(b.titulo, 'pt-BR')
  )

  const arquivo = caminhoDoDiario(pastaDoCofre, dia)
  let diario: string
  try {
    diario = existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : ''
  } catch {
    diario = ''
  }
  const { pomodoros, focoMinutos } = lerFocoDoDiario(diario)
  return {
    dia,
    concluidas,
    adiadas,
    pomodoros,
    focoMinutos,
    tempoPorTarefa: tempoPorTarefa(lerSessoes(diario)),
    lembretes: lerLembretesFeitos(diario)
  }
}
