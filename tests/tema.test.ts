import { describe, expect, it } from 'vitest'
import { CONFIGURACOES_PADRAO, conferirPedido } from '../src/shared/configuracoes'
import { comConfiguracoes, lerConfiguracoesDoTexto } from '../src/main/cofre/configuracoes'

describe('paleta e modo do tema', () => {
  it('o padrão é Papel e âmbar, no modo automático', () => {
    expect(CONFIGURACOES_PADRAO.paleta).toBe('a')
    expect(CONFIGURACOES_PADRAO.modoDoTema).toBe('automatico')
    expect(lerConfiguracoesDoTexto('').paleta).toBe('a')
  })

  it('lê os valores válidos e ignora os inválidos', () => {
    const ok = lerConfiguracoesDoTexto('---\npaleta: e\nmodo_do_tema: escuro\n---\n')
    expect(ok.paleta).toBe('e')
    expect(ok.modoDoTema).toBe('escuro')
    const ruim = lerConfiguracoesDoTexto('---\npaleta: x\nmodo_do_tema: roxo\n---\n')
    expect(ruim.paleta).toBe('a')
    expect(ruim.modoDoTema).toBe('automatico')
  })

  it('grava nos campos paleta e modo_do_tema', () => {
    const novo = comConfiguracoes('---\npaleta: a\nmodo_do_tema: automatico\n---\n', {
      paleta: 'd',
      modoDoTema: 'claro'
    })
    expect(novo).toContain('paleta: d')
    expect(novo).toContain('modo_do_tema: claro')
  })

  it('recusa paleta ou modo desconhecidos', () => {
    expect(conferirPedido({ paleta: 'z' }).ok).toBe(false)
    expect(conferirPedido({ modoDoTema: 'roxo' }).ok).toBe(false)
    expect(conferirPedido({ paleta: 'd', modoDoTema: 'escuro' }).ok).toBe(true)
  })
})
