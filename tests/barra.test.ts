import { describe, expect, it } from 'vitest'
import {
  alternar,
  avancar,
  iniciarBloco,
  novoRelogio,
  CONFIGURACAO_PADRAO
} from '../src/main/pomodoro/motor'
import { estadoDaBarra } from '../src/main/barra/estado'
import { desenharSelo, TAMANHO_DO_SELO } from '../src/main/barra/selo'

const MIN = 60_000
const T0 = 1_000_000_000_000
const config = CONFIGURACAO_PADRAO

describe('botão na barra de tarefas', () => {
  it('parado: só a marca, sem selo e sem progresso', () => {
    const b = estadoDaBarra(novoRelogio(config), 'Revisar relatório', T0)
    expect(b.selo).toBeNull()
    expect(b.modo).toBe('nenhum')
    expect(b.dica).toBe('Orbi · Revisar relatório')
  })

  it('foco correndo: selo âmbar cheio e progresso normal, com tarefa e tempo na dica', () => {
    const e = alternar(novoRelogio(config), config, T0)
    const b = estadoDaBarra(e, 'Revisar relatório', T0 + 5 * MIN)
    expect(b.selo).toEqual({ cor: 'foco', vazado: false })
    expect(b.modo).toBe('normal')
    expect(b.progresso).toBe(0.2)
    expect(b.dica).toBe('Revisar relatório · 20:00')
  })

  it('foco pausado: selo âmbar vazado e progresso amarelo', () => {
    let e = alternar(novoRelogio(config), config, T0)
    e = alternar(e, config, T0 + 10 * MIN)
    const b = estadoDaBarra(e, 'Revisar relatório', T0 + 30 * MIN)
    expect(b.selo).toEqual({ cor: 'foco', vazado: true })
    expect(b.modo).toBe('pausado')
    expect(b.dica).toBe('Revisar relatório · pausado em 15:00')
  })

  it('pausa: selo verde; a espera depois da pausa tem selo verde vazado e sem progresso', () => {
    const { estado } = avancar(alternar(novoRelogio(config), config, T0), config, T0 + 25 * MIN)
    const pausa = estadoDaBarra(estado, null, T0 + 26 * MIN)
    expect(pausa.selo).toEqual({ cor: 'pausa', vazado: false })
    expect(pausa.modo).toBe('normal')
    expect(pausa.dica).toBe('Pausa · 04:00')
    const espera = avancar(estado, config, T0 + 30 * MIN).estado
    const b = estadoDaBarra(espera, null, T0 + 31 * MIN)
    expect(b.selo).toEqual({ cor: 'pausa', vazado: true })
    expect(b.modo).toBe('nenhum')
  })

  it('sem tarefa, a dica diz "Nada em foco"', () => {
    const e = alternar(novoRelogio(config), config, T0)
    expect(estadoDaBarra(e, null, T0).dica).toBe('Nada em foco · 25:00')
  })
})

describe('selo do ícone', () => {
  const pixel = (b: Buffer, x: number, y: number): number[] => {
    const i = (y * TAMANHO_DO_SELO + x) * 4
    return [b[i + 2], b[i + 1], b[i], b[i + 3]] // R, G, B, A (o buffer é BGRA)
  }
  it('tem 16 x 16 pixels BGRA', () => {
    expect(desenharSelo('foco', false).length).toBe(16 * 16 * 4)
  })
  it('cheio: miolo na cor do estado; cantos transparentes', () => {
    const b = desenharSelo('foco', false)
    expect(pixel(b, 8, 8)).toEqual([0xc8, 0x74, 0x1f, 255])
    expect(pixel(b, 0, 0)[3]).toBe(0)
  })
  it('vazado: miolo branco, anel na cor', () => {
    const b = desenharSelo('pausa', true)
    expect(pixel(b, 8, 8)).toEqual([255, 255, 255, 255])
    expect(pixel(b, 8, 3)).toEqual([0x45, 0x7a, 0x53, 255])
  })
})

describe('botão na barra: blocos do dia', () => {
  it('rotina em violeta e lanche em rosa, com o nome do bloco na dica', () => {
    const rotina = alternar(iniciarBloco(novoRelogio(config), config, 'rotina', T0), config, T0)
    const r = estadoDaBarra(rotina, null, T0 + 5 * MIN)
    expect(r.selo).toEqual({ cor: 'rotina', vazado: false })
    expect(r.dica).toBe('Rotina da manhã · 10:00')
    const lanche = alternar(iniciarBloco(novoRelogio(config), config, 'lanche', T0), config, T0)
    expect(estadoDaBarra(lanche, null, T0).selo).toEqual({ cor: 'refeicao', vazado: false })
  })
})
