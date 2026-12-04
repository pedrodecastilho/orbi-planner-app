import { describe, expect, it } from 'vitest'
import type { Tarefa } from '../src/shared/tipos'
import { descreverPrazo, linhaDeContexto } from '../src/renderer/src/tarefa'

const agora = new Date(2026, 10, 19, 12, 0, 0)

describe('descreverPrazo', () => {
  it('sem prazo', () => {
    expect(descreverPrazo(null, agora)).toBeNull()
  })
  it('hoje, amanhã e ontem', () => {
    expect(descreverPrazo('2026-11-19', agora)).toEqual({ texto: 'Prazo: hoje', vencido: false })
    expect(descreverPrazo('2026-11-20', agora)).toEqual({ texto: 'Prazo: amanhã', vencido: false })
    expect(descreverPrazo('2026-11-18', agora)).toEqual({ texto: 'Prazo: ontem', vencido: true })
  })
  it('outros dias, como dia/mês, vencidos ou não', () => {
    expect(descreverPrazo('2026-12-05', agora)).toEqual({ texto: 'Prazo: 05/12', vencido: false })
    expect(descreverPrazo('2026-11-02', agora)).toEqual({ texto: 'Prazo: 02/11', vencido: true })
  })
  it('amanhã na virada do mês e do ano', () => {
    expect(descreverPrazo('2026-12-01', new Date(2026, 10, 30))?.texto).toBe('Prazo: amanhã')
    expect(descreverPrazo('2027-01-01', new Date(2026, 11, 31))?.texto).toBe('Prazo: amanhã')
  })
})

describe('linhaDeContexto', () => {
  const base: Tarefa = {
    id: null,
    titulo: 'x',
    arquivo: 'x.md',
    status: 'pendente',
    prioridade: null,
    prazo: null,
    projeto: null,
    pomodoros: 0,
    estimativa: null,
    adiadaAte: null,
    rotina: null,
    chamado: null
  }
  it('só "Agora" sem projeto', () => {
    expect(linhaDeContexto(base)).toBe('Agora')
  })
  it('com projeto', () => {
    expect(linhaDeContexto({ ...base, projeto: 'AMS Cliente X' })).toBe('Agora · AMS Cliente X')
  })
})
