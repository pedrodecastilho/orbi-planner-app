import { describe, expect, it } from 'vitest'
import {
  alternar,
  avancar,
  iniciarBloco,
  novoRelogio,
  voltarAoFoco,
  zerar
} from '../src/main/pomodoro/motor'
import { CONFIGURACAO_PADRAO } from '../src/main/pomodoro/motor'
import { pausarPorSono } from '../src/main/pomodoro/motor'
import { RastreadorDeSessoes, type SessaoDeFoco } from '../src/main/pomodoro/sessoes'
import {
  comMaisUmaSessao,
  lerSessoes,
  linhaDaSessao,
  tempoPorProjeto,
  tempoPorTarefa
} from '../src/main/cofre/sessoes'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { blocoDoResumo, registrarSessaoNoDiario } from '../src/main/cofre/diario'
import { criarTarefa } from '../src/main/cofre/captura'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { calcularResumo } from '../src/main/cofre/resumo'
import type { ResumoDoDia } from '../src/shared/resumo'

const MIN = 60_000
const config = { ...CONFIGURACAO_PADRAO, pausaLongaLigada: true }
// 9h15 de hoje, em horário local.
const T0 = new Date(2026, 10, 30, 9, 15, 0).getTime()

describe('rastreador de sessões de foco', () => {
  it('um ciclo inteiro vira uma sessão de 25 min, com o fim exato do ciclo', () => {
    const r = new RastreadorDeSessoes()
    const parado = novoRelogio(config)
    const foco = alternar(parado, config, T0)
    expect(r.observar(parado, foco, T0, 'Relatório')).toBeNull()
    const { estado: pausa } = avancar(foco, config, T0 + 25 * MIN + 400)
    expect(r.observar(foco, pausa, T0 + 25 * MIN + 400, 'Relatório')).toEqual({
      inicioMs: T0,
      fimMs: T0 + 25 * MIN,
      tarefa: 'Relatório'
    })
  })

  it('pausar fecha a sessão no ponto em que parou; retomar abre outra', () => {
    const r = new RastreadorDeSessoes()
    const foco = alternar(novoRelogio(config), config, T0)
    r.observar(novoRelogio(config), foco, T0, 'A')
    const pausado = alternar(foco, config, T0 + 10 * MIN)
    expect(r.observar(foco, pausado, T0 + 10 * MIN + 300, 'A')).toMatchObject({
      inicioMs: T0,
      fimMs: T0 + 10 * MIN,
      tarefa: 'A'
    })
    const retomado = alternar(pausado, config, T0 + 20 * MIN)
    expect(r.observar(pausado, retomado, T0 + 20 * MIN, 'A')).toBeNull()
    const zerado = zerar(retomado, config)
    expect(r.observar(retomado, zerado, T0 + 25 * MIN, 'B')).toMatchObject({
      inicioMs: T0 + 20 * MIN,
      fimMs: T0 + 25 * MIN,
      tarefa: 'A' // a tarefa de quando a sessão começou, não a de agora
    })
  })

  it('o sono fecha a sessão onde o relógio parou, não quando o computador acordou', () => {
    const r = new RastreadorDeSessoes()
    const foco = alternar(novoRelogio(config), config, T0)
    r.observar(novoRelogio(config), foco, T0, 'A')
    const dormiu = pausarPorSono(foco, T0 + 12 * MIN)
    expect(r.observar(foco, dormiu, T0 + 3 * 60 * MIN, 'A')).toMatchObject({
      fimMs: T0 + 12 * MIN
    })
  })

  it('começar um bloco do dia no meio do foco fecha a sessão agora', () => {
    const r = new RastreadorDeSessoes()
    const foco = alternar(novoRelogio(config), config, T0)
    r.observar(novoRelogio(config), foco, T0, 'A')
    const bloco = iniciarBloco(foco, config, 'lanche', T0 + 8 * MIN)
    expect(r.observar(foco, bloco, T0 + 8 * MIN, 'A')).toMatchObject({ fimMs: T0 + 8 * MIN })
  })

  it('menos de 1 minuto não conta', () => {
    const r = new RastreadorDeSessoes()
    const foco = alternar(novoRelogio(config), config, T0)
    r.observar(novoRelogio(config), foco, T0, 'A')
    const pausado = alternar(foco, config, T0 + 40_000)
    expect(r.observar(foco, pausado, T0 + 40_000, 'A')).toBeNull()
  })

  it('pausa, bloco e parado não abrem sessão; ao sair do Orbi o foco que contava fecha', () => {
    const r = new RastreadorDeSessoes()
    const parado = novoRelogio(config)
    const lanche = iniciarBloco(parado, config, 'lanche', T0)
    expect(r.observar(parado, lanche, T0, 'A')).toBeNull()
    expect(r.encerrar(T0 + 5 * MIN)).toBeNull()
    const foco = alternar(parado, config, T0)
    r.observar(parado, foco, T0, 'A')
    expect(r.encerrar(T0 + 30 * MIN)).toMatchObject({ inicioMs: T0, fimMs: T0 + 30 * MIN })
    expect(voltarAoFoco(lanche, config, T0).fase).toBe('parado')
  })
})

