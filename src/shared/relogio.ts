// O estado do relógio do Pomodoro, igual nos dois lados: o processo principal guarda e faz o
// relógio andar; a tela só mostra.

import type { LembreteDaPausa } from './lembretes'

export type Fase = 'parado' | 'foco' | 'pausa' | 'pausa-longa' | 'espera-volta' | 'bloco'

/** Os blocos do dia: contagens por duração, que você inicia (não têm horário fixo). */
export type Bloco = 'rotina' | 'lanche' | 'almoco'

/** O foco que um bloco do dia interrompeu: volta pausado, de onde parou. */
export interface FocoInterrompido {
  ciclo: number
  restanteMs: number
  duracaoMs: number
  minutosDaFase: number
}

export interface EstadoDoRelogio {
  fase: Fase
  /** Qual ciclo de foco (1 até `voltas`). Nas pausas, o ciclo que acabou de terminar. */
  ciclo: number
  /** Quantos ciclos de foco antes da pausa longa. */
  voltas: number
  /** O relógio está contando? (Falso: parado, pausado por você ou esperando você voltar.) */
  correndo: boolean
  /** Instante (ms desde 1970) em que a fase termina; só vale quando `correndo`. */
  fimEm: number | null
  /** Quanto falta (ms) quando o relógio não está correndo. */
  restanteMs: number
  /** Duração total da fase (ms): o que o anel mede. */
  duracaoMs: number
  /** Tamanho dos ciclos, para os textos ("pausa · 5 min"). */
  minutosDaFase: number
  /** Quem pausou o foco: você (Espaço), o computador que dormiu ou o Orbi que foi fechado. Null se não está pausado. */
  pausadoPor: 'voce' | 'sono' | 'reinicio' | null
  /** Lembretes recorrentes (água, alongar) que venceram e aparecem nesta pausa. */
  lembretes: LembreteDaPausa[]
  /** Qual bloco do dia está contando (só na fase 'bloco'). */
  bloco: Bloco | null
  /** O foco que o bloco em andamento interrompeu (só na fase 'bloco'; ausente ou null se não havia). */
  interrompido?: FocoInterrompido | null
}

export type AcaoDoRelogio =
  | 'alternar'
  | 'voltar'
  | 'zerar'
  | 'rotina'
  | 'lanche'
  | 'almoco'
  // "Concluir rotina" (ou marcar o último item): volta ao pomodoro e toca o sino, uma vez.
  | 'concluir-rotina'

/** Quanto falta agora (ms), nunca negativo. */
export function restanteAgora(e: EstadoDoRelogio, agora: number): number {
  return e.correndo && e.fimEm !== null ? Math.max(0, e.fimEm - agora) : e.restanteMs
}

/** O quanto do anel está preenchido, de 0 a 1. */
export function progresso(e: EstadoDoRelogio, agora: number): number {
  if (e.fase === 'espera-volta') return 1
  if (e.duracaoMs <= 0) return 0
  return Math.min(1, Math.max(0, 1 - restanteAgora(e, agora) / e.duracaoMs))
}

/** O bloco do dia foi escolhido, mas ainda não iniciado (espera o "Iniciar")? */
export function blocoNaoIniciado(e: EstadoDoRelogio): boolean {
  return e.fase === 'bloco' && !e.correndo && e.pausadoPor === null
}

/** A tarefa que estava em foco quando o foco foi interrompido. */
export interface TarefaPendente {
  arquivo: string
  titulo: string
}

/** Um foco que ficou em aberto de um dia anterior: a tela pergunta se quer continuar de onde parou. */
export interface Pendente {
  /** O dia (AAAA-MM-DD) em que o foco foi interrompido. */
  dia: string
  tarefa: TarefaPendente
  foco: FocoInterrompido
}
