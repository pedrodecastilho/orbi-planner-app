import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import {
  TAMANHO_MAXIMO_DO_TITULO,
  criarTarefa,
  montarNota,
  nomeDeArquivoSeguro,
  proximoId
} from '../src/main/cofre/captura'
import { dataComTracos } from '../src/main/cofre/datas'
import { lerTarefaDoTexto } from '../src/main/cofre/tarefas'

const agora = new Date(2026, 10, 19, 14, 30, 0)

describe('nomeDeArquivoSeguro', () => {
  it('mantém um título normal, com acentos e espaços', () => {
    expect(nomeDeArquivoSeguro('Ligar para o cliente')).toBe('Ligar para o cliente')
    expect(nomeDeArquivoSeguro('Revisão do relatório (versão 2)')).toBe(
      'Revisão do relatório (versão 2)'
    )
  })

  it('troca o que o Windows e o Obsidian não aceitam', () => {
    expect(nomeDeArquivoSeguro('a/b\\c:d*e?f"g<h>i|j')).toBe('a b c d e f g h i j')
    expect(nomeDeArquivoSeguro('Tarefa #1 [urgente] ^x')).toBe('Tarefa 1 urgente x')
  })

  it('junta espaços e tira espaços das pontas', () => {
    expect(nomeDeArquivoSeguro('  muito    espaço  ')).toBe('muito espaço')
    expect(nomeDeArquivoSeguro('linha 1\nlinha 2')).toBe('linha 1 linha 2')
  })

  it('não deixa terminar em ponto nem começar com ponto', () => {
    expect(nomeDeArquivoSeguro('Fim.')).toBe('Fim')
    expect(nomeDeArquivoSeguro('...oculto')).toBe('oculto')
  })

  it('devolve null se não sobrar nada', () => {
    expect(nomeDeArquivoSeguro('')).toBeNull()
    expect(nomeDeArquivoSeguro('   ')).toBeNull()
    expect(nomeDeArquivoSeguro('///***')).toBeNull()
    expect(nomeDeArquivoSeguro('...')).toBeNull()
  })

  it('evita os nomes reservados do Windows', () => {
    expect(nomeDeArquivoSeguro('con')).toBe('con (tarefa)')
    expect(nomeDeArquivoSeguro('NUL')).toBe('NUL (tarefa)')
    expect(nomeDeArquivoSeguro('com1')).toBe('com1 (tarefa)')
    expect(nomeDeArquivoSeguro('console')).toBe('console')
  })

  it('corta títulos muito longos', () => {
    const nome = nomeDeArquivoSeguro('a'.repeat(300))
    expect(nome).toHaveLength(TAMANHO_MAXIMO_DO_TITULO)
  })
})

describe('proximoId', () => {
  it('começa em 001 no dia', () => {
    expect(proximoId([], agora)).toBe('t-20261119-001')
    expect(proximoId([null, 't-20261118-009'], agora)).toBe('t-20261119-001')
  })
  it('continua do maior número do dia', () => {
    expect(proximoId(['t-20261119-001', 't-20261119-007', 't-20261119-003'], agora)).toBe(
      't-20261119-008'
    )
  })
  it('ignora ids de outro formato', () => {
    expect(proximoId(['t-20261119-abc', 'qualquer'], agora)).toBe('t-20261119-001')
  })
})

describe('montarNota', () => {
  it('só com título: status pendente e pomodoros 0', () => {
    expect(montarNota('t-1', { titulo: 'x' })).toBe(
      ['---', 'id: t-1', 'status: pendente', 'pomodoros: 0', '---', ''].join('\n')
    )
  })
  it('com prioridade e prazo, e a leitura devolve o mesmo', () => {
    const texto = montarNota('t-1', { titulo: 'x', prioridade: 'alta', prazo: '2026-11-20' })
    const lida = lerTarefaDoTexto('x.md', texto)
    expect(lida).toEqual({
      tarefa: {
        id: 't-1',
        titulo: 'x',
        arquivo: 'x.md',
        status: 'pendente',
        prioridade: 'alta',
        prazo: '2026-11-20',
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
})

describe('dataComTracos', () => {
  it('formata a data local', () => {
    expect(dataComTracos(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})

describe('criarTarefa (com arquivos de verdade)', () => {
  let cofre: string
  let pasta: string

  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-captura-'))
    prepararCofre(cofre)
    pasta = join(cofre, 'Orbi', 'Tarefas')
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('cria a nota e devolve a tarefa', () => {
    const tarefa = criarTarefa(cofre, { titulo: 'Ligar para o cliente', prioridade: 'alta' }, agora)
    expect(tarefa.titulo).toBe('Ligar para o cliente')
    expect(tarefa.id).toBe('t-20261119-001')
    expect(tarefa.prioridade).toBe('alta')
    expect(readdirSync(pasta)).toEqual(['Ligar para o cliente.md'])
    expect(readFileSync(join(pasta, 'Ligar para o cliente.md'), 'utf8')).toContain(
      'id: t-20261119-001'
    )
  })

  it('o título "sujo" vira um nome seguro', () => {
    const tarefa = criarTarefa(cofre, { titulo: 'Plano: A/B?' }, agora)
    expect(tarefa.arquivo).toBe('Plano A B.md')
  })

  it('título vazio é erro com frase gentil, e nada é criado', () => {
    expect(() => criarTarefa(cofre, { titulo: '   ' }, agora)).toThrow(
      'Escreva algo para capturar.'
    )
    expect(readdirSync(pasta)).toEqual([])
  })

  it('nunca sobrescreve: o segundo com o mesmo título vira "2"', () => {
    const primeira = criarTarefa(cofre, { titulo: 'Repetida' }, agora)
    writeFileSync(join(pasta, primeira.arquivo), 'EDITADO NO OBSIDIAN')
    const segunda = criarTarefa(cofre, { titulo: 'Repetida' }, agora)
    const terceira = criarTarefa(cofre, { titulo: 'Repetida' }, agora)

    expect(segunda.arquivo).toBe('Repetida 2.md')
    expect(terceira.arquivo).toBe('Repetida 3.md')
    expect(readFileSync(join(pasta, 'Repetida.md'), 'utf8')).toBe('EDITADO NO OBSIDIAN')
  })

  it('os ids sobem a cada tarefa do dia', () => {
    const a = criarTarefa(cofre, { titulo: 'A' }, agora)
    const b = criarTarefa(cofre, { titulo: 'B' }, agora)
    expect([a.id, b.id]).toEqual(['t-20261119-001', 't-20261119-002'])
  })

  it('cria a pasta Tarefas se ela sumiu', () => {
    rmSync(pasta, { recursive: true })
    criarTarefa(cofre, { titulo: 'Volta a pasta' }, agora)
    expect(readdirSync(pasta)).toEqual(['Volta a pasta.md'])
  })

  it('recusa se a pasta Orbi não existe no cofre', () => {
    const outro = mkdtempSync(join(tmpdir(), 'orbi-sem-orbi-'))
    try {
      mkdirSync(join(outro, 'Notas'))
      expect(() => criarTarefa(outro, { titulo: 'x' }, agora)).toThrow('Não encontrei a pasta Orbi')
    } finally {
      rmSync(outro, { recursive: true, force: true })
    }
  })

  it('não mexe em outras notas do cofre', () => {
    const nota = join(cofre, 'minha-nota.md')
    writeFileSync(nota, 'meu texto')
    criarTarefa(cofre, { titulo: 'Nova' }, agora)
    expect(readFileSync(nota, 'utf8')).toBe('meu texto')
  })
})
