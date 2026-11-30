import { describe, expect, it } from 'vitest'
import { TEMPOS_DA_TROCA, TEMPOS_REDUZIDOS, temposDaTroca } from '../src/renderer/src/troca'

describe('tempos da troca de tarefa', () => {
  it('seguem o design system: anel 400, saída 200, entrada 300 (0,9 s)', () => {
    const t = temposDaTroca(false)
    expect(t).toEqual({ anel: 400, saida: 200, entrada: 300 })
    expect(t.anel + t.saida + t.entrada).toBe(900)
  })

  it('com reduzir animações, o anel não anima e o resto vira 100 ms', () => {
    const t = temposDaTroca(true)
    expect(t).toEqual({ anel: 0, saida: 100, entrada: 100 })
  })

  it('devolve sempre as constantes do módulo', () => {
    expect(temposDaTroca(false)).toBe(TEMPOS_DA_TROCA)
    expect(temposDaTroca(true)).toBe(TEMPOS_REDUZIDOS)
  })
})
