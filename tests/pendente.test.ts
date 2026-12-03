import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  alternar,
  avancar,
  CONFIGURACAO_PADRAO,
  iniciarBloco,
  novoRelogio,
  retomarFocoGuardado
} from '../src/main/pomodoro/motor'
import { gravarRelogio, lerRelogioGuardado } from '../src/main/pomodoro/guardado'
import {
  apagarPendente,
  focoEmAberto,
  gravarPendente,
  lerPendente,
  pendenteDoRelogioGuardado,
  pendenteParaPerguntar
} from '../src/main/pomodoro/pendente'
import { Relogio } from '../src/main/pomodoro/relogio'

const MIN = 60_000
const config = CONFIGURACAO_PADRAO
// 16h de ontem e 9h15 de hoje, em horário local.
const ONTEM = new Date(2026, 11, 2, 16, 0, 0).getTime()
const HOJE = new Date(2026, 11, 3, 9, 15, 0).getTime()
const tarefa = { arquivo: 'Relatório.md', titulo: 'Relatório' }

describe('foco em aberto', () => {
  it('foco contando: falta o que sobra até o fim; pausado: o que estava guardado', () => {
    const contando = alternar(novoRelogio(config), config, ONTEM)
    expect(focoEmAberto(contando, ONTEM + 10 * MIN)).toMatchObject({
      restanteMs: 15 * MIN,
      ciclo: 1
    })
    const pausado = alternar(contando, config, ONTEM + 5 * MIN)
    expect(focoEmAberto(pausado, ONTEM + 60 * MIN)?.restanteMs).toBe(20 * MIN)
  })

  it('o foco que um bloco interrompeu também está em aberto', () => {
    const foco = alternar(novoRelogio(config), config, ONTEM)
    const bloco = iniciarBloco(foco, config, 'almoco', ONTEM + 10 * MIN)
    expect(focoEmAberto(bloco, ONTEM + 20 * MIN)?.restanteMs).toBe(15 * MIN)
  })

  it('parado, em pausa ou com o tempo acabado não há foco em aberto', () => {
    expect(focoEmAberto(novoRelogio(config), ONTEM)).toBeNull()
    const foco = alternar(novoRelogio(config), config, ONTEM)
    const pausa = avancar(foco, config, ONTEM + 25 * MIN).estado
    expect(focoEmAberto(pausa, ONTEM + 26 * MIN)).toBeNull()
    expect(focoEmAberto(foco, ONTEM + 25 * MIN)).toBeNull()
  })
})

describe('pendente do relógio guardado', () => {
  const foco = alternar(novoRelogio(config), config, ONTEM)

  it('foco contando quando o Orbi foi fechado: o pendente tem o que faltava naquela hora', () => {
    const p = pendenteDoRelogioGuardado({ estado: foco, vistoEm: ONTEM + 10 * MIN, tarefa }, HOJE)
    expect(p).toEqual({
      dia: '2026-12-02',
      tarefa,
      foco: { ciclo: 1, restanteMs: 15 * MIN, duracaoMs: 25 * MIN, minutosDaFase: 25 }
    })
  })

  it('o que foi guardado hoje não é pendente (o relógio restaura normalmente)', () => {
    expect(
      pendenteDoRelogioGuardado({ estado: foco, vistoEm: HOJE - 5 * MIN, tarefa }, HOJE)
    ).toBeNull()
  })

  it('sem tarefa guardada, sem arquivo ou com o relógio parado, não há pendente', () => {
    expect(
      pendenteDoRelogioGuardado({ estado: foco, vistoEm: ONTEM, tarefa: null }, HOJE)
    ).toBeNull()
    expect(pendenteDoRelogioGuardado(null, HOJE)).toBeNull()
    expect(
      pendenteDoRelogioGuardado({ estado: novoRelogio(config), vistoEm: ONTEM, tarefa }, HOJE)
    ).toBeNull()
  })
})

describe('pendente.json', () => {
  let pasta: string
  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'orbi-pendente-'))
  })
  afterEach(() => {
    rmSync(pasta, { recursive: true, force: true })
  })
  const pendente = {
    dia: '2026-12-02',
    tarefa,
    foco: { ciclo: 2, restanteMs: 12 * MIN, duracaoMs: 25 * MIN, minutosDaFase: 25 }
  }

  it('grava, lê e apaga', () => {
    expect(lerPendente(pasta)).toBeNull()
    gravarPendente(pasta, pendente)
    expect(lerPendente(pasta)).toEqual(pendente)
    apagarPendente(pasta)
    expect(lerPendente(pasta)).toBeNull()
  })

  it('só pergunta pelo pendente de um dia anterior', () => {
    gravarPendente(pasta, pendente)
    expect(pendenteParaPerguntar(pasta, '2026-12-02')).toBeNull()
    expect(pendenteParaPerguntar(pasta, '2026-12-03')).toEqual(pendente)
  })

  it('arquivo estranho é ignorado', () => {
    writeFileSync(join(pasta, 'pendente.json'), '{"dia": 5}', 'utf8')
    expect(lerPendente(pasta)).toBeNull()
  })

  it('o relógio guardado leva a tarefa junto', () => {
    const foco = alternar(novoRelogio(config), config, ONTEM)
    gravarRelogio(pasta, foco, ONTEM + MIN, tarefa)
    expect(lerRelogioGuardado(pasta)?.tarefa).toEqual(tarefa)
    gravarRelogio(pasta, foco, ONTEM + MIN)
    expect(lerRelogioGuardado(pasta)?.tarefa ?? null).toBeNull()
  })
})

describe('continuar o foco pendente', () => {
  const foco = { ciclo: 2, restanteMs: 12 * MIN, duracaoMs: 25 * MIN, minutosDaFase: 25 }

  it('o relógio parado vira o foco pausado, com o tempo que faltava', () => {
    const e = retomarFocoGuardado(novoRelogio(config), config, foco)
    expect(e).toMatchObject({
      fase: 'foco',
      ciclo: 2,
      correndo: false,
      restanteMs: 12 * MIN,
      pausadoPor: 'voce'
    })
    // Retomar (Espaço) continua dos 12 minutos.
    expect(alternar(e, config, HOJE).fimEm).toBe(HOJE + 12 * MIN)
  })

  it('se o relógio já está em outra coisa, não muda nada', () => {
    const contando = alternar(novoRelogio(config), config, HOJE)
    expect(retomarFocoGuardado(contando, config, foco)).toBe(contando)
  })

  it('a classe Relogio aceita o pedido e só muda se estiver parado', () => {
    let agora = HOJE
    const r = new Relogio({
      lerConfiguracao: () => config,
      aoMudar: () => {},
      aoAcontecer: () => {},
      agora: () => agora
    })
    r.retomarFoco(foco)
    expect(r.estadoAtual()).toMatchObject({ fase: 'foco', restanteMs: 12 * MIN })
    agora += MIN
    r.retomarFoco({ ...foco, restanteMs: 5 * MIN })
    expect(r.estadoAtual().restanteMs).toBe(12 * MIN)
  })
})
