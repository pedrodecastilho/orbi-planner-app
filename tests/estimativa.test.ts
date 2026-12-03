import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { criarTarefa, montarNota } from '../src/main/cofre/captura'
import { editarTarefa } from '../src/main/cofre/edicao'
import { descobrirMudanca, lerTarefaDoTexto } from '../src/main/cofre/tarefas'
import { ehTarefa, montarNotaRestaurada } from '../src/main/cofre/restauro'
import { estimativaValida, type Tarefa } from '../src/shared/tipos'
import { descreverEstimativa } from '../src/renderer/src/tarefa'

function ler(texto: string): Tarefa {
  const lida = lerTarefaDoTexto('x.md', texto)
  if (!('tarefa' in lida)) throw new Error('não leu')
  return lida.tarefa
}

describe('estimativa: leitura', () => {
  it('lê um inteiro positivo; ausente, zero, decimal ou texto viram sem estimativa', () => {
    expect(ler('---\nestimativa: 4\n---\n').estimativa).toBe(4)
    expect(ler('---\nstatus: pendente\n---\n').estimativa).toBeNull()
    expect(ler('---\nestimativa: 0\n---\n').estimativa).toBeNull()
    expect(ler('---\nestimativa: 2.5\n---\n').estimativa).toBeNull()
    expect(ler('---\nestimativa: muitos\n---\n').estimativa).toBeNull()
    expect(ler('---\nestimativa: 100\n---\n').estimativa).toBeNull()
  })

  it('valida de 1 a 99', () => {
    expect([1, 99].every(estimativaValida)).toBe(true)
    expect([0, 100, 1.5, -2, NaN, '3', null].some(estimativaValida)).toBe(false)
  })

  it('mudar a estimativa no Obsidian conta como tarefa alterada', () => {
    const antes = ler('---\nestimativa: 2\n---\n')
    const agora = ler('---\nestimativa: 3\n---\n')
    expect(descobrirMudanca([agora], antes)?.tipo).toBe('alterada')
  })
})

describe('estimativa: captura e restauro', () => {
  it('a nota nova leva a estimativa; sem estimativa, a nota fica como antes', () => {
    expect(montarNota('t-1', { titulo: 'x', estimativa: 3 })).toContain('estimativa: 3\n')
    expect(montarNota('t-1', { titulo: 'x' })).not.toContain('estimativa')
    expect(montarNota('t-1', { titulo: 'x', estimativa: 0 })).not.toContain('estimativa')
  })

  it('a nota restaurada mantém a estimativa e a tela só manda tarefa válida', () => {
    const t = ler('---\nid: t-1\nestimativa: 5\npomodoros: 2\n---\n')
    expect(montarNotaRestaurada(t)).toContain('estimativa: 5')
    expect(ehTarefa(t)).toBe(true)
    expect(ehTarefa({ ...t, estimativa: 0 })).toBe(false)
    expect(ehTarefa({ ...t, estimativa: null })).toBe(true)
  })
})

describe('estimativa: edição', () => {
  let cofre: string
  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-estimativa-'))
    prepararCofre(cofre)
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('cria com estimativa, troca, e tira com null, sem mexer no resto da nota', () => {
    const criada = criarTarefa(cofre, { titulo: 'Relatório', estimativa: 3 })
    expect(criada.estimativa).toBe(3)
    const caminho = join(cofre, 'Orbi', 'Tarefas', criada.arquivo)

    const troca = editarTarefa(cofre, criada.arquivo, {
      titulo: 'Relatório',
      prioridade: null,
      prazo: null,
      estimativa: 5
    })
    expect(troca.ok && troca.tarefa.estimativa).toBe(5)
    expect(readFileSync(caminho, 'utf8')).toContain('estimativa: 5')

    const tira = editarTarefa(cofre, criada.arquivo, {
      titulo: 'Relatório',
      prioridade: null,
      prazo: null,
      estimativa: null
    })
    expect(tira.ok && tira.tarefa.estimativa).toBeNull()
    expect(readFileSync(caminho, 'utf8')).not.toContain('estimativa')
  })

  it('recusa estimativa inválida sem gravar nada', () => {
    const criada = criarTarefa(cofre, { titulo: 'Relatório' })
    const antes = readFileSync(join(cofre, 'Orbi', 'Tarefas', criada.arquivo), 'utf8')
    for (const ruim of [0, 100, 2.5, -1]) {
      const r = editarTarefa(cofre, criada.arquivo, {
        titulo: 'Relatório',
        prioridade: null,
        prazo: null,
        estimativa: ruim
      })
      expect(r.ok).toBe(false)
    }
    expect(readFileSync(join(cofre, 'Orbi', 'Tarefas', criada.arquivo), 'utf8')).toBe(antes)
  })
})

describe('estimativa: texto na tela', () => {
  const base = ler('---\npomodoros: 2\nestimativa: 4\n---\n')

  it('"2 de 4 pomodoros"; sem estimativa não mostra nada', () => {
    expect(descreverEstimativa(base)).toBe('2 de 4 pomodoros')
    expect(descreverEstimativa({ ...base, estimativa: null })).toBeNull()
  })

  it('singular com 1, e passar da estimativa continua legível', () => {
    expect(descreverEstimativa({ ...base, pomodoros: 0, estimativa: 1 })).toBe('0 de 1 pomodoro')
    expect(descreverEstimativa({ ...base, pomodoros: 6 })).toBe('6 de 4 pomodoros')
  })
})
