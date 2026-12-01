import { describe, expect, it } from 'vitest'
import { aplicarPuladas } from '../src/main/cofre/tarefas'
import { puladasAoVoltar } from '../src/renderer/src/troca'
import type { Tarefa } from '../src/shared/tipos'

const t = (arquivo: string): Tarefa => ({ arquivo }) as Tarefa
const natural = ['A', 'B', 'C'].map(t)
const ordemCom = (puladas: string[]): string[] =>
  aplicarPuladas(natural, puladas).map((x) => x.arquivo)

describe('seta para a esquerda (voltar)', () => {
  it('desfaz o último pulo: A, B, C -> pula A -> volta -> A de novo', () => {
    const puladas = ['A']
    expect(ordemCom(puladas)).toEqual(['B', 'C', 'A'])
    expect(ordemCom(puladasAoVoltar(ordemCom(puladas), puladas))).toEqual(['A', 'B', 'C'])
  })

  it('depois de dois pulos, volta um de cada vez', () => {
    const puladas = ['A', 'B']
    expect(ordemCom(puladas)).toEqual(['C', 'A', 'B'])
    const um = puladasAoVoltar(ordemCom(puladas), puladas)
    expect(ordemCom(um)[0]).toBe('B')
  })

  it('sem pulos, a última da fila vem para a frente', () => {
    const novas = puladasAoVoltar(['A', 'B', 'C'], [])
    expect(ordemCom(novas)).toEqual(['C', 'A', 'B'])
  })

  it('ignora puladas que já saíram da fila', () => {
    expect(ordemCom(puladasAoVoltar(['A', 'B', 'C'], ['Z']))).toEqual(['C', 'A', 'B'])
  })

  it('pular e voltar dão a volta completa na fila', () => {
    let puladas: string[] = []
    for (let i = 0; i < 3; i++) puladas = puladasAoVoltar(ordemCom(puladas), puladas)
    expect(ordemCom(puladas)[0]).toBe('A')
  })
})
