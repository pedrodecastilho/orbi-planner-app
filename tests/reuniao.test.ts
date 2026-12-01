import { describe, expect, it } from 'vitest'
import { ModoReuniao } from '../src/main/sistema/reuniao'
import { duracaoDaReuniaoValida, horaDoFim, rotuloDaDuracao } from '../src/shared/reuniao'

const AGORA = Date.UTC(2026, 11, 1, 15, 0, 0)

describe('modo reunião', () => {
  it('começa desligado', () => {
    expect(new ModoReuniao().ate(AGORA)).toBeNull()
  })

  it('liga por 30, 60 ou 120 minutos e diz até quando', () => {
    const m = new ModoReuniao()
    expect(m.ligar(30, AGORA)).toBe(AGORA + 30 * 60_000)
    expect(m.ligar(60, AGORA)).toBe(AGORA + 60 * 60_000)
    expect(m.ligar(120, AGORA)).toBe(AGORA + 120 * 60_000)
  })

  it('acaba sozinho quando o tempo passa', () => {
    const m = new ModoReuniao()
    m.ligar(30, AGORA)
    expect(m.ate(AGORA + 29 * 60_000)).not.toBeNull()
    expect(m.ate(AGORA + 30 * 60_000)).toBeNull()
    expect(m.ate(AGORA + 31 * 60_000)).toBeNull()
  })

  it('desligar acaba na hora', () => {
    const m = new ModoReuniao()
    m.ligar(60, AGORA)
    m.desligar()
    expect(m.ate(AGORA)).toBeNull()
  })

  it('uma duração fora da lista não liga nem muda o que já valia', () => {
    const m = new ModoReuniao()
    expect(m.ligar(45, AGORA)).toBeNull()
    expect(m.ligar('60', AGORA)).toBeNull()
    expect(m.ligar(0, AGORA)).toBeNull()
    m.ligar(30, AGORA)
    expect(m.ligar(999, AGORA)).toBe(AGORA + 30 * 60_000)
  })

  it('ligar de novo troca o prazo (não soma)', () => {
    const m = new ModoReuniao()
    m.ligar(120, AGORA)
    expect(m.ligar(30, AGORA + 10 * 60_000)).toBe(AGORA + 40 * 60_000)
  })
})

describe('durações da reunião', () => {
  it('só 30, 60 e 120 valem', () => {
    expect([30, 60, 120].every(duracaoDaReuniaoValida)).toBe(true)
    expect([0, 15, 90, '30', null].some(duracaoDaReuniaoValida)).toBe(false)
  })

  it('rótulos e hora do fim', () => {
    expect(rotuloDaDuracao(30)).toBe('30 minutos')
    expect(rotuloDaDuracao(60)).toBe('1 hora')
    expect(rotuloDaDuracao(120)).toBe('2 horas')
    expect(horaDoFim(new Date(2026, 11, 1, 9, 5).getTime())).toBe('09:05')
  })
})
