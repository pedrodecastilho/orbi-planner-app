import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  alternar,
  CONFIGURACAO_PADRAO,
  iniciarBloco,
  novoRelogio,
  type EventoDoRelogio
} from '../src/main/pomodoro/motor'
import { gravarRelogio, lerRelogioGuardado, restaurar } from '../src/main/pomodoro/guardado'
import { Relogio } from '../src/main/pomodoro/relogio'

const MIN = 60_000
const config = CONFIGURACAO_PADRAO
// 9h15 de hoje, em horário local.
const T0 = new Date(2026, 10, 30, 9, 15, 0).getTime()

describe('relógio guardado: gravar e ler', () => {
  let pasta: string
  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'orbi-relogio-'))
  })
  afterEach(() => {
    rmSync(pasta, { recursive: true, force: true })
  })

  it('grava e lê de volta o mesmo estado', () => {
    const e = alternar(novoRelogio(config), config, T0)
    expect(lerRelogioGuardado(pasta)).toBeNull()
    gravarRelogio(pasta, e, T0 + MIN)
    expect(lerRelogioGuardado(pasta)).toEqual({ estado: e, vistoEm: T0 + MIN })
  })

  it('arquivo estranho vira nulo', () => {
    writeFileSync(join(pasta, 'relogio.json'), 'lixo', 'utf8')
    expect(lerRelogioGuardado(pasta)).toBeNull()
    writeFileSync(join(pasta, 'relogio.json'), '{"estado":{"fase":"voando"},"vistoEm":1}', 'utf8')
    expect(lerRelogioGuardado(pasta)).toBeNull()
    writeFileSync(join(pasta, 'relogio.json'), '{"estado":null}', 'utf8')
    expect(lerRelogioGuardado(pasta)).toBeNull()
  })
})

describe('relógio guardado: restaurar ao abrir', () => {
  it('sem nada guardado, começa do zero', () => {
    expect(restaurar(null, T0)).toBeNull()
  })

  it('foco contando volta pausado, com o que faltava quando o Orbi foi visto (o tempo fechado não conta)', () => {
    const foco = alternar(novoRelogio(config), config, T0) // termina às T0 + 25 min
    const volta = restaurar({ estado: foco, vistoEm: T0 + 10 * MIN }, T0 + 3 * 60 * MIN)
    expect(volta).toMatchObject({
      fase: 'foco',
      correndo: false,
      fimEm: null,
      restanteMs: 15 * MIN,
      pausadoPor: 'reinicio'
    })
  })

  it('foco pausado por você, parado e ciclo do dia voltam como estavam', () => {
    let foco = alternar(novoRelogio(config), config, T0)
    foco = alternar(foco, config, T0 + 5 * MIN) // pausado
    expect(restaurar({ estado: foco, vistoEm: T0 + 6 * MIN }, T0 + 60 * MIN)).toEqual(foco)
    const parado = { ...novoRelogio(config), ciclo: 3 }
    expect(restaurar({ estado: parado, vistoEm: T0 }, T0 + MIN)).toEqual(parado)
  })

  it('bloco do dia continua (mede tempo de relógio de parede)', () => {
    const lanche = iniciarBloco(novoRelogio(config), config, 'lanche', T0)
    expect(restaurar({ estado: lanche, vistoEm: T0 + 5 * MIN }, T0 + 8 * MIN)).toEqual(lanche)
  })

  it('de outro dia, começa do zero', () => {
    const foco = alternar(novoRelogio(config), config, T0)
    const ontem = T0 - 24 * 60 * MIN
    expect(restaurar({ estado: foco, vistoEm: ontem }, T0)).toBeNull()
  })

  it('o Relogio começa do estado restaurado e avisa o fim do bloco que passou enquanto estava fechado', () => {
    const lanche = alternar(iniciarBloco(novoRelogio(config), config, 'lanche', T0), config, T0) // termina T0 + 15 min
    const eventos: EventoDoRelogio[] = []
    let agora = T0 + 20 * MIN
    const r = new Relogio({
      estadoInicial: lanche,
      lerConfiguracao: () => config,
      aoMudar: () => {},
      aoAcontecer: (evento) => eventos.push(evento),
      agora: () => agora
    })
    expect(r.estadoAtual().fase).toBe('bloco')
    agora += 500
    r.andar()
    expect(eventos).toEqual([{ tipo: 'fim-do-bloco', bloco: 'lanche' }])
    expect(r.estadoAtual().fase).toBe('parado')
  })
})

describe('relógio guardado: foco interrompido por um bloco', () => {
  let pasta: string
  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'orbi-relogio-'))
  })
  afterEach(() => {
    rmSync(pasta, { recursive: true, force: true })
  })

  it('o foco guardado pelo bloco sobrevive a fechar e abrir o Orbi', () => {
    const foco = alternar(novoRelogio(config), config, T0)
    const bloco = iniciarBloco(foco, config, 'lanche', T0 + 10 * MIN)
    gravarRelogio(pasta, bloco, T0 + 11 * MIN)
    const lido = lerRelogioGuardado(pasta)
    expect(lido?.estado.interrompido).toEqual({
      ciclo: 1,
      restanteMs: 15 * MIN,
      duracaoMs: 25 * MIN,
      minutosDaFase: 25
    })
  })

  it('arquivo antigo, sem o campo, abre como bloco sem foco interrompido', () => {
    const bloco = iniciarBloco(novoRelogio(config), config, 'lanche', T0)
    const { interrompido, ...semCampo } = bloco
    void interrompido
    writeFileSync(
      join(pasta, 'relogio.json'),
      JSON.stringify({ estado: semCampo, vistoEm: T0 }),
      'utf8'
    )
    expect(lerRelogioGuardado(pasta)?.estado.interrompido).toBeNull()
  })
})
