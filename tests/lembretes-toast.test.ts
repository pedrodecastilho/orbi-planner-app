import { describe, expect, it } from 'vitest'
import { botoesDoLembrete } from '../src/shared/lembretes'

describe('botões da notificação do lembrete', () => {
  it('oferece Feito e Adiar 10 min quando ainda pode adiar', () => {
    expect(botoesDoLembrete(true)).toEqual([
      { resposta: 'feito', texto: 'Feito' },
      { resposta: 'adiar', texto: 'Adiar 10 min' }
    ])
  })

  it('depois de adiar uma vez, só Feito', () => {
    expect(botoesDoLembrete(false)).toEqual([{ resposta: 'feito', texto: 'Feito' }])
  })
})
