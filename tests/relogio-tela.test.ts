import { describe, expect, it } from 'vitest'
import type { EstadoDoRelogio } from '../src/shared/relogio'
import {
  contextoDaPausa,
  estaNaPausa,
  estaSegurado,
  formatarTempo,
  fraseDaPausa,
  fraseDoBloco,
  legendaDoAnel,
  refeicaoDoBloco,
  rodapeDoBloco,
  PERIMETRO_DO_ANEL,
  posicaoDoPonto,
  rodapeDaPausa
} from '../src/renderer/src/relogio'

function estado(parcial: Partial<EstadoDoRelogio>): EstadoDoRelogio {
  return {
    fase: 'foco',
    ciclo: 2,
    voltas: 4,
    correndo: true,
    fimEm: null,
    restanteMs: 0,
    duracaoMs: 25 * 60_000,
    minutosDaFase: 25,
    pausadoPor: null,
    lembretes: [],
    bloco: null,
    ...parcial
  }
}

describe('formatarTempo', () => {
  it('minutos e segundos com dois dígitos', () => {
    expect(formatarTempo(25 * 60_000)).toBe('25:00')
    expect(formatarTempo(4 * 60_000 + 12_000)).toBe('04:12')
    expect(formatarTempo(0)).toBe('00:00')
  })
  it('arredonda para cima: mostra 00:01 até o último instante', () => {
    expect(formatarTempo(1)).toBe('00:01')
    expect(formatarTempo(999)).toBe('00:01')
    expect(formatarTempo(1001)).toBe('00:02')
  })
  it('nunca mostra tempo negativo', () => {
    expect(formatarTempo(-5000)).toBe('00:00')
  })
})

describe('posicaoDoPonto', () => {
  it('começa no topo do círculo e anda no sentido horário', () => {
    const topo = posicaoDoPonto(0)
    expect(topo.x).toBeCloseTo(80)
    expect(topo.y).toBeCloseTo(14)
    const direita = posicaoDoPonto(0.25)
    expect(direita.x).toBeCloseTo(146)
    expect(direita.y).toBeCloseTo(80)
    const baixo = posicaoDoPonto(0.5)
    expect(baixo.x).toBeCloseTo(80)
    expect(baixo.y).toBeCloseTo(146)
    const esquerda = posicaoDoPonto(0.75)
    expect(esquerda.x).toBeCloseTo(14)
  })
  it('o perímetro é o do círculo de raio 66', () => {
    expect(PERIMETRO_DO_ANEL).toBeCloseTo(414.69, 1)
  })
})

describe('textos do relógio', () => {
  it('a legenda do anel', () => {
    expect(legendaDoAnel(estado({ fase: 'foco', ciclo: 2 }))).toBe('pomodoro 2 de 4')
    expect(legendaDoAnel(estado({ fase: 'parado', ciclo: 1 }))).toBe('pomodoro 1 de 4')
    expect(legendaDoAnel(estado({ fase: 'pausa', minutosDaFase: 5 }))).toBe('pausa · 5 min')
    expect(legendaDoAnel(estado({ fase: 'espera-volta', minutosDaFase: 5 }))).toBe('pausa · 5 min')
    expect(legendaDoAnel(estado({ fase: 'pausa-longa', minutosDaFase: 15 }))).toBe(
      'pausa longa · 15 min'
    )
  })

  it('título e frase de cada pausa', () => {
    expect(contextoDaPausa(estado({ fase: 'pausa' }))).toBe('Pausa')
    expect(contextoDaPausa(estado({ fase: 'pausa-longa' }))).toBe('Pausa longa')
    expect(contextoDaPausa(estado({ fase: 'espera-volta' }))).toBe('Pausa terminou')
    expect(fraseDaPausa(estado({ fase: 'pausa' }))).toBe('Hora de uma pausa. Levante e alongue.')
    expect(fraseDaPausa(estado({ fase: 'espera-volta' }))).toBe('Pronto para voltar?')
    expect(fraseDaPausa(estado({ fase: 'pausa-longa', minutosDaFase: 15 }))).toBe(
      'Quatro ciclos concluídos. Descanse 15 minutos.'
    )
  })

  it('o rodapé diz a que horas a pausa termina, ou que o foco espera você', () => {
    const fim = new Date(2026, 10, 20, 15, 52).getTime()
    expect(rodapeDaPausa(estado({ fase: 'pausa', fimEm: fim }))).toBe(
      'A pausa termina sozinha às 15:52'
    )
    expect(rodapeDaPausa(estado({ fase: 'espera-volta', correndo: false }))).toBe(
      'O foco só volta a contar quando você voltar.'
    )
  })
})

describe('estados', () => {
  it('estaNaPausa', () => {
    expect(estaNaPausa(null)).toBe(false)
    expect(estaNaPausa(estado({ fase: 'foco' }))).toBe(false)
    expect(estaNaPausa(estado({ fase: 'parado' }))).toBe(false)
    expect(estaNaPausa(estado({ fase: 'pausa' }))).toBe(true)
    expect(estaNaPausa(estado({ fase: 'pausa-longa' }))).toBe(true)
    expect(estaNaPausa(estado({ fase: 'espera-volta' }))).toBe(true)
  })

  it('estaSegurado: parado ou pausado por você', () => {
    expect(estaSegurado(null)).toBe(false)
    expect(estaSegurado(estado({ fase: 'parado', correndo: false }))).toBe(true)
    expect(estaSegurado(estado({ fase: 'foco', correndo: false }))).toBe(true)
    expect(estaSegurado(estado({ fase: 'foco', correndo: true }))).toBe(false)
    expect(estaSegurado(estado({ fase: 'pausa', correndo: true }))).toBe(false)
  })
})

describe('bloco do dia ainda não iniciado', () => {
  const naoIniciado = estado({
    fase: 'bloco',
    bloco: 'lanche',
    correndo: false,
    fimEm: null,
    pausadoPor: null,
    minutosDaFase: 15
  })

  it('o rodapé diz que o relógio só conta depois do Iniciar', () => {
    expect(rodapeDoBloco(naoIniciado)).toContain('quando você iniciar')
    expect(rodapeDoBloco({ ...naoIniciado, pausadoPor: 'voce' })).toBe('O bloco está pausado.')
  })

  it('a rotina não iniciada não diz "pausada"', () => {
    const rotina = { ...naoIniciado, bloco: 'rotina' as const }
    expect(fraseDoBloco(rotina)).toBe('Rotina da manhã pronta para começar.')
    expect(fraseDoBloco({ ...rotina, pausadoPor: 'voce' })).toBe('Rotina pausada.')
  })

  it('só lanche e almoço têm nome para a pergunta "Finalizar ...?"', () => {
    expect(refeicaoDoBloco(naoIniciado)).toBe('lanche')
    expect(refeicaoDoBloco({ ...naoIniciado, bloco: 'almoco' })).toBe('almoço')
    expect(refeicaoDoBloco({ ...naoIniciado, bloco: 'rotina' })).toBeNull()
  })
})