describe('sessões no Diário', () => {
  const sessao = (ini: number, min: number, tarefa: string | null): SessaoDeFoco => ({
    inicioMs: T0 + ini * MIN,
    fimMs: T0 + (ini + min) * MIN,
    tarefa
  })

  it('escreve a linha no formato da prancha', () => {
    expect(linhaDaSessao(sessao(0, 25, 'Relatório de faturamento'))).toBe(
      '- 09:15 a 09:40 · Relatório de faturamento · 25 min'
    )
    expect(linhaDaSessao(sessao(0, 25, null))).toBe('- 09:15 a 09:40 · Sem tarefa · 25 min')
  })

  it('cria o bloco no diário e depois acrescenta no fim dele, sem mexer no resto', () => {
    const inicial = '---\ndata: 2026-11-30\n---\n\nMinhas notas.\n'
    const um = comMaisUmaSessao(inicial, sessao(0, 25, 'A'))
    const dois = comMaisUmaSessao(um, sessao(30, 20, 'B'))
    expect(dois.startsWith(inicial)).toBe(true)
    expect(dois).toContain('<!-- orbi:sessoes -->')
    expect(lerSessoes(dois)).toEqual([
      { titulo: 'A', minutos: 25 },
      { titulo: 'B', minutos: 20 }
    ])
    expect(dois.match(/<!-- orbi:sessoes -->/g)).toHaveLength(1)
  })

  it('o que está escrito depois do bloco fica depois dele', () => {
    const com = comMaisUmaSessao('---\ndata: x\n---\n', sessao(0, 25, 'A'))
    const editado = `${com}Anotação minha.\n`
    const novo = comMaisUmaSessao(editado, sessao(30, 25, 'A'))
    expect(novo.endsWith('Anotação minha.\n')).toBe(true)
    expect(lerSessoes(novo)).toHaveLength(2)
  })

  it('título com " · " e "|" é lido de volta', () => {
    const t = comMaisUmaSessao('', sessao(0, 25, 'Chamado 4821 · urgente'))
    expect(lerSessoes(t)).toEqual([{ titulo: 'Chamado 4821 · urgente', minutos: 25 }])
  })

  it('soma por tarefa, da que levou mais tempo para a que levou menos', () => {
    expect(
      tempoPorTarefa([
        { titulo: 'A', minutos: 25 },
        { titulo: 'B', minutos: 50 },
        { titulo: 'A', minutos: 25 },
        { titulo: 'C', minutos: 10 }
      ])
    ).toEqual([
      { titulo: 'A', minutos: 50, sessoes: 2 },
      { titulo: 'B', minutos: 50, sessoes: 1 },
      { titulo: 'C', minutos: 10, sessoes: 1 }
    ])
  })

  it('o resumo do dia traz a tabela "Tempo por tarefa"', () => {
    const resumo: ResumoDoDia = {
      dia: '2026-11-30',
      concluidas: [],
      adiadas: 0,
      pomodoros: 3,
      focoMinutos: 75,
      pausaMinutos: 0,
      lancheMinutos: 0,
      almocoMinutos: 0,
      tempoPorTarefa: [
        { titulo: 'Relatório | faturamento', minutos: 125, sessoes: 5 },
        { titulo: 'Ler e-mails', minutos: 20, sessoes: 1 }
      ],
      tempoPorProjeto: [],
      lembretes: {}
    }
    const bloco = blocoDoResumo(resumo)
    expect(bloco).toContain('### Tempo por tarefa')
    expect(bloco).toContain('| Relatório \\| faturamento | 2 h 5 min | 5 |')
    expect(bloco).toContain('| Ler e-mails | 20 min | 1 |')
    expect(blocoDoResumo({ ...resumo, tempoPorTarefa: [] })).not.toContain('Tempo por tarefa')
  })
})

