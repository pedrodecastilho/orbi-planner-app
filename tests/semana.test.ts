import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { definirCamposNoTexto } from '../src/main/cofre/campos'
import { comFimDoDia } from '../src/main/cofre/diario'
import { listarDias, minutosDoTexto } from '../src/main/cofre/historico'
import {
  blocoDaSemana,
  calcularResumoSemanal,
  caminhoDaSemana,
  comResumoSemanal,
  diasDaSemana,
  gerarSemanaAnteriorSeFaltar,
  gravarResumoSemanal,
  semanaAnteriorPendente,
  semanaDoDia,
  semanaValida
} from '../src/main/cofre/semana'
import type { ResumoDoDia } from '../src/shared/resumo'

function resumoDe(dia: string, parcial: Partial<ResumoDoDia> = {}): ResumoDoDia {
  return {
    dia,
    concluidas: [],
    adiadas: 0,
    pomodoros: 0,
    focoMinutos: 0,
    pausaMinutos: 0,
    lancheMinutos: 0,
    almocoMinutos: 0,
    tempoPorTarefa: [],
    tempoPorProjeto: [],
    lembretes: {},
    ...parcial
  }
}

describe('semana ISO', () => {
  it('segunda a domingo e número da semana', () => {
    expect(semanaDoDia('2026-12-03')).toEqual({
      id: '2026-W49',
      inicio: '2026-11-30',
      fim: '2026-12-06'
    })
    // domingo e segunda ficam em semanas diferentes
    expect(semanaDoDia('2026-12-06').id).toBe('2026-W49')
    expect(semanaDoDia('2026-12-07').id).toBe('2026-W50')
  })
  it('virada de ano: a semana pode ser do ano seguinte ou do anterior', () => {
    expect(semanaDoDia('2026-12-31').id).toBe('2026-W53')
    expect(semanaDoDia('2027-01-01').id).toBe('2026-W53')
    expect(semanaDoDia('2027-01-04').id).toBe('2027-W01')
    expect(semanaDoDia('2024-12-30').id).toBe('2025-W01')
    expect(semanaDoDia('2026-01-01').id).toBe('2026-W01')
  })
  it('sete dias, de segunda a domingo', () => {
    const d = diasDaSemana(semanaDoDia('2026-12-03'))
    expect(d[0]).toBe('2026-11-30')
    expect(d[6]).toBe('2026-12-06')
    expect(d).toHaveLength(7)
  })
  it('valida o id da semana', () => {
    expect(semanaValida('2026-W49')).toBe(true)
    for (const r of ['2026-W00', '2026-W54', '2026-49', '../x', '', null]) {
      expect(semanaValida(r)).toBe(false)
    }
  })
  it('minutos do texto (inverso do descreverFoco)', () => {
    expect([minutosDoTexto('1 h 20 min'), minutosDoTexto('45 min'), minutosDoTexto('2 h')]).toEqual(
      [80, 45, 120]
    )
    expect([minutosDoTexto('lixo'), minutosDoTexto('')]).toEqual([0, 0])
  })
})

