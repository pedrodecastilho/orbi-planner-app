import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  barraDaMinima,
  gravarPosicao,
  lerPosicao,
  LADO_DA_MINIMA,
  minimaDaBarra,
  pontoNaJanela,
  passoDaAnimacao,
  posicaoVisivel,
  tamanhoDiferente,
  yDaBarra,
  yDaJanelaPelaBarra
} from '../src/main/posicao'
import { conferirPedido, CONFIGURACOES_PADRAO } from '../src/shared/configuracoes'
import { lerConfiguracoesDoTexto } from '../src/main/cofre/configuracoes'

describe('posição da janela', () => {
  let pasta: string
  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'orbi-posicao-'))
  })
  afterEach(() => {
    rmSync(pasta, { recursive: true, force: true })
  })

  it('grava e lê de volta', () => {
    expect(lerPosicao(pasta)).toBeNull()
    gravarPosicao(pasta, { x: 120, y: -30 })
    expect(lerPosicao(pasta)).toEqual({ x: 120, y: -30 })
  })

  it('arquivo estranho vira nulo', () => {
    writeFileSync(join(pasta, 'janela.json'), '{"x":"a","y":1}', 'utf8')
    expect(lerPosicao(pasta)).toBeNull()
    writeFileSync(join(pasta, 'janela.json'), 'lixo', 'utf8')
    expect(lerPosicao(pasta)).toBeNull()
  })

  const tela = { x: 0, y: 0, width: 1920, height: 1040 }
  const segunda = { x: 1920, y: 0, width: 1280, height: 1024 }

  it('visível numa tela', () => {
    expect(posicaoVisivel({ x: 100, y: 100 }, 360, 560, [tela])).toBe(true)
    expect(posicaoVisivel({ x: 1900, y: 100 }, 360, 560, [tela, segunda])).toBe(true)
  })

  it('o monitor onde ela estava sumiu: não vale', () => {
    expect(posicaoVisivel({ x: 2500, y: 100 }, 360, 560, [tela])).toBe(false)
    expect(posicaoVisivel({ x: 1850, y: 100 }, 360, 560, [tela])).toBe(false) // só 70 px à vista
    expect(posicaoVisivel({ x: 100, y: 1030 }, 360, 560, [tela])).toBe(false)
  })
})

describe('configurações da janela', () => {
  it('padrão: recolhe ao perder o foco; não inicia com o Windows', () => {
    expect(CONFIGURACOES_PADRAO.recolherAoPerderOFoco).toBe(true)
    expect(CONFIGURACOES_PADRAO.iniciarComWindows).toBe(false)
  })

  it('aceita os dois interruptores e recusa valor que não é verdadeiro/falso', () => {
    expect(conferirPedido({ iniciarComWindows: true, recolherAoPerderOFoco: false })).toEqual({
      ok: true,
      valor: { iniciarComWindows: true, recolherAoPerderOFoco: false }
    })
    expect(conferirPedido({ iniciarComWindows: 'sim' })).toMatchObject({ ok: false })
  })

  it('lê os campos do arquivo', () => {
    const t = '---\niniciar_com_o_windows: true\nrecolher_ao_perder_o_foco: false\n---\n'
    expect(lerConfiguracoesDoTexto(t)).toMatchObject({
      iniciarComWindows: true,
      recolherAoPerderOFoco: false
    })
  })
})

