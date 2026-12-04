import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Tarefa } from '../src/shared/tipos'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { criarTarefa } from '../src/main/cofre/captura'
import { descobrirMudanca, montarFilaDeFoco } from '../src/main/cofre/tarefas'
import { ehTarefa, montarNotaRestaurada, restaurarTarefa } from '../src/main/cofre/restauro'

function tarefa(parcial: Partial<Tarefa> & { arquivo: string }): Tarefa {
  return {
    id: 't-1',
    titulo: parcial.arquivo.replace('.md', ''),
    status: 'pendente',
    prioridade: null,
    prazo: null,
    projeto: null,
    pomodoros: 0,
    estimativa: null,
    adiadaAte: null,
    rotina: null,
    chamado: null,
    atividade: null,
    ...parcial
  }
}

describe('descobrirMudanca', () => {
  const antes = tarefa({ arquivo: 'A.md', prioridade: 'alta' })

  it('nada mudou', () => {
    expect(descobrirMudanca([antes, tarefa({ arquivo: 'B.md', id: 't-2' })], antes)).toBeNull()
  })

  it('a ordem da fila e outras tarefas não contam', () => {
    expect(descobrirMudanca([tarefa({ arquivo: 'Z.md', id: 't-9' }), antes], antes)).toBeNull()
  })

  it('concluída no Obsidian', () => {
    const agora = { ...antes, status: 'concluida' as const }
    expect(descobrirMudanca([agora], antes)).toEqual({ tipo: 'concluida', tarefa: agora })
  })

  it('campos alterados no Obsidian', () => {
    const agora = { ...antes, prazo: '2026-12-01' }
    expect(descobrirMudanca([agora], antes)).toEqual({ tipo: 'alterada', tarefa: agora })
    const outra = { ...antes, prioridade: 'baixa' as const }
    expect(descobrirMudanca([outra], antes)?.tipo).toBe('alterada')
    const adiada = { ...antes, adiadaAte: '2026-12-01' }
    expect(descobrirMudanca([adiada], antes)?.tipo).toBe('alterada')
  })

  it('renomeada: o arquivo mudou de nome mas o id é o mesmo', () => {
    const renomeada = tarefa({ arquivo: 'Novo nome.md', id: 't-1', prioridade: 'alta' })
    expect(descobrirMudanca([renomeada], antes)).toEqual({ tipo: 'renomeada', tarefa: renomeada })
  })

  it('removida: o arquivo sumiu e nenhuma nota tem o id', () => {
    expect(descobrirMudanca([tarefa({ arquivo: 'B.md', id: 't-2' })], antes)).toEqual({
      tipo: 'removida',
      tarefa: null
    })
  })

  it('tarefa sem id que muda de nome é tratada como removida (não há como seguir)', () => {
    const semId = tarefa({ arquivo: 'A.md', id: null })
    expect(descobrirMudanca([tarefa({ arquivo: 'Outro.md', id: null })], semId)?.tipo).toBe(
      'removida'
    )
  })
})

