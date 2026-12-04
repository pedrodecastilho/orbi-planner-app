import { describe, expect, it } from 'vitest'
import { descreverAtualizacao, podeInstalarAgora, versaoValida } from '../src/shared/atualizacao'
import type { EstadoDoRelogio, Fase } from '../src/shared/relogio'

function relogio(fase: Fase, correndo = false): EstadoDoRelogio {
  return {
    fase,
    ciclo: 1,
    voltas: 4,
    correndo,
    fimEm: null,
    restanteMs: 25 * 60_000,
    duracaoMs: 25 * 60_000,
    minutosDaFase: 25,
    pausadoPor: null,
    lembretes: [],
    bloco: fase === 'bloco' ? 'lanche' : null
  }
}

describe('podeInstalarAgora', () => {
  it('deixa reiniciar com o relógio parado', () => {
    expect(podeInstalarAgora(relogio('parado'))).toBe(true)
  })

  it('deixa reiniciar quando ainda não há estado do relógio', () => {
    expect(podeInstalarAgora(null)).toBe(true)
  })

  it('não reinicia no meio de um foco, rodando ou pausado', () => {
    expect(podeInstalarAgora(relogio('foco', true))).toBe(false)
    expect(podeInstalarAgora(relogio('foco', false))).toBe(false)
  })

  it('não reinicia em pausa, na espera para voltar nem em bloco', () => {
    expect(podeInstalarAgora(relogio('pausa', true))).toBe(false)
    expect(podeInstalarAgora(relogio('pausa-longa', true))).toBe(false)
    expect(podeInstalarAgora(relogio('espera-volta'))).toBe(false)
    expect(podeInstalarAgora(relogio('bloco', true))).toBe(false)
  })
})

describe('descreverAtualizacao', () => {
  it('não diz nada quando não há atualização', () => {
    expect(descreverAtualizacao({ tipo: 'nada' })).toBeNull()
  })

  it('diz a versão ao baixar e ao ficar pronta', () => {
    expect(descreverAtualizacao({ tipo: 'baixando', versao: '1.3.1' })).toBe(
      'Baixando a versão 1.3.1…'
    )
    expect(descreverAtualizacao({ tipo: 'pronta', versao: '1.3.1' })).toBe('Versão 1.3.1 pronta.')
  })
})

describe('versaoValida', () => {
  it('aceita versões simples', () => {
    expect(versaoValida('1.3.1')).toBe('1.3.1')
    expect(versaoValida('2.0.0-beta.1')).toBe('2.0.0-beta.1')
  })

  it('recusa o que não é um texto de versão', () => {
    expect(versaoValida('')).toBeNull()
    expect(versaoValida('1.3')).toBeNull()
    expect(versaoValida('<b>1.3.1</b>')).toBeNull()
    expect(versaoValida('1.3.1; rm -rf')).toBeNull()
    expect(versaoValida(undefined)).toBeNull()
    expect(versaoValida(131)).toBeNull()
  })
})
