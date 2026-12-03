// Textos e contas do relógio na tela. Fica separado dos componentes para ser testado sem abrir o app.

import { blocoNaoIniciado, type EstadoDoRelogio } from '../../shared/relogio'
import { fraseDaPausaComLembretes } from '../../shared/lembretes'

/** "25:00", "04:12": minutos e segundos, arredondando para cima (o relógio mostra 00:01 até acabar). */
export function formatarTempo(ms: number): string {
  const segundos = Math.max(0, Math.ceil(ms / 1000))
  const mm = Math.floor(segundos / 60)
  const ss = segundos % 60
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}

const RAIO_DO_ANEL = 66
/** Perímetro do círculo do anel (2 x pi x raio). */
export const PERIMETRO_DO_ANEL = 2 * Math.PI * RAIO_DO_ANEL

/** Onde fica o ponto do anel (no desenho de 160 x 160), dado o quanto está preenchido (0 a 1). */
export function posicaoDoPonto(progresso: number): { x: number; y: number } {
  const angulo = progresso * 2 * Math.PI - Math.PI / 2 // começa no topo e anda no sentido horário
  return {
    x: 80 + RAIO_DO_ANEL * Math.cos(angulo),
    y: 80 + RAIO_DO_ANEL * Math.sin(angulo)
  }
}

/** A legenda pequena dentro do anel. */
export function legendaDoAnel(e: EstadoDoRelogio): string {
  switch (e.fase) {
    case 'pausa':
    case 'espera-volta':
      return `pausa · ${e.minutosDaFase} min`
    case 'pausa-longa':
      return `pausa longa · ${e.minutosDaFase} min`
    case 'bloco':
      return `de ${duracaoPorExtenso(e.minutosDaFase)}`
    default:
      return `pomodoro ${e.ciclo} de ${e.voltas}`
  }
}

/** A fase é uma pausa (curta, longa ou "terminou, esperando você")? */
export function estaNaPausa(e: EstadoDoRelogio | null): boolean {
  return e !== null && (e.fase === 'pausa' || e.fase === 'pausa-longa' || e.fase === 'espera-volta')
}

/** O relógio está parado ou pausado por você (ponto vazado, tempo em cinza)? */
export function estaSegurado(e: EstadoDoRelogio | null): boolean {
  return e !== null && (e.fase === 'parado' || (e.fase === 'foco' && !e.correndo))
}

/** A linha de contexto do foco pausado: "Pausado por você" ou, se o computador dormiu, "Relógio pausado". */
export function contextoDoFocoPausado(e: EstadoDoRelogio): string {
  return e.pausadoPor === 'voce' ? 'Pausado por você' : 'Relógio pausado'
}

/** O aviso quando o Orbi foi fechado com o foco contando. */
export const AVISO_DE_REINICIO =
  'O Orbi foi fechado durante o foco. O relógio está pausado e o tempo fechado não conta.'

/** O aviso quando o computador dormiu durante o foco (fato, depois ação). */
export const AVISO_DE_SONO =
  'O computador dormiu durante o foco. O relógio está pausado e o sono não conta como pomodoro.'

/** Título da tela de pausa. */
export function contextoDaPausa(e: EstadoDoRelogio): string {
  return e.fase === 'espera-volta'
    ? 'Pausa terminou'
    : e.fase === 'pausa-longa'
      ? 'Pausa longa'
      : 'Pausa'
}

/** A frase principal da tela de pausa (voz do companheiro sereno: fato, depois ação). */
export function fraseDaPausa(e: EstadoDoRelogio): string {
  if (e.fase === 'espera-volta') return 'Pronto para voltar?'
  if (e.fase === 'pausa-longa')
    return `Quatro ciclos concluídos. Descanse ${e.minutosDaFase} minutos.`
  return fraseDaPausaComLembretes(e.lembretes) || 'Hora de uma pausa.'
}

/** A linha de baixo da tela de pausa: a que horas ela termina, ou o que vem depois. */
export function rodapeDaPausa(e: EstadoDoRelogio): string {
  if (e.fase === 'espera-volta') return 'O foco só volta a contar quando você voltar.'
  const fim = e.fimEm === null ? null : new Date(e.fimEm)
  if (!fim) return ''
  const hh = String(fim.getHours()).padStart(2, '0')
  const mm = String(fim.getMinutes()).padStart(2, '0')
  return `A pausa termina sozinha às ${hh}:${mm}`
}

/** "15 min", "1 h", "1 h 30 min". */
export function duracaoPorExtenso(minutos: number): string {
  if (minutos < 60) return `${minutos} min`
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** O relógio está num bloco do dia (rotina, lanche ou almoço)? */
export function estaNoBloco(e: EstadoDoRelogio | null): boolean {
  return e !== null && e.fase === 'bloco' && e.bloco !== null
}

/** "lanche" ou "almoço", para as perguntas ("Finalizar lanche?"); a rotina não tem. */
export function refeicaoDoBloco(e: EstadoDoRelogio): string | null {
  return e.bloco === 'lanche' ? 'lanche' : e.bloco === 'almoco' ? 'almoço' : null
}

export function nomeDoBloco(e: EstadoDoRelogio): string {
  return e.bloco === 'rotina' ? 'Rotina da manhã' : e.bloco === 'lanche' ? 'Lanche' : 'Almoço'
}

/** A frase do bloco (voz do companheiro sereno). */
export function fraseDoBloco(e: EstadoDoRelogio): string {
  if (e.bloco === 'rotina') {
    if (blocoNaoIniciado(e)) return 'Rotina da manhã pronta para começar.'
    return e.correndo ? 'Rotina da manhã em andamento.' : 'Rotina pausada.'
  }
  return e.bloco === 'lanche' ? 'Hora do lanche.' : 'Hora do almoço.'
}

/** "Termina às 10:30" (ou, antes de iniciar, quanto dura; pausado, que está pausado). */
export function rodapeDoBloco(e: EstadoDoRelogio): string {
  if (blocoNaoIniciado(e))
    return `O relógio só conta quando você iniciar (${duracaoPorExtenso(e.minutosDaFase)}).`
  if (!e.correndo || e.fimEm === null) return 'O bloco está pausado.'
  const fim = new Date(e.fimEm)
  const hh = String(fim.getHours()).padStart(2, '0')
  const mm = String(fim.getMinutes()).padStart(2, '0')
  return `Termina às ${hh}:${mm}`
}

/**
 * Abrir na Rotina da manhã: só na primeira abertura do dia, se a rotina de hoje tem itens por fazer e o
 * relógio ainda não está num bloco. Tem prioridade sobre um pomodoro pausado (ele fica guardado e volta
 * pausado quando a rotina acabar). Com a rotina toda feita (ou sem itens), abre no foco.
 */
export function deveAbrirNaRotina(
  primeiraAberturaDoDia: boolean,
  itensDaRotina: { concluida: boolean }[],
  e: EstadoDoRelogio | null
): boolean {
  if (!primeiraAberturaDoDia || estaNoBloco(e)) return false
  return itensDaRotina.length > 0 && itensDaRotina.some((item) => !item.concluida)
}
