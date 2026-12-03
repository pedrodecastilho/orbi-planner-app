// O resumo do dia: junta o que as tarefas e o Diário dizem sobre um dia.
//
// "Voltas fechadas" são as tarefas concluídas NAQUELE dia, e quem diz o dia é o campo `concluida_em`
// que o Orbi grava ao concluir. Tarefa concluída à mão no Obsidian não tem esse campo: vale o dia em
// que o arquivo foi modificado pela última vez, sem hora (o Obsidian não registra quando foi marcada).

import { existsSync, readFileSync, statSync } from 'node:fs'
import { parse } from 'yaml'
import type { ResumoDoDia, TarefaConcluida } from '../../shared/resumo'
import { caminhoCompleto } from './caminhos'
import { dataComTracos } from './datas'
import { caminhoDoDiario, lerFocoDoDiario, lerLembretesFeitos, lerTemposDoDiario } from './diario'
import { lerSessoes, tempoPorProjeto, tempoPorTarefa } from './sessoes'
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

/** O dia (AAAA-MM-DD, hora local) em que o arquivo foi modificado pela última vez; null se não der para ler. */
export function diaDoArquivo(caminho: string): string | null {
  try {
    return dataComTracos(statSync(caminho).mtime)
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
      const caminho = caminhoCompleto(pastaDoCofre, t.arquivo)
      let quando: string | null
      try {
        quando = lerConcluidaEm(readFileSync(caminho, 'utf8'))
      } catch {
        quando = null
      }
      if (quando !== null) {
        if (quando.startsWith(dia)) {
          concluidas.push({ titulo: t.titulo, arquivo: t.arquivo, hora: quando.slice(11) })
        }
      } else if (diaDoArquivo(caminho) === dia) {
        // Concluída fora do Orbi (no Obsidian): vale o dia do arquivo, sem hora.
        concluidas.push({ titulo: t.titulo, arquivo: t.arquivo, hora: '' })
      }
    } else if (t.adiadaAte !== null && t.adiadaAte > dia) {
      adiadas++
    }
  }
  // Sem hora (concluída no Obsidian) fica depois das que têm.
  concluidas.sort(
    (a, b) =>
      Number(a.hora === '') - Number(b.hora === '') ||
      a.hora.localeCompare(b.hora) ||
      a.titulo.localeCompare(b.titulo, 'pt-BR')
  )

  const arquivo = caminhoDoDiario(pastaDoCofre, dia)
  let diario: string
  try {
    diario = existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : ''
  } catch {
    diario = ''
  }
  const { pomodoros, focoMinutos } = lerFocoDoDiario(diario)
  const sessoes = lerSessoes(diario)
  // O diário guarda só o título da tarefa: o projeto vem da tarefa como está hoje no cofre.
  const projetoDoTitulo = new Map<string, string>()
  for (const t of tarefas) {
    if (t.projeto !== null && !projetoDoTitulo.has(t.titulo))
      projetoDoTitulo.set(t.titulo, t.projeto)
  }
  const tempos = lerTemposDoDiario(diario)
  return {
    dia,
    concluidas,
    adiadas,
    pomodoros,
    focoMinutos,
    ...tempos,
    tempoPorTarefa: tempoPorTarefa(sessoes),
    tempoPorProjeto: tempoPorProjeto(sessoes, projetoDoTitulo),
    lembretes: lerLembretesFeitos(diario)
  }
}
