import { describe, expect, it } from 'vitest'
import { escolherCofre, lerCofresDoJson } from '../src/main/cofre/detectar'

describe('lerCofresDoJson', () => {
  it('lê os cofres do obsidian.json', () => {
    const json = JSON.stringify({
      vaults: {
        a1: { path: 'C:\\Cofres\\Estudo', ts: 1, open: true },
        b2: { path: 'C:\\Cofres\\Trabalho', ts: 2 }
      }
    })
    expect(lerCofresDoJson(json)).toEqual([
      { caminho: 'C:\\Cofres\\Estudo', aberto: true },
      { caminho: 'C:\\Cofres\\Trabalho', aberto: false }
    ])
  })

  it('devolve lista vazia se o texto não for JSON', () => {
    expect(lerCofresDoJson('isto não é json')).toEqual([])
  })

  it('devolve lista vazia se o formato for diferente do esperado', () => {
    expect(lerCofresDoJson('{}')).toEqual([])
    expect(lerCofresDoJson('{"vaults": 3}')).toEqual([])
    expect(lerCofresDoJson('null')).toEqual([])
  })

  it('ignora cofre sem caminho', () => {
    const json = JSON.stringify({
      vaults: { a: { open: true }, b: { path: '' }, c: { path: 'X' } }
    })
    expect(lerCofresDoJson(json)).toEqual([{ caminho: 'X', aberto: false }])
  })
})

describe('escolherCofre', () => {
  it('prefere o cofre que estava aberto', () => {
    const cofre = escolherCofre([
      { caminho: 'A', aberto: false },
      { caminho: 'B', aberto: true }
    ])
    expect(cofre?.caminho).toBe('B')
  })

  it('sem nenhum aberto, usa o primeiro', () => {
    const cofre = escolherCofre([
      { caminho: 'A', aberto: false },
      { caminho: 'B', aberto: false }
    ])
    expect(cofre?.caminho).toBe('A')
  })

  it('devolve null se a lista for vazia', () => {
    expect(escolherCofre([])).toBeNull()
  })
})