describe('mudanças e cofre inacessível (com arquivos de verdade)', () => {
  let cofre: string
  let pasta: string
  const agora = new Date(2026, 10, 19, 10, 0, 0)

  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-mudancas-'))
    prepararCofre(cofre)
    pasta = join(cofre, 'Orbi', 'Tarefas')
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('renomear no Explorador é detectado pelo id', () => {
    const t = criarTarefa(cofre, { titulo: 'Antes' }, agora)
    renameSync(join(pasta, t.arquivo), join(pasta, 'Depois.md'))
    const fila = montarFilaDeFoco(cofre, [], '2026-11-19', t)
    expect(fila.mudanca?.tipo).toBe('renomeada')
    expect(fila.mudanca?.tarefa?.arquivo).toBe('Depois.md')
    expect(fila.atual?.arquivo).toBe('Depois.md')
  })

  it('apagar a nota é detectado como removida', () => {
    const t = criarTarefa(cofre, { titulo: 'Some' }, agora)
    unlinkSync(join(pasta, t.arquivo))
    const fila = montarFilaDeFoco(cofre, [], '2026-11-19', t)
    expect(fila.mudanca).toEqual({ tipo: 'removida', tarefa: null })
    expect(fila.atual).toBeNull()
  })

  it('sem tarefa acompanhada, não há mudança', () => {
    criarTarefa(cofre, { titulo: 'A' }, agora)
    expect(montarFilaDeFoco(cofre, [], '2026-11-19').mudanca).toBeNull()
  })

  it('cofre que sumiu: não está acessível', () => {
    rmSync(cofre, { recursive: true, force: true })
    const fila = montarFilaDeFoco(cofre)
    expect(fila.cofreAcessivel).toBe(false)
    expect(fila.cofre).toBe(cofre)
    expect(fila.atual).toBeNull()
    // recria só para o afterEach não reclamar
    prepararCofre(cofre)
  })

  it('pasta existe mas sem a pasta Orbi: também não está acessível', () => {
    rmSync(join(cofre, 'Orbi'), { recursive: true, force: true })
    expect(montarFilaDeFoco(cofre).cofreAcessivel).toBe(false)
  })

  it('cofre normal está acessível', () => {
    expect(montarFilaDeFoco(cofre).cofreAcessivel).toBe(true)
  })
})

describe('restauro', () => {
  let cofre: string
  let pasta: string

  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-restauro-'))
    prepararCofre(cofre)
    pasta = join(cofre, 'Orbi', 'Tarefas')
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  const completa = tarefa({
    arquivo: 'Revisar chamado.md',
    id: 't-20261119-001',
    status: 'fazendo',
    prioridade: 'alta',
    prazo: '2026-11-25',
    projeto: 'AMS Cliente X',
    pomodoros: 3,
    estimativa: null,
    adiadaAte: '2026-11-21'
  })

  it('recria a nota com os campos conhecidos, e a leitura devolve a mesma tarefa', () => {
    expect(restaurarTarefa(cofre, completa)).toEqual({ ok: true })
    const fila = montarFilaDeFoco(cofre, [], '2026-11-30')
    expect(fila.atual).toEqual(completa)
  })

  it('o texto da nota restaurada tem só os campos', () => {
    expect(montarNotaRestaurada(tarefa({ arquivo: 'A.md', id: null }))).toBe(
      ['---', 'status: pendente', 'pomodoros: 0', '---', ''].join('\n')
    )
  })

  it('nunca sobrescreve uma nota que já existe', () => {
    writeFileSync(join(pasta, completa.arquivo), 'NOTA RECRIADA PELO USUÁRIO')
    expect(restaurarTarefa(cofre, completa)).toEqual({
      ok: false,
      erro: 'Já existe uma nota com esse nome.'
    })
    expect(readFileSync(join(pasta, completa.arquivo), 'utf8')).toBe('NOTA RECRIADA PELO USUÁRIO')
  })

  it('tira aspas e colchetes do nome do projeto para não quebrar o YAML', () => {
    const texto = montarNotaRestaurada(tarefa({ arquivo: 'A.md', projeto: 'X"]] y' }))
    expect(texto).toContain('projeto: "[[X y]]"')
  })
})

describe('ehTarefa (confere o que a tela manda)', () => {
  const boa = tarefa({ arquivo: 'A.md' })

  it('aceita uma tarefa de verdade', () => {
    expect(ehTarefa(boa)).toBe(true)
  })
  it('recusa o que não é tarefa', () => {
    expect(ehTarefa(null)).toBe(false)
    expect(ehTarefa('texto')).toBe(false)
    expect(ehTarefa({})).toBe(false)
    expect(ehTarefa({ ...boa, arquivo: '../Rotina.md' })).toBe(false)
    expect(ehTarefa({ ...boa, status: 'qualquer' })).toBe(false)
    expect(ehTarefa({ ...boa, prioridade: 'urgente' })).toBe(false)
    expect(ehTarefa({ ...boa, prazo: '2026-02-30' })).toBe(false)
    expect(ehTarefa({ ...boa, pomodoros: 'muitos' })).toBe(false)
  })
})
