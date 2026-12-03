import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { criarTarefa } from '../src/main/cofre/captura'
import { editarTarefa } from '../src/main/cofre/edicao'
import { descobrirMudanca, lerTarefaDoTexto } from '../src/main/cofre/tarefas'
import {
  lerProjetos,
  lerProjetosAtivos,
  lerStatusDoProjeto,
  nomeDeProjetoValido,
  pastaDosProjetos
} from '../src/main/cofre/projetos'
import type { Tarefa } from '../src/shared/tipos'

function ler(texto: string): Tarefa {
  const lida = lerTarefaDoTexto('x.md', texto)
  if (!('tarefa' in lida)) throw new Error('não leu')
  return lida.tarefa
}

describe('projetos: status da nota', () => {
  it('só "arquivado" arquiva; ausente, vazio ou estranho contam como ativo', () => {
    expect(lerStatusDoProjeto('---\nstatus: arquivado\n---\n')).toBe('arquivado')
    expect(lerStatusDoProjeto('---\nstatus: Arquivado\n---\n')).toBe('arquivado')
    expect(lerStatusDoProjeto('---\nstatus: ativo\n---\n')).toBe('ativo')
    expect(lerStatusDoProjeto('---\nstatus: talvez\n---\n')).toBe('ativo')
    expect(lerStatusDoProjeto('só texto, sem frontmatter')).toBe('ativo')
    expect(lerStatusDoProjeto('---\nstatus: [quebrado\n---\n')).toBe('ativo')
  })
})

describe('projetos: leitura e gravação no cofre', () => {
  let cofre: string
  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-projetos-'))
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('preparar o cofre cria a pasta Orbi/Projetos', () => {
    const r = prepararCofre(cofre)
    expect(r.criados).toContain('Projetos/')
    expect(lerProjetos(cofre)).toEqual([])
  })

  it('sem a pasta, a lista é vazia (cofre preparado em versão antiga)', () => {
    expect(lerProjetos(cofre)).toEqual([])
  })

  it('lê as notas .md em ordem alfabética e separa os ativos', () => {
    prepararCofre(cofre)
    const pasta = pastaDosProjetos(cofre)
    writeFileSync(join(pasta, 'Zeta.md'), '---\nstatus: ativo\n---\n')
    writeFileSync(join(pasta, 'Alfa.md'), '---\nstatus: arquivado\n---\n')
    writeFileSync(join(pasta, 'Beta.md'), 'sem frontmatter')
    writeFileSync(join(pasta, 'leia-me.txt'), 'não é nota')
    mkdirSync(join(pasta, 'Sub.md'))
    expect(lerProjetos(cofre).map((p) => `${p.nome}:${p.status}`)).toEqual([
      'Alfa:arquivado',
      'Beta:ativo',
      'Zeta:ativo'
    ])
    expect(lerProjetosAtivos(cofre).map((p) => p.nome)).toEqual(['Beta', 'Zeta'])
  })

  it('a captura grava o projeto como link e a leitura devolve o nome', () => {
    prepararCofre(cofre)
    const tarefa = criarTarefa(cofre, { titulo: 'Ligar', projeto: 'AMS Cliente X' })
    expect(tarefa.projeto).toBe('AMS Cliente X')
    const texto = readFileSync(join(cofre, 'Orbi', 'Tarefas', tarefa.arquivo), 'utf8')
    expect(texto).toContain('projeto: "[[AMS Cliente X]]"')
  })

  it('a captura ignora um nome de projeto inválido', () => {
    prepararCofre(cofre)
    const tarefa = criarTarefa(cofre, { titulo: 'Ligar', projeto: 'a]]\nstatus: concluida' })
    expect(tarefa.projeto).toBeNull()
    expect(tarefa.status).toBe('pendente')
  })

  it('a edição troca e tira o projeto; sem o campo, não mexe', () => {
    prepararCofre(cofre)
    const t = criarTarefa(cofre, { titulo: 'Ligar', projeto: 'Alfa' })
    const base = { titulo: 'Ligar', prioridade: null, prazo: null }

    const semMexer = editarTarefa(cofre, t.arquivo, base)
    expect(semMexer.ok && semMexer.tarefa.projeto).toBe('Alfa')

    const trocada = editarTarefa(cofre, t.arquivo, { ...base, projeto: 'Beta' })
    expect(trocada.ok && trocada.tarefa.projeto).toBe('Beta')

    const tirada = editarTarefa(cofre, t.arquivo, { ...base, projeto: null })
    expect(tirada.ok && tirada.tarefa.projeto).toBeNull()
    const texto = readFileSync(join(cofre, 'Orbi', 'Tarefas', t.arquivo), 'utf8')
    expect(texto).not.toContain('projeto')
  })

  it('a edição recusa nome de projeto inválido', () => {
    prepararCofre(cofre)
    const t = criarTarefa(cofre, { titulo: 'Ligar' })
    const r = editarTarefa(cofre, t.arquivo, {
      titulo: 'Ligar',
      prioridade: null,
      prazo: null,
      projeto: 'x]]'
    })
    expect(r.ok).toBe(false)
  })
})

describe('projetos: nome válido e mudança no Obsidian', () => {
  it('recusa o que quebraria o link ou o frontmatter', () => {
    for (const ruim of [
      '',
      ' x',
      'x ',
      'a]]',
      'a[[b',
      'a|b',
      'a/b',
      'a\\b',
      'a"b',
      'a\nb',
      'a#b'
    ]) {
      expect(nomeDeProjetoValido(ruim)).toBe(false)
    }
    expect(nomeDeProjetoValido(42)).toBe(false)
    expect(nomeDeProjetoValido('AMS Cliente X')).toBe(true)
    expect(nomeDeProjetoValido('Projeto 2026 - Ação')).toBe(true)
  })

  it('mudar o projeto no Obsidian conta como tarefa alterada', () => {
    const antes = ler('---\nprojeto: "[[Alfa]]"\n---\n')
    const agora = ler('---\nprojeto: "[[Beta]]"\n---\n')
    expect(descobrirMudanca([agora], antes)?.tipo).toBe('alterada')
  })
})
