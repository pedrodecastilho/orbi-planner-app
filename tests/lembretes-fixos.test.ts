import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ADIAMENTO_MS,
  ControleDeFixos,
  TEMPO_NA_TELA_MS,
  TOLERANCIA_DE_ATRASO_MS
} from '../src/main/lembretes/fixos'
import { lerLembretesDoTexto, type Lembrete } from '../src/main/lembretes/formato'
import {
  caminhoDoDiario,
  comMaisUmFeito,
  lerLembretesFeitos,
  registrarLembreteFeito
} from '../src/main/cofre/diario'
import { prepararCofre } from '../src/main/cofre/estrutura'

const MIN = 60_000
const almoco: Lembrete = { tipo: 'fixo', titulo: 'Almoço', horaMin: 12 * 60 }
const lanche: Lembrete = { tipo: 'fixo', titulo: 'Lanche', horaMin: 15 * 60 + 30 }
const agua: Lembrete = {
  tipo: 'recorrente',
  titulo: 'Água',
  cadaMin: 60,
  janela: { inicioMin: 0, fimMin: 1440 }
}
const quando = (h: number, m = 0, s = 0, dia = 21): Date => new Date(2026, 10, dia, h, m, s)

describe('ControleDeFixos: disparar na hora', () => {
  it('antes da hora nada acontece; na hora dispara uma vez', () => {
    const c = new ControleDeFixos()
    expect(c.verificar([almoco], quando(11, 59))).toEqual([])
    const disparados = c.verificar([almoco], quando(12, 0))
    expect(disparados).toEqual([
      {
        id: '2026-11-21|almoço',
        titulo: 'Almoço',
        categoria: 'pausa',
        hora: '12:00',
        podeAdiar: true
      }
    ])
    // verificações seguintes não repetem
    expect(c.verificar([almoco], quando(12, 0, 30))).toEqual([])
    expect(c.verificar([almoco], quando(12, 5))).toEqual([])
  })

  it('só os de horário fixo; recorrentes ficam para a pausa', () => {
    const c = new ControleDeFixos()
    expect(c.verificar([agua], quando(12, 0))).toEqual([])
  })

  it('vários lembretes, cada um na sua hora', () => {
    const c = new ControleDeFixos()
    expect(c.verificar([almoco, lanche], quando(12, 0)).map((l) => l.titulo)).toEqual(['Almoço'])
    expect(c.verificar([almoco, lanche], quando(15, 30)).map((l) => l.titulo)).toEqual(['Lanche'])
  })

  it('o Orbi aberto tarde demais (passou da tolerância) não avisa o almoço às 14h', () => {
    const c = new ControleDeFixos()
    expect(c.verificar([almoco], quando(14, 0))).toEqual([])
    expect(c.ativos()).toEqual([])
    // e nem depois
    expect(c.verificar([almoco], quando(14, 1))).toEqual([])
  })

  it('dentro da tolerância ainda avisa (aberto 10 minutos depois)', () => {
    const c = new ControleDeFixos()
    expect(c.verificar([almoco], quando(12, 10)).length).toBe(1)
    expect(TOLERANCIA_DE_ATRASO_MS).toBe(15 * MIN)
  })

  it('no dia seguinte dispara de novo', () => {
    const c = new ControleDeFixos()
    c.verificar([almoco], quando(12, 0))
    expect(c.verificar([almoco], quando(12, 0, 0, 22)).length).toBe(1)
  })

  it('a categoria vem do título', () => {
    const c = new ControleDeFixos()
    const agua2: Lembrete = { tipo: 'fixo', titulo: 'Tomar água', horaMin: 600 }
    expect(c.verificar([agua2], quando(10, 0))[0].categoria).toBe('agua')
  })
})

describe('ControleDeFixos: responder', () => {
  it('Feito tira o aviso da tela e não volta', () => {
    const c = new ControleDeFixos()
    const [l] = c.verificar([almoco], quando(12, 0))
    expect(c.ativos()).toHaveLength(1)
    expect(c.responder(l.id, 'feito', quando(12, 1))).toEqual({
      resultado: 'feito',
      titulo: 'Almoço'
    })
    expect(c.ativos()).toEqual([])
    expect(c.verificar([almoco], quando(12, 30))).toEqual([])
    expect(c.verificar([almoco], quando(13, 0))).toEqual([])
  })

  it('Adiar volta em 10 minutos, uma vez, e na volta só pode Feito', () => {
    const c = new ControleDeFixos()
    const [l] = c.verificar([almoco], quando(12, 0))
    expect(c.responder(l.id, 'adiar', quando(12, 0, 30))).toEqual({
      resultado: 'adiar',
      titulo: 'Almoço'
    })
    expect(c.ativos()).toEqual([])

    // antes dos 10 min: nada
    expect(c.verificar([almoco], quando(12, 10))).toEqual([])
    // 10 minutos depois do Adiar: volta, sem Adiar
    const volta = c.verificar([almoco], new Date(quando(12, 0, 30).getTime() + ADIAMENTO_MS))
    expect(volta).toHaveLength(1)
    expect(volta[0].podeAdiar).toBe(false)
    // pedir Adiar de novo não vale
    expect(c.responder(l.id, 'adiar', quando(12, 11))).toBeNull()
    expect(c.ativos()).toHaveLength(1)
    // mas Feito vale
    expect(c.responder(l.id, 'feito', quando(12, 12))?.resultado).toBe('feito')
  })

  it('responder duas vezes, ou um id desconhecido, não vale', () => {
    const c = new ControleDeFixos()
    const [l] = c.verificar([almoco], quando(12, 0))
    expect(c.responder('inexistente', 'feito', quando(12, 1))).toBeNull()
    c.responder(l.id, 'feito', quando(12, 1))
    expect(c.responder(l.id, 'feito', quando(12, 2))).toBeNull()
  })
})