describe('sessões gravadas no cofre', () => {
  it('registrarSessaoNoDiario grava no diário do dia e o resumo soma por tarefa', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'orbi-sessoes-'))
    try {
      prepararCofre(pasta)
      const s = (ini: number, min: number, tarefa: string): SessaoDeFoco => ({
        inicioMs: T0 + ini * MIN,
        fimMs: T0 + (ini + min) * MIN,
        tarefa
      })
      expect(registrarSessaoNoDiario(pasta, s(0, 25, 'Relatório'))).toBe(true)
      registrarSessaoNoDiario(pasta, s(30, 25, 'Relatório'))
      registrarSessaoNoDiario(pasta, s(60, 20, 'Mensagens'))
      expect(calcularResumo(pasta, '2026-11-30').tempoPorTarefa).toEqual([
        { titulo: 'Relatório', minutos: 50, sessoes: 2 },
        { titulo: 'Mensagens', minutos: 20, sessoes: 1 }
      ])
      expect(calcularResumo(pasta, '2026-11-29').tempoPorTarefa).toEqual([])
    } finally {
      rmSync(pasta, { recursive: true, force: true })
    }
  })
})

describe('tempo por projeto', () => {
  const projetos = new Map([
    ['A', 'Alfa'],
    ['B', 'Alfa'],
    ['C', 'Beta | gama']
  ])

  it('soma as sessões das tarefas de cada projeto; o que não tem projeto fica por último', () => {
    expect(
      tempoPorProjeto(
        [
          { titulo: 'A', minutos: 25 },
          { titulo: 'Solta', minutos: 90 },
          { titulo: 'C', minutos: 40 },
          { titulo: 'B', minutos: 25 }
        ],
        projetos
      )
    ).toEqual([
      { projeto: 'Alfa', minutos: 50, sessoes: 2 },
      { projeto: 'Beta | gama', minutos: 40, sessoes: 1 },
      { projeto: null, minutos: 90, sessoes: 1 }
    ])
  })

  it('sem nenhuma sessão de projeto, não há seção', () => {
    expect(tempoPorProjeto([{ titulo: 'Solta', minutos: 25 }], projetos)).toEqual([])
    expect(tempoPorProjeto([], projetos)).toEqual([])
  })

  it('o bloco do resumo traz a tabela e escapa o "|" do nome', () => {
    const resumo: ResumoDoDia = {
      dia: '2026-11-30',
      concluidas: [],
      adiadas: 0,
      pomodoros: 3,
      focoMinutos: 75,
      pausaMinutos: 0,
      lancheMinutos: 0,
      almocoMinutos: 0,
      tempoPorTarefa: [],
      tempoPorProjeto: [
        { projeto: 'Beta | gama', minutos: 125, sessoes: 5 },
        { projeto: null, minutos: 20, sessoes: 1 }
      ],
      lembretes: {}
    }
    const bloco = blocoDoResumo(resumo)
    expect(bloco).toContain('### Tempo por projeto')
    expect(bloco).toContain('| Beta \\| gama | 2 h 5 min | 5 |')
    expect(bloco).toContain('| Sem projeto | 20 min | 1 |')
    expect(blocoDoResumo({ ...resumo, tempoPorProjeto: [] })).not.toContain('Tempo por projeto')
  })

  it('o resumo do dia usa o projeto que a tarefa tem no cofre', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'orbi-sessoes-proj-'))
    try {
      prepararCofre(pasta)
      criarTarefa(pasta, { titulo: 'Relatório', projeto: 'Alfa' })
      const s = (ini: number, min: number, tarefa: string): SessaoDeFoco => ({
        inicioMs: T0 + ini * MIN,
        fimMs: T0 + (ini + min) * MIN,
        tarefa
      })
      registrarSessaoNoDiario(pasta, s(0, 25, 'Relatório'))
      registrarSessaoNoDiario(pasta, s(30, 20, 'Outra coisa'))
      expect(calcularResumo(pasta, '2026-11-30').tempoPorProjeto).toEqual([
        { projeto: 'Alfa', minutos: 25, sessoes: 1 },
        { projeto: null, minutos: 20, sessoes: 1 }
      ])
    } finally {
      rmSync(pasta, { recursive: true, force: true })
    }
  })
})