describe('resumo semanal (com arquivos de verdade)', () => {
  let cofre: string
  let diario: string
  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-semana-'))
    prepararCofre(cofre)
    diario = join(cofre, 'Orbi', 'Diario')
    mkdirSync(diario, { recursive: true })
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  const encerrado = (dia: string, parcial: Partial<ResumoDoDia>): void => {
    const r = resumoDe(dia, parcial)
    // No app, pomodoros e tempos vão para o cabeçalho a cada sessão; o fim do dia acrescenta o resto.
    const base = definirCamposNoTexto(['---', `data: ${dia}`, '---', ''].join('\n'), [
      ['pomodoros', String(r.pomodoros)],
      ['foco_minutos', String(r.focoMinutos)],
      ['pausa_minutos', String(r.pausaMinutos)]
    ]).texto
    writeFileSync(join(diario, `${dia}.md`), comFimDoDia(base, r, 'manual'))
  }

  function montarSemana(): void {
    encerrado('2026-12-01', {
      pomodoros: 4,
      focoMinutos: 100,
      pausaMinutos: 20,
      concluidas: [{ titulo: 'A', arquivo: 'A.md', hora: '10:00' }],
      tempoPorTarefa: [{ titulo: 'A', minutos: 100, sessoes: 4 }],
      tempoPorProjeto: [{ projeto: 'AMS', minutos: 100, sessoes: 4 }]
    })
    encerrado('2026-12-03', {
      pomodoros: 6,
      focoMinutos: 160,
      adiadas: 2,
      concluidas: [
        { titulo: 'A', arquivo: 'A.md', hora: '09:00' },
        { titulo: 'B', arquivo: 'B.md', hora: '11:00' }
      ],
      tempoPorTarefa: [
        { titulo: 'A', minutos: 60, sessoes: 2 },
        { titulo: 'B', minutos: 100, sessoes: 4 }
      ],
      tempoPorProjeto: [
        { projeto: 'AMS', minutos: 60, sessoes: 2 },
        { projeto: null, minutos: 100, sessoes: 4 }
      ]
    })
    // dia não encerrado: só o cabeçalho
    writeFileSync(
      join(diario, '2026-12-04.md'),
      '---\npomodoros: 1\nfoco_minutos: 25\npausa_minutos: 5\n---\n'
    )
    // fora da semana: não entra
    encerrado('2026-12-07', { pomodoros: 9, focoMinutos: 999 })
  }

  it('soma só os dias da semana, com o melhor dia e os tempos por projeto e tarefa', () => {
    montarSemana()
    const r = calcularResumoSemanal(cofre, semanaDoDia('2026-12-03'))
    expect(r).toMatchObject({
      diasComFoco: 3,
      pomodoros: 11,
      focoMinutos: 285,
      pausaMinutos: 25,
      concluidas: 3,
      adiadas: 2,
      diasSemResumo: 1,
      melhorDia: { dia: '2026-12-03', focoMinutos: 160 }
    })
    expect(r?.dias.map((d) => d.dia)).toEqual(['2026-12-01', '2026-12-03', '2026-12-04'])
    expect(r?.tempoPorProjeto.map((l) => [l.nome, l.minutos, l.sessoes])).toEqual([
      ['AMS', 160, 6],
      ['Sem projeto', 100, 4]
    ])
    expect(r?.tempoPorTarefa.map((l) => [l.nome, l.minutos])).toEqual([
      ['A', 160],
      ['B', 100]
    ])
    expect(r?.tempoPorTarefa[0].foco).toBe('2 h 40 min')
  })

  it('semana sem nenhum diário não gera nada', () => {
    expect(calcularResumoSemanal(cofre, semanaDoDia('2026-12-03'))).toBeNull()
    expect(gravarResumoSemanal(cofre, '2026-12-03').ok).toBe(false)
    expect(existsSync(join(diario, 'Semanas'))).toBe(false)
  })

  it('grava a nota em Semanas; o Histórico continua listando só dias', () => {
    montarSemana()
    const r = gravarResumoSemanal(cofre, '2026-12-03')
    expect(r).toEqual({
      ok: true,
      semana: '2026-W49',
      arquivo: 'Orbi/Diario/Semanas/2026-W49.md'
    })
    const texto = readFileSync(caminhoDaSemana(cofre, '2026-W49'), 'utf8')
    expect(texto).toContain('semana: 2026-W49')
    expect(texto).toContain('pomodoros: 11')
    expect(texto).toContain('## Resumo da semana (30/11 a 06/12)')
    expect(texto).toContain('Melhor dia: quinta, 03/12')
    expect(texto).toContain('1 dia sem resumo')
    expect(texto).toContain('[[2026-12-03]]')
    expect(listarDias(cofre, 30).dias.map((d) => d.dia)).toEqual([
      '2026-12-07',
      '2026-12-04',
      '2026-12-03',
      '2026-12-01'
    ])
  })

  it('gerar de novo troca só o bloco; o que você escreveu fora dele fica', () => {
    montarSemana()
    gravarResumoSemanal(cofre, '2026-12-03')
    const arquivo = caminhoDaSemana(cofre, '2026-W49')
    writeFileSync(
      arquivo,
      readFileSync(arquivo, 'utf8').replace('---\n\n', '---\n\nMINHA NOTA\n\n')
    )
    encerrado('2026-12-02', { pomodoros: 2, focoMinutos: 50 })
    gravarResumoSemanal(cofre, '2026-12-05')
    const texto = readFileSync(arquivo, 'utf8')
    expect(texto).toContain('MINHA NOTA')
    expect(texto).toContain('pomodoros: 13')
    expect(texto.match(/<!-- orbi:semana -->/g)).toHaveLength(1)
    expect(texto.match(/<!-- \/orbi:semana -->/g)).toHaveLength(1)
  })

  it('a semana anterior é gerada uma vez, quando falta e tem diário', () => {
    montarSemana()
    expect(semanaAnteriorPendente(cofre, '2026-12-08')?.id).toBe('2026-W49')
    expect(gerarSemanaAnteriorSeFaltar(cofre, '2026-12-08')).toMatchObject({ ok: true })
    expect(semanaAnteriorPendente(cofre, '2026-12-08')).toBeNull()
    expect(gerarSemanaAnteriorSeFaltar(cofre, '2026-12-08')).toBeNull()
    // a semana corrente não é gerada sozinha, e uma semana sem diário também não
    expect(semanaAnteriorPendente(cofre, '2026-12-03')).toBeNull()
    expect(semanaAnteriorPendente(cofre, '2026-12-22')).toBeNull()
  })

  it('o bloco escapa a barra no nome da tarefa e a nota nova tem cabeçalho', () => {
    montarSemana()
    const r = calcularResumoSemanal(cofre, semanaDoDia('2026-12-03'))
    if (!r) throw new Error('sem resumo')
    r.tempoPorTarefa[0].nome = 'A | B'
    expect(blocoDaSemana(r)).toContain('| A \\| B |')
    expect(comResumoSemanal(null, r).startsWith('---\nsemana: 2026-W49\n')).toBe(true)
  })
})
