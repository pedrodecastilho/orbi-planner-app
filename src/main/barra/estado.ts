// O que o botão do Orbi na barra de tarefas do Windows mostra, calculado a partir do relógio.
// Só a marca, um selo colorido do estado e o progresso: sem minutos (decisão do Pedro, 28/11/2026).
// Fica sem Electron para ser testado.

import { progresso, restanteAgora, type EstadoDoRelogio } from '../../shared/relogio'

export type CorDoSelo = 'foco' | 'pausa' | 'rotina' | 'refeicao'

export interface EstadoDaBarra {
  /** O selo no canto do ícone, ou null (parado: só a marca). */
  selo: { cor: CorDoSelo; vazado: boolean } | null
  /** O traço de progresso do botão: 'nenhum' some, 'pausado' fica amarelo no Windows. */
  modo: 'nenhum' | 'normal' | 'pausado'
  /** De 0 a 1 (arredondado a 1 %); ignorar com modo 'nenhum'. */
  progresso: number
  /** O texto que o Windows mostra ao passar o mouse no botão. */
  dica: string
  /** Texto do selo para leitores de tela. */
  descricaoDoSelo: string
}

function tempo(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function estadoDaBarra(
  e: EstadoDoRelogio,
  titulo: string | null,
  agora: number
): EstadoDaBarra {
  const restante = tempo(restanteAgora(e, agora))
  const tarefa = titulo ?? 'Nada em foco'
  const arredondado = Math.round(progresso(e, agora) * 100) / 100

  if (e.fase === 'parado') {
    return {
      selo: null,
      modo: 'nenhum',
      progresso: 0,
      dica: titulo ? `Orbi · ${tarefa}` : 'Orbi',
      descricaoDoSelo: ''
    }
  }
  if (e.fase === 'foco') {
    const correndo = e.correndo
    return {
      selo: { cor: 'foco', vazado: !correndo },
      modo: correndo ? 'normal' : 'pausado',
      progresso: arredondado,
      dica: correndo ? `${tarefa} · ${restante}` : `${tarefa} · pausado em ${restante}`,
      descricaoDoSelo: correndo ? 'Foco' : 'Foco pausado'
    }
  }
  if (e.fase === 'bloco' && e.bloco) {
    const nome = { rotina: 'Rotina da manhã', lanche: 'Lanche', almoco: 'Almoço' }[e.bloco]
    return {
      selo: { cor: e.bloco === 'rotina' ? 'rotina' : 'refeicao', vazado: !e.correndo },
      modo: e.correndo ? 'normal' : 'pausado',
      progresso: arredondado,
      dica: e.correndo ? `${nome} · ${restante}` : `${nome} · pausada em ${restante}`,
      descricaoDoSelo: nome
    }
  }
  if (e.fase === 'espera-volta') {
    return {
      selo: { cor: 'pausa', vazado: true },
      modo: 'nenhum',
      progresso: 0,
      dica: 'Pausa terminou · pronto para voltar',
      descricaoDoSelo: 'Pausa terminou'
    }
  }
  return {
    selo: { cor: 'pausa', vazado: false },
    modo: 'normal',
    progresso: arredondado,
    dica: `${e.fase === 'pausa-longa' ? 'Pausa longa' : 'Pausa'} · ${restante}`,
    descricaoDoSelo: e.fase === 'pausa-longa' ? 'Pausa longa' : 'Pausa'
  }
}