describe('ControleDeFixos: ignorar não cobra', () => {
  it('o aviso some sozinho e não reaparece', () => {
    const c = new ControleDeFixos()
    c.verificar([almoco], quando(12, 0))
    expect(c.expirar(quando(12, 0, 30))).toBe(false)
    expect(c.ativos()).toHaveLength(1)
    expect(c.expirar(new Date(quando(12, 0).getTime() + TEMPO_NA_TELA_MS))).toBe(true)
    expect(c.ativos()).toEqual([])
    expect(c.verificar([almoco], quando(12, 5))).toEqual([])
    expect(c.expirar(quando(12, 10))).toBe(false)
  })

  it('depois de ignorado, o pedido tardio de Feito não vale', () => {
    const c = new ControleDeFixos()
    const [l] = c.verificar([almoco], quando(12, 0))
    c.expirar(quando(12, 2))
    expect(c.responder(l.id, 'feito', quando(12, 3))).toBeNull()
  })
})

describe('lembretes de horário fixo no Lembretes.md', () => {
  it('lê "às 12:00" e o exemplo do modelo com os comentários tirados', () => {
    const lembretes = lerLembretesDoTexto(['- Almoço | às 12:00', '- Lanche | às 15h30'].join('\n'))
    expect(lembretes).toEqual([almoco, lanche])
  })
})

describe('diário: Feito dos lembretes', () => {
  it('um diário novo nasce com a data e o primeiro Feito', () => {
    const texto = comMaisUmFeito(null, '2026-11-21', 'Almoço')
    expect(texto).toBe(
      ['---', 'data: 2026-11-21', 'lembretes_feitos: {"Almoço":1}', '---', ''].join('\n')
    )
    expect(lerLembretesFeitos(texto)).toEqual({ Almoço: 1 })
  })

  it('soma ao que já existe e mantém os outros lembretes', () => {
    let t = comMaisUmFeito(null, '2026-11-21', 'Almoço')
    t = comMaisUmFeito(t, '2026-11-21', 'Lanche')
    t = comMaisUmFeito(t, '2026-11-21', 'Almoço')
    expect(lerLembretesFeitos(t)).toEqual({ Almoço: 2, Lanche: 1 })
  })

  it('só mexe na linha lembretes_feitos: o resto do diário fica como está', () => {
    const original = [
      '---',
      'data: 2026-11-21',
      'voltas: 5',
      'lembretes_feitos: {"Almoço":1}',
      '---',
      '# Resumo',
      'texto que a fatia 6 escreve'
    ].join('\n')
    expect(comMaisUmFeito(original, '2026-11-21', 'Almoço')).toBe(
      original.replace('{"Almoço":1}', '{"Almoço":2}')
    )
  })

  it('título com aspas e dois-pontos não quebra o diário', () => {
    const t = comMaisUmFeito(null, '2026-11-21', 'Dizer "oi": time')
    expect(lerLembretesFeitos(t)).toEqual({ 'Dizer "oi": time': 1 })
  })

  it('campo estranho vira vazio e é refeito', () => {
    const t = ['---', 'lembretes_feitos: muitos', '---', ''].join('\n')
    expect(lerLembretesFeitos(t)).toEqual({})
    expect(lerLembretesFeitos(comMaisUmFeito(t, '2026-11-21', 'A'))).toEqual({ A: 1 })
  })

  describe('com arquivos de verdade', () => {
    let cofre: string
    beforeEach(() => {
      cofre = mkdtempSync(join(tmpdir(), 'orbi-diario-'))
      prepararCofre(cofre)
    })
    afterEach(() => {
      rmSync(cofre, { recursive: true, force: true })
    })

    it('cria Orbi/Diario/AAAA-MM-DD.md e soma nas chamadas seguintes', () => {
      const agora = quando(12, 1)
      expect(registrarLembreteFeito(cofre, 'Almoço', agora)).toBe(true)
      expect(registrarLembreteFeito(cofre, 'Almoço', agora)).toBe(true)
      const texto = readFileSync(caminhoDoDiario(cofre, '2026-11-21'), 'utf8')
      expect(lerLembretesFeitos(texto)).toEqual({ Almoço: 2 })
    })

    it('não apaga o que a fatia 6 ou você escreveram no diário', () => {
      const arquivo = caminhoDoDiario(cofre, '2026-11-21')
      mkdirSync(join(cofre, 'Orbi', 'Diario'), { recursive: true })
      writeFileSync(
        arquivo,
        ['---', 'data: 2026-11-21', '---', 'Minhas anotações do dia.'].join('\n')
      )
      registrarLembreteFeito(cofre, 'Lanche', quando(15, 31))
      const texto = readFileSync(arquivo, 'utf8')
      expect(texto).toContain('Minhas anotações do dia.')
      expect(lerLembretesFeitos(texto)).toEqual({ Lanche: 1 })
    })

    it('sem a pasta Orbi no cofre, não grava nada', () => {
      const vazio = mkdtempSync(join(tmpdir(), 'orbi-sem-orbi-'))
      try {
        expect(registrarLembreteFeito(vazio, 'Almoço', quando(12, 1))).toBe(false)
      } finally {
        rmSync(vazio, { recursive: true, force: true })
      }
    })
  })
})