describe('janela: sempre por cima e direção da expansão', () => {
  it('os padrões são sempre por cima e expandir para cima', () => {
    expect(CONFIGURACOES_PADRAO.semprePorCima).toBe(true)
    expect(CONFIGURACOES_PADRAO.expandirPara).toBe('cima')
  })

  it('confere o pedido', () => {
    expect(conferirPedido({ semprePorCima: false, expandirPara: 'baixo' })).toEqual({
      ok: true,
      valor: { semprePorCima: false, expandirPara: 'baixo' }
    })
    expect(conferirPedido({ expandirPara: 'lado' })).toMatchObject({ ok: false })
    expect(conferirPedido({ semprePorCima: 'sim' })).toMatchObject({ ok: false })
  })

  it('lê do texto e usa o padrão se estiver inválido', () => {
    expect(
      lerConfiguracoesDoTexto('---\nsempre_por_cima: false\nexpandir_para: baixo\n---\n')
    ).toMatchObject({ semprePorCima: false, expandirPara: 'baixo' })
    expect(lerConfiguracoesDoTexto('---\nexpandir_para: lado\n---\n')).toMatchObject({
      semprePorCima: true,
      expandirPara: 'cima'
    })
  })

  it('a posição guardada é a da barra: para cima, a janela cheia começa 504 px mais alto', () => {
    expect(yDaJanelaPelaBarra(900, 560, 56, 'cima')).toBe(396)
    expect(yDaBarra(396, 560, 56, 'cima')).toBe(900)
    expect(yDaJanelaPelaBarra(900, 56, 56, 'cima')).toBe(900)
    expect(yDaJanelaPelaBarra(900, 560, 56, 'baixo')).toBe(900)
    expect(yDaBarra(900, 560, 56, 'baixo')).toBe(900)
  })
})

describe('tamanho da janela', () => {
  const cheia = { largura: 360, altura: 560 }
  const barra = { largura: 360, altura: 56 }

  it('igual ao esperado não precisa de ajuste', () => {
    expect(tamanhoDiferente(cheia, cheia)).toBe(false)
    expect(tamanhoDiferente(barra, barra)).toBe(false)
  })

  it('1 px de diferença (escala do Windows) não conta', () => {
    expect(tamanhoDiferente({ largura: 361, altura: 559 }, cheia)).toBe(false)
  })

  it('janela cheia quando devia ser a barra é corrigida', () => {
    expect(tamanhoDiferente(cheia, barra)).toBe(true)
    expect(tamanhoDiferente({ largura: 400, altura: 56 }, barra)).toBe(true)
  })
})

describe('animação da janela', () => {
  it('começa na origem e termina no destino', () => {
    expect(passoDaAnimacao(56, 592, 0)).toBe(56)
    expect(passoDaAnimacao(56, 592, 1)).toBe(592)
  })

  it('só avança (ou só recua) e nunca passa do destino', () => {
    let anterior = 56
    for (let t = 0; t <= 1.5; t += 0.05) {
      const v = passoDaAnimacao(56, 592, t)
      expect(v).toBeGreaterThanOrEqual(anterior)
      expect(v).toBeLessThanOrEqual(592)
      anterior = v
    }
    expect(passoDaAnimacao(592, 56, 0.5)).toBeGreaterThanOrEqual(56)
    expect(passoDaAnimacao(592, 56, 2)).toBe(56)
    expect(passoDaAnimacao(592, 56, -1)).toBe(592)
  })

  it('começa rápido: na metade do tempo já andou mais da metade', () => {
    expect(passoDaAnimacao(0, 100, 0.5)).toBeGreaterThan(50)
  })

  it('sem mudança de valor, fica parado', () => {
    expect(passoDaAnimacao(360, 360, 0.4)).toBe(360)
  })
})

describe('janela mínima (só o anel)', () => {
  const barra = { x: 100, y: 200, width: 360, height: 56 }

  it('a mínima fica no canto esquerdo e centrada na altura da barra', () => {
    expect(minimaDaBarra(barra)).toEqual({
      x: 100,
      y: 204,
      width: LADO_DA_MINIMA,
      height: LADO_DA_MINIMA
    })
  })

  it('abrir a barra de novo devolve o lugar original', () => {
    const minima = minimaDaBarra(barra)
    expect(barraDaMinima(minima, 360, 56)).toEqual(barra)
  })

  it('o cursor dentro da janela (ou na folga) conta; fora não', () => {
    const j = { x: 100, y: 200, width: 48, height: 48 }
    expect(pontoNaJanela({ x: 120, y: 220 }, j)).toBe(true)
    expect(pontoNaJanela({ x: 99, y: 220 }, j)).toBe(false)
    expect(pontoNaJanela({ x: 99, y: 220 }, j, 4)).toBe(true)
    expect(pontoNaJanela({ x: 200, y: 220 }, j, 4)).toBe(false)
  })
})
