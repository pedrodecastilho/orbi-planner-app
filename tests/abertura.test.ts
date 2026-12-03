import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ehAPrimeiraAberturaDoDia, lerDiaDaUltimaAbertura } from '../src/main/abertura'
import { deveAbrirNaRotina } from '../src/renderer/src/relogio'
import {
  alternar,
  CONFIGURACAO_PADRAO,
  iniciarBloco,
  novoRelogio
} from '../src/main/pomodoro/motor'

const config = CONFIGURACAO_PADRAO
const T0 = new Date(2026, 11, 3, 9, 0, 0).getTime()

describe('primeira abertura do dia', () => {
  let pasta: string
  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'orbi-abertura-'))
  })
  afterEach(() => {
    rmSync(pasta, { recursive: true, force: true })
  })

  it('a primeira do dia diz sim; as seguintes, não', () => {
    expect(ehAPrimeiraAberturaDoDia(pasta, '2026-12-03')).toBe(true)
    expect(lerDiaDaUltimaAbertura(pasta)).toBe('2026-12-03')
    expect(ehAPrimeiraAberturaDoDia(pasta, '2026-12-03')).toBe(false)
  })

  it('no dia seguinte volta a ser a primeira', () => {
    ehAPrimeiraAberturaDoDia(pasta, '2026-12-03')
    expect(ehAPrimeiraAberturaDoDia(pasta, '2026-12-04')).toBe(true)
  })

  it('arquivo estranho conta como nunca aberto', () => {
    writeFileSync(join(pasta, 'abertura.json'), 'isto não é json', 'utf8')
    expect(lerDiaDaUltimaAbertura(pasta)).toBeNull()
    expect(ehAPrimeiraAberturaDoDia(pasta, '2026-12-03')).toBe(true)
  })

  it('sem conseguir gravar, não abre na rotina', () => {
    writeFileSync(join(pasta, 'arquivo.txt'), 'x', 'utf8') // um arquivo no lugar da pasta de dados
    expect(ehAPrimeiraAberturaDoDia(join(pasta, 'arquivo.txt', 'dentro'), '2026-12-03')).toBe(false)
  })
})

describe('abrir na Rotina da manhã', () => {
  const porFazer = [{ concluida: true }, { concluida: false }]
  const parado = novoRelogio(config)

  it('na primeira abertura, com itens por fazer, abre na rotina', () => {
    expect(deveAbrirNaRotina(true, porFazer, parado)).toBe(true)
  })

  it('tem prioridade sobre um pomodoro pausado', () => {
    const pausado = alternar(alternar(parado, config, T0), config, T0 + 60_000)
    expect(pausado.fase).toBe('foco')
    expect(deveAbrirNaRotina(true, porFazer, pausado)).toBe(true)
  })

  it('só na primeira abertura do dia', () => {
    expect(deveAbrirNaRotina(false, porFazer, parado)).toBe(false)
  })

  it('com a rotina toda feita, ou sem itens, abre no foco', () => {
    expect(deveAbrirNaRotina(true, [{ concluida: true }], parado)).toBe(false)
    expect(deveAbrirNaRotina(true, [], parado)).toBe(false)
  })

  it('se o relógio já está num bloco, não mexe', () => {
    const lanche = iniciarBloco(parado, config, 'lanche', T0)
    expect(deveAbrirNaRotina(true, porFazer, lanche)).toBe(false)
  })
})
