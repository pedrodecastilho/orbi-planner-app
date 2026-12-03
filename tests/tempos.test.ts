import { describe, expect, it } from 'vitest'
import {
  alternar,
  avancar,
  CONFIGURACAO_PADRAO,
  iniciarBloco,
  novoRelogio,
  voltarAoFoco
} from '../src/main/pomodoro/motor'
import { RastreadorDeTempos, tipoDeTempo } from '../src/main/pomodoro/tempos'
import {
  blocoDoResumo,
  comMaisTempo,
  lerTemposDoDiario,
  registrarTempoNoDiario
} from '../src/main/cofre/diario'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { frasesDosTempos, type ResumoDoDia } from '../src/shared/resumo'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const MIN = 60_000
const config = CONFIGURACAO_PADRAO
const T0 = new Date(2026, 10, 30, 9, 15, 0).getTime()

function foco(): ReturnType<typeof novoRelogio> {
  return alternar(novoRelogio(config), config, T0)
}

describe('rastreador de tempos: pausa, lanche e almoço', () => {
  it('a pausa que acaba sozinha conta a duração inteira', () => {
    const t = new RastreadorDeTempos()
    const fimDoFoco = avancar(foco(), config, T0 + 25 * MIN)
    expect(t.observar(foco(), fimDoFoco.estado, T0 + 25 * MIN)).toBeNull()
    const fimDaPausa = avancar(fimDoFoco.estado, config, T0 + 31 * MIN) // o relógio só percebeu 1 min depois
    const trecho = t.observar(fimDoFoco.estado, fimDaPausa.estado, T0 + 31 * MIN)
    expect(trecho).toEqual({ tipo: 'pausa', inicioMs: T0 + 25 * MIN, fimMs: T0 + 30 * MIN })
  })

  it('voltar ao foco antes do fim da pausa conta só o que durou', () => {
    const t = new RastreadorDeTempos()
    const pausa = avancar(foco(), config, T0 + 25 * MIN).estado
    t.observar(foco(), pausa, T0 + 25 * MIN)
    const volta = voltarAoFoco(pausa, config, T0 + 27 * MIN)
    expect(t.observar(pausa, volta, T0 + 27 * MIN)).toEqual({
      tipo: 'pausa',
      inicioMs: T0 + 25 * MIN,
      fimMs: T0 + 27 * MIN
    })
  })

  it('lanche finalizado antes conta o que durou; bloco não iniciado não conta', () => {
    const t = new RastreadorDeTempos()
    const escolhido = iniciarBloco(foco(), config, 'lanche', T0 + 10 * MIN)
    expect(tipoDeTempo(escolhido)).toBeNull()
    expect(t.observar(foco(), escolhido, T0 + 10 * MIN)).toBeNull()
    const lanche = alternar(escolhido, config, T0 + 11 * MIN)
    expect(t.observar(escolhido, lanche, T0 + 11 * MIN)).toBeNull()
    const volta = voltarAoFoco(lanche, config, T0 + 19 * MIN)
    expect(t.observar(lanche, volta, T0 + 19 * MIN)).toEqual({
      tipo: 'lanche',
      inicioMs: T0 + 11 * MIN,
      fimMs: T0 + 19 * MIN
    })
  })

  it('a rotina da manhã não conta como lanche, pausa nem almoço', () => {
    const t = new RastreadorDeTempos()
    const rotina = alternar(iniciarBloco(novoRelogio(config), config, 'rotina', T0), config, T0)
    expect(tipoDeTempo(rotina)).toBeNull()
    expect(t.observar(novoRelogio(config), rotina, T0)).toBeNull()
    expect(t.observar(rotina, novoRelogio(config), T0 + 10 * MIN)).toBeNull()
  })

  it('ao fechar o Orbi no meio do almoço, o trecho acaba agora', () => {
    const t = new RastreadorDeTempos()
    const almoco = alternar(iniciarBloco(novoRelogio(config), config, 'almoco', T0), config, T0)
    t.observar(novoRelogio(config), almoco, T0)
    expect(t.encerrar(T0 + 40 * MIN)).toEqual({
      tipo: 'almoco',
      inicioMs: T0,
      fimMs: T0 + 40 * MIN
    })
    expect(t.encerrar(T0 + 50 * MIN)).toBeNull()
  })

  it('aberto com a pausa já correndo, conta daqui para a frente', () => {
    const t = new RastreadorDeTempos()
    const pausa = avancar(foco(), config, T0 + 25 * MIN).estado
    t.comecarEm(pausa, T0 + 27 * MIN)
    expect(t.encerrar(T0 + 29 * MIN)).toMatchObject({ tipo: 'pausa', fimMs: T0 + 29 * MIN })
  })
})

describe('diário: tempos de pausa, lanche e almoço', () => {
  const resumo: ResumoDoDia = {
    dia: '2026-11-30',
    concluidas: [],
    adiadas: 0,
    pomodoros: 7,
    focoMinutos: 175,
    pausaMinutos: 35,
    lancheMinutos: 15,
    almocoMinutos: 60,
    tempoPorTarefa: [],
    tempoPorProjeto: [],
    lembretes: {}
  }

  it('soma os minutos de cada tipo no frontmatter, sem apagar o resto', () => {
    let t = comMaisTempo(null, '2026-11-30', 'pausa', 5)
    t = comMaisTempo(t, '2026-11-30', 'pausa', 5)
    t = comMaisTempo(t, '2026-11-30', 'lanche', 12)
    expect(lerTemposDoDiario(t)).toEqual({ pausaMinutos: 10, lancheMinutos: 12, almocoMinutos: 0 })
    expect(t).toContain('data: 2026-11-30')
  })

  it('a frase e o bloco do resumo mostram foco, pausa, lanche e almoço', () => {
    expect(frasesDosTempos(resumo)).toBe(
      'Foco 2 h 55 min · Pausa 35 min · Lanche 15 min · Almoço 1 h'
    )
    expect(blocoDoResumo(resumo)).toContain(
      'Foco 2 h 55 min · Pausa 35 min · Lanche 15 min · Almoço 1 h.'
    )
  })

  it('registra o trecho no diário do dia em que acabou (arredonda os minutos)', () => {
    const cofre = mkdtempSync(join(tmpdir(), 'orbi-tempos-'))
    try {
      prepararCofre(cofre)
      const trecho = { tipo: 'lanche' as const, inicioMs: T0, fimMs: T0 + 14 * MIN + 40_000 }
      registrarTempoNoDiario(cofre, trecho)
      registrarTempoNoDiario(cofre, { ...trecho, tipo: 'pausa', fimMs: T0 + 5 * MIN })
      const dia = '2026-11-30'
      const texto = readFileSync(join(cofre, 'Orbi', 'Diario', `${dia}.md`), 'utf8')
      expect(lerTemposDoDiario(texto)).toEqual({
        pausaMinutos: 5,
        lancheMinutos: 15,
        almocoMinutos: 0
      })
    } finally {
      rmSync(cofre, { recursive: true, force: true })
    }
  })
})
