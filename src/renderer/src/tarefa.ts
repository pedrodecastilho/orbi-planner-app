// Textos da tarefa na tela. Fica separado dos componentes para ser testado sem abrir o app.

import type { FilaDeFoco, Tarefa } from '../../shared/tipos'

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
  rotina: { posicao: number; total: number } | null = null,
  /** Se a tarefa é atividade de um chamado: o chamado dela (cliente e ID entram na linha). */
  atividade: FilaDeFoco['atividade'] = null
): string {
  if (rotina) return `Rotina · ${rotina.posicao} de ${rotina.total}`
  if (atividade) {
    return ['Agora', tarefa.projeto, atividade.chamado.cliente, atividade.chamado.id]
      .filter(Boolean)
      .join(' · ')
  }
  // Projeto e cliente do chamado, quando houver: "Agora · AMS · ACME".
  return ['Agora', tarefa.projeto, tarefa.chamado?.cliente].filter(Boolean).join(' · ')
}

export interface EtiquetaDeHora {
  texto: string
  /** A hora já chegou e o item ainda não foi feito: a etiqueta fica âmbar. */
  atrasado: boolean
}

/** "às 9:00" antes da hora; "desde 9:00" (âmbar) depois dela. null se o item não tem hora. */
export function descreverHoraDaRotina(hora: string | null, agora: Date): EtiquetaDeHora | null {
  const m = hora === null ? null : /^(\d{1,2}):(\d{2})$/.exec(hora)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  const texto = `${h}:${m[2]}`
  const atrasado = agora.getHours() * 60 + agora.getMinutes() >= h * 60 + min
  return { texto: atrasado ? `desde ${texto}` : `às ${texto}`, atrasado }
}

/** Minutos de foco para `pomodoros` pomodoros seguidos: cada um dura o foco, com pausa curta entre eles. */
export function minutosDeFoco(pomodoros: number, focoMin: number, pausaMin: number): number {
  return pomodoros <= 0 ? 0 : pomodoros * focoMin + (pomodoros - 1) * pausaMin
}

/** "2 de 4 pomodoros" (feitos de estimados); null se a tarefa não tem estimativa. */
export function descreverEstimativa(tarefa: Tarefa): string | null {
  if (tarefa.estimativa === null) return null
  return `${tarefa.pomodoros} de ${tarefa.estimativa} ${tarefa.estimativa === 1 ? 'pomodoro' : 'pomodoros'}`
}
