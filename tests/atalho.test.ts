import { describe, expect, it } from 'vitest'
import {
  ATALHO_PADRAO,
  atalhoDaTecla,
  normalizarAtalho,
  type TeclaApertada
} from '../src/shared/atalho'
import { conferirPedido, CONFIGURACOES_PADRAO } from '../src/shared/configuracoes'
import { comConfiguracoes, lerConfiguracoesDoTexto } from '../src/main/cofre/configuracoes'

describe('normalizarAtalho', () => {
  it('arruma maiúsculas e a ordem dos modificadores', () => {
    expect(normalizarAtalho('ctrl+alt+o')).toBe('Ctrl+Alt+O')
    expect(normalizarAtalho('Alt+Ctrl+Shift+k')).toBe('Ctrl+Alt+Shift+K')
    expect(normalizarAtalho(' Ctrl + F5 ')).toBe('Ctrl+F5')
    expect(normalizarAtalho('Ctrl+5')).toBe('Ctrl+5')
  })

  it('exige Ctrl ou Alt e uma tecla de letra, número ou F1 a F12', () => {
    expect(normalizarAtalho('O')).toBeNull()
    expect(normalizarAtalho('Shift+O')).toBeNull()
    expect(normalizarAtalho('Ctrl+Alt')).toBeNull()
    expect(normalizarAtalho('Ctrl+Delete')).toBeNull()
    expect(normalizarAtalho('Ctrl+F13')).toBeNull()
    expect(normalizarAtalho('Ctrl+Ctrl+O')).toBeNull()
    expect(normalizarAtalho('Win+O')).toBeNull()
    expect(normalizarAtalho('')).toBeNull()
    expect(normalizarAtalho(42)).toBeNull()
  })
})

describe('atalhoDaTecla', () => {
  const t = (code: string, ctrlKey = false, altKey = false, shiftKey = false): TeclaApertada => ({
    code,
    ctrlKey,
    altKey,
    shiftKey
  })

  it('forma o atalho da combinação apertada', () => {
    expect(atalhoDaTecla(t('KeyO', true, true))).toBe('Ctrl+Alt+O')
    expect(atalhoDaTecla(t('Digit7', true, false, true))).toBe('Ctrl+Shift+7')
    expect(atalhoDaTecla(t('F9', false, true))).toBe('Alt+F9')
  })

  it('continua esperando se só apertou modificador ou falta Ctrl/Alt', () => {
    expect(atalhoDaTecla(t('ControlLeft', true))).toBeNull()
    expect(atalhoDaTecla(t('KeyO'))).toBeNull()
    expect(atalhoDaTecla(t('KeyO', false, false, true))).toBeNull()
    expect(atalhoDaTecla(t('Space', true))).toBeNull()
  })
})

describe('atalho nas configurações', () => {
  it('o padrão é Ctrl+Alt+O', () => {
    expect(CONFIGURACOES_PADRAO.atalhoDeCaptura).toBe(ATALHO_PADRAO)
    expect(lerConfiguracoesDoTexto('---\nvolume: 40\n---\n').atalhoDeCaptura).toBe('Ctrl+Alt+O')
  })

  it('lê um atalho próprio, vazio (desligado) e volta ao padrão se estiver inválido', () => {
    expect(
      lerConfiguracoesDoTexto('---\natalho_de_captura: "ctrl+shift+k"\n---\n').atalhoDeCaptura
    ).toBe('Ctrl+Shift+K')
    expect(lerConfiguracoesDoTexto('---\natalho_de_captura: ""\n---\n').atalhoDeCaptura).toBe('')
    expect(lerConfiguracoesDoTexto('---\natalho_de_captura: "banana"\n---\n').atalhoDeCaptura).toBe(
      'Ctrl+Alt+O'
    )
  })

  it('o pedido da tela aceita atalho válido ou vazio e recusa o resto', () => {
    expect(conferirPedido({ atalhoDeCaptura: 'alt+ctrl+j' })).toEqual({
      ok: true,
      valor: { atalhoDeCaptura: 'Ctrl+Alt+J' }
    })
    expect(conferirPedido({ atalhoDeCaptura: '' })).toEqual({
      ok: true,
      valor: { atalhoDeCaptura: '' }
    })
    expect(conferirPedido({ atalhoDeCaptura: 'J' })).toMatchObject({ ok: false })
  })

  it('grava só a linha do atalho, entre aspas', () => {
    const antes = '---\nvolume: 60\natalho_de_captura: "Ctrl+Alt+O"\n---\n\nanotação\n'
    expect(comConfiguracoes(antes, { atalhoDeCaptura: '' })).toBe(
      antes.replace('"Ctrl+Alt+O"', '""')
    )
  })
})
