import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Tarefa } from '../src/shared/tipos'
import { prepararCofre } from '../src/main/cofre/estrutura'
import {
  lerPrazo,
  lerPrioridade,
  lerProjeto,
  lerStatus,
  lerTarefaDoTexto,
  lerTarefas,
  montarFilaDeFoco,
  ordenarFila,
  separarFrontmatter
} from '../src/main/cofre/tarefas'

function tarefa(parcial: Partial<Tarefa> & { titulo: string }): Tarefa {
  return {
    id: null,
    arquivo: `${parcial.titulo}.md`,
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

describe('campos', () => {
  it('status aceita variações e assume pendente', () => {
    expect(lerStatus('fazendo')).toBe('fazendo')
    expect(lerStatus('Concluída')).toBe('concluida')
    expect(lerStatus('feito')).toBe('concluida')
    expect(lerStatus('pendente')).toBe('pendente')
    expect(lerStatus(undefined)).toBe('pendente')
    expect(lerStatus('qualquer coisa')).toBe('pendente')
  })

  it('prioridade aceita acento e maiúsculas', () => {
    expect(lerPrioridade('Alta')).toBe('alta')
    expect(lerPrioridade('média')).toBe('media')
    expect(lerPrioridade('BAIXA')).toBe('baixa')
    expect(lerPrioridade('urgente')).toBeNull()
    expect(lerPrioridade(undefined)).toBeNull()
  })

  it('prazo vira AAAA-MM-DD ou null', () => {
    expect(lerPrazo('2026-11-18')).toBe('2026-11-18')
    expect(lerPrazo(' 2026-11-18T10:00 ')).toBe('2026-11-18')
    expect(lerPrazo('amanhã')).toBeNull()
    expect(lerPrazo(undefined)).toBeNull()
  })

  it('projeto tira os colchetes do link do Obsidian', () => {
    expect(lerProjeto('[[AMS Cliente X]]')).toBe('AMS Cliente X')
    expect(lerProjeto('[[Projetos/AMS Cliente X]]')).toBe('AMS Cliente X')
    expect(lerProjeto('[[Projetos/AMS Cliente X|AMS]]')).toBe('AMS')
    expect(lerProjeto('Projeto solto')).toBe('Projeto solto')
    expect(lerProjeto('')).toBeNull()
    expect(lerProjeto(undefined)).toBeNull()
  })
})

describe('separarFrontmatter', () => {
  it('pega o bloco entre os ---', () => {
    expect(separarFrontmatter('---\nid: a\n---\ntexto')).toBe('id: a')
  })
  it('funciona com quebras de linha do Windows', () => {
    expect(separarFrontmatter('---\r\nid: a\r\n---\r\ntexto')).toBe('id: a')
  })
  it('ignora o marcador BOM que alguns editores põem no começo do arquivo', () => {
    expect(separarFrontmatter(['﻿---', 'id: a', '---', 'texto'].join('\n'))).toBe('id: a')
  })
  it('devolve null se não há frontmatter', () => {
    expect(separarFrontmatter('só texto')).toBeNull()
    expect(separarFrontmatter('texto\n---\nid: a\n---')).toBeNull()
  })
})

describe('lerTarefaDoTexto', () => {
  it('lê uma nota completa', () => {
    const texto = `---
id: t-20261117-001
status: fazendo
projeto: "[[AMS Cliente X]]"
prioridade: alta
prazo: 2026-11-18
pomodoros: 2
---
Anotações livres.
`
    expect(lerTarefaDoTexto('Revisar chamado 4521.md', texto)).toEqual({
      tarefa: {
        id: 't-20261117-001',
        titulo: 'Revisar chamado 4521',
        arquivo: 'Revisar chamado 4521.md',
        status: 'fazendo',
        prioridade: 'alta',
        prazo: '2026-11-18',
        projeto: 'AMS Cliente X',
        pomodoros: 2,
        estimativa: null,
        adiadaAte: null,
        rotina: null,
        chamado: null,
        atividade: null
      }
    })
  })

  it('lê o campo adiada_ate', () => {
    const r = lerTarefaDoTexto('x.md', '---\nadiada_ate: 2026-11-20\n---\n')
    expect('tarefa' in r && r.tarefa.adiadaAte).toBe('2026-11-20')
  })

  it('nota sem frontmatter vira tarefa pendente com o nome do arquivo', () => {
    const r = lerTarefaDoTexto('Ligar para o cliente.md', 'só um texto')
    expect(r).toEqual({
      tarefa: {
        id: null,
        titulo: 'Ligar para o cliente',
        arquivo: 'Ligar para o cliente.md',
        status: 'pendente',
        prioridade: null,
        prazo: null,
        projeto: null,
        pomodoros: 0,
        estimativa: null,
        adiadaAte: null,
        rotina: null,
        chamado: null,
        atividade: null
      }
    })
  })

  it('frontmatter quebrado é erro, não exceção', () => {
    expect(lerTarefaDoTexto('x.md', '---\nstatus: [aberto\n---\n')).toEqual({
      erro: 'frontmatter inválido'
    })
  })

  it('pomodoros inválido vira 0', () => {
    const r = lerTarefaDoTexto('x.md', '---\npomodoros: muitos\n---\n')
    expect('tarefa' in r && r.tarefa.pomodoros).toBe(0)
  })
})

describe('ordenarFila', () => {
  it('tira as concluídas', () => {
    const fila = ordenarFila([
      tarefa({ titulo: 'a', status: 'concluida' }),
      tarefa({ titulo: 'b' })
    ])
    expect(fila.map((t) => t.titulo)).toEqual(['b'])
  })

  it('as que já estão fazendo vêm primeiro', () => {
    const fila = ordenarFila([
      tarefa({ titulo: 'a', prioridade: 'alta' }),
      tarefa({ titulo: 'b', status: 'fazendo', prioridade: 'baixa' })
    ])
    expect(fila.map((t) => t.titulo)).toEqual(['b', 'a'])
  })

  it('depois a prioridade, alta antes; sem prioridade conta como média', () => {
    const fila = ordenarFila([
      tarefa({ titulo: 'baixa', prioridade: 'baixa' }),
      tarefa({ titulo: 'sem' }),
      tarefa({ titulo: 'alta', prioridade: 'alta' }),
      tarefa({ titulo: 'media', prioridade: 'media' })
    ])
    expect(fila.map((t) => t.titulo)).toEqual(['alta', 'media', 'sem', 'baixa'])
  })

  it('na mesma prioridade, o prazo mais próximo primeiro e sem prazo por último', () => {
    const fila = ordenarFila([
      tarefa({ titulo: 'sem-prazo', prioridade: 'alta' }),
      tarefa({ titulo: 'depois', prioridade: 'alta', prazo: '2026-12-01' }),
      tarefa({ titulo: 'antes', prioridade: 'alta', prazo: '2026-11-18' })
    ])
    expect(fila.map((t) => t.titulo)).toEqual(['antes', 'depois', 'sem-prazo'])
  })

  it('empate total desempata pelo título', () => {
    const fila = ordenarFila([tarefa({ titulo: 'b' }), tarefa({ titulo: 'a' })])
    expect(fila.map((t) => t.titulo)).toEqual(['a', 'b'])
  })

  it('não altera a lista original', () => {
    const original = [tarefa({ titulo: 'b' }), tarefa({ titulo: 'a' })]
    ordenarFila(original)
    expect(original.map((t) => t.titulo)).toEqual(['b', 'a'])
  })
})

describe('lerTarefas e montarFilaDeFoco (com arquivos de verdade)', () => {
  let cofre: string
  let pasta: string

  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-tarefas-'))
    prepararCofre(cofre)
    pasta = join(cofre, 'Orbi', 'Tarefas')
    mkdirSync(pasta, { recursive: true })
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('sem a pasta de tarefas, devolve vazio', () => {
    rmSync(pasta, { recursive: true })
    expect(lerTarefas(cofre)).toEqual({ tarefas: [], ignoradas: 0 })
  })

  it('lê só arquivos .md e conta as notas quebradas', () => {
    writeFileSync(join(pasta, 'Boa.md'), '---\nprioridade: alta\n---\n')
    writeFileSync(join(pasta, 'Quebrada.md'), '---\nstatus: [aberto\n---\n')
    writeFileSync(join(pasta, 'foto.png'), 'x')
    mkdirSync(join(pasta, 'Subpasta'))
    writeFileSync(join(pasta, 'Subpasta', 'Escondida.md'), '')

    const { tarefas, ignoradas } = lerTarefas(cofre)
    expect(tarefas.map((t) => t.titulo)).toEqual(['Boa'])
    expect(ignoradas).toBe(1)
  })

  it('monta a fila de foco', () => {
    writeFileSync(join(pasta, 'A.md'), '---\nprioridade: baixa\n---\n')
    writeFileSync(join(pasta, 'B.md'), '---\nprioridade: alta\n---\n')
    writeFileSync(join(pasta, 'C.md'), '---\nstatus: concluida\n---\n')

    const fila = montarFilaDeFoco(cofre)
    expect(fila.atual?.titulo).toBe('B')
    expect(fila.proxima?.titulo).toBe('A')
    expect(fila.naFila).toBe(2)
    expect(fila.total).toBe(3)
    expect(fila.ignoradas).toBe(0)
  })

  it('fila vazia', () => {
    expect(montarFilaDeFoco(cofre)).toEqual({
      cofreAcessivel: true,
      cofre,
      mudanca: null,
      rotina: null,
      atividade: null,
      atual: null,
      proxima: null,
      naFila: 0,
      ordem: [],
      adiadas: 0,
      total: 0,
      ignoradas: 0
    })
  })

  it('não altera nenhum arquivo do cofre', () => {
    const arquivo = join(pasta, 'A.md')
    const original = ['---', 'status: fazendo', '---', 'minhas anotações'].join('\n')
    writeFileSync(arquivo, original)
    const antes = statSync(arquivo).mtimeMs
    montarFilaDeFoco(cofre)
    expect(readFileSync(arquivo, 'utf8')).toBe(original)
    expect(statSync(arquivo).mtimeMs).toBe(antes)
  })
})
