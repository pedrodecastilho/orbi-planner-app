// Textos da tarefa na tela. Fica separado dos componentes para ser testado sem abrir o app.

import type { Tarefa } from '../../shared/tipos'

function dataLocal(quando: Date): string {
  const dois = (n: number): string => String(n).padStart(2, '0')
  return `${quando.getFullYear()}-${dois(quando.getMonth() + 1)}-${dois(quando.getDate())}`
}

export interface EtiquetaDePrazo {
  texto: string
  /** Prazo já passou: a etiqueta fica vermelha (a única coisa vermelha do app). */
  vencido: boolean
}

/** "Prazo: hoje", "Prazo: amanhã", "Prazo: ontem" ou "Prazo: 18/11"; null se não há prazo. */
export function descreverPrazo(prazo: string | null, agora: Date): EtiquetaDePrazo | null {
  if (!prazo) return null

  const amanha = new Date(agora)
  amanha.setDate(amanha.getDate() + 1)
  const ontem = new Date(agora)
  ontem.setDate(ontem.getDate() - 1)

  const hoje = dataLocal(agora)
  const vencido = prazo < hoje
  if (prazo === hoje) return { texto: 'Prazo: hoje', vencido }
  if (prazo === dataLocal(amanha)) return { texto: 'Prazo: amanhã', vencido }
  if (prazo === dataLocal(ontem)) return { texto: 'Prazo: ontem', vencido }
  const [, mes, dia] = prazo.split('-')
  return { texto: `Prazo: ${dia}/${mes}`, vencido }
}

/**
 * Linha de contexto: "Rotina · 2 de 4" para um item da rotina do dia; senão o projeto da tarefa,
 * ou só "Agora". (A caixa alta vem do estilo.)
 */
export function linhaDeContexto(
  tarefa: Tarefa,
  rotina: { posicao: number; total: number } | null = null
): string {
  if (rotina) return `Rotina · ${rotina.posicao} de ${rotina.total}`
  // Projeto e cliente do chamado, quando houver: "Agora · AMS · ACME".
  return ['Agora', tarefa.projeto, tarefa.chamado?.cliente].filter(Boolean).join(' · ')
}

/** "2 de 4 pomodoros" (feitos de estimados); null se a tarefa não tem estimativa. */
export function descreverEstimativa(tarefa: Tarefa): string | null {
  if (tarefa.estimativa === null) return null
  return `${tarefa.pomodoros} de ${tarefa.estimativa} ${tarefa.estimativa === 1 ? 'pomodoro' : 'pomodoros'}`
}
