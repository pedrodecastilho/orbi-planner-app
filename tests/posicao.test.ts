import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gravarPosicao, lerPosicao, posicaoVisivel } from '../src/main/posicao'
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
