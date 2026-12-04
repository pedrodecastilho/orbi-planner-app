import { describe, expect, it } from 'vitest'
import {
  ATENDIMENTO_PADRAO,
  atendimentoDaConfiguracao,
  lerDataEHora,
  minutosDeAtendimentoEntre,
  vencimentoDoSla
} from '../src/shared/sla'

// 2026-12-03 é uma quinta-feira.
const d = (dia: number, hora: number, min = 0): Date => new Date(2026, 11, dia, hora, min)

describe('lerDataEHora', () => {
  it('lê data e hora, com T ou espaço', () => {
    expect(lerDataEHora('2026-12-03T16:30')).toEqual(d(3, 16, 30))
    expect(lerDataEHora('2026-12-03 16:30')).toEqual(d(3, 16, 30))
  })
  it('recusa texto e datas que não existem', () => {
    expect(lerDataEHora('amanhã')).toBeNull()
    expect(lerDataEHora('2026-02-30T10:00')).toBeNull()
    expect(lerDataEHora('2026-12-03T25:00')).toBeNull()
    expect(lerDataEHora('2026-12-03')).toBeNull()
  })
})

describe('vencimentoDoSla (08:00 às 18:00, seg a sex)', () => {
  it('quinta 16:30 com 4 h vence sexta 10:30', () => {
    expect(vencimentoDoSla(d(3, 16, 30), 4, ATENDIMENTO_PADRAO)).toEqual(d(4, 10, 30))
  })
  it('sexta 16:30 com 4 h vence segunda 10:30 (o fim de semana não conta)', () => {
    expect(vencimentoDoSla(d(4, 16, 30), 4, ATENDIMENTO_PADRAO)).toEqual(d(7, 10, 30))
  })
  it('dentro do mesmo dia, e exatamente no fim do expediente', () => {
    expect(vencimentoDoSla(d(3, 9), 2, ATENDIMENTO_PADRAO)).toEqual(d(3, 11))
    expect(vencimentoDoSla(d(3, 14), 4, ATENDIMENTO_PADRAO)).toEqual(d(3, 18))
  })
  it('aberto antes do expediente ou à noite: conta a partir da próxima abertura', () => {
    expect(vencimentoDoSla(d(4, 7), 2, ATENDIMENTO_PADRAO)).toEqual(d(4, 10))
    expect(vencimentoDoSla(d(3, 22), 1, ATENDIMENTO_PADRAO)).toEqual(d(4, 9))
  })
  it('aberto no sábado: segunda; com o fim de semana ligado, conta no próprio sábado', () => {
    expect(vencimentoDoSla(d(5, 10), 1, ATENDIMENTO_PADRAO)).toEqual(d(7, 9))
    expect(vencimentoDoSla(d(5, 10), 1, { ...ATENDIMENTO_PADRAO, fimDeSemana: true })).toEqual(
      d(5, 11)
    )
  })
  it('aceita SLA com fração de hora', () => {
    expect(vencimentoDoSla(d(3, 9), 1.5, ATENDIMENTO_PADRAO)).toEqual(d(3, 10, 30))
  })
  it('usa o horário configurado', () => {
    const a = { inicioMin: 9 * 60, fimMin: 12 * 60, fimDeSemana: false }
    expect(vencimentoDoSla(d(3, 10), 4, a)).toEqual(d(4, 11))
  })
})

describe('minutosDeAtendimentoEntre', () => {
  it('conta só o horário de atendimento', () => {
    expect(minutosDeAtendimentoEntre(d(3, 17), d(4, 9), ATENDIMENTO_PADRAO)).toBe(120)
    expect(minutosDeAtendimentoEntre(d(4, 17), d(7, 9), ATENDIMENTO_PADRAO)).toBe(120)
    expect(minutosDeAtendimentoEntre(d(3, 9), d(3, 9, 40), ATENDIMENTO_PADRAO)).toBe(40)
  })
  it('é negativo quando o fim vem antes do começo (vencido)', () => {
    expect(minutosDeAtendimentoEntre(d(4, 9), d(3, 17), ATENDIMENTO_PADRAO)).toBe(-120)
  })
  it('fora do expediente não anda', () => {
    expect(minutosDeAtendimentoEntre(d(3, 19), d(4, 7), ATENDIMENTO_PADRAO)).toBe(0)
  })
})

describe('atendimentoDaConfiguracao', () => {
  it('converte as horas das Configurações', () => {
    expect(
      atendimentoDaConfiguracao({
        atendimentoInicio: '09:30',
        atendimentoFim: '17:00',
        atendimentoFimDeSemana: true
      })
    ).toEqual({ inicioMin: 570, fimMin: 1020, fimDeSemana: true })
  })
  it('fim antes do início volta ao padrão', () => {
    expect(
      atendimentoDaConfiguracao({
        atendimentoInicio: '18:00',
        atendimentoFim: '08:00',
        atendimentoFimDeSemana: false
      })
    ).toEqual(ATENDIMENTO_PADRAO)
  })
})
