import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { criarTarefa } from '../src/main/cofre/captura'
import { mudarStatusDaTarefa } from '../src/main/cofre/status'
import { lerProjetos, pastaDosProjetos } from '../src/main/cofre/projetos'
import {
  criarProjeto,
  lerProjetosComTarefas,
  mudarStatusDoProjeto,
  renomearProjeto
} from '../src/main/cofre/gestao-de-projetos'
import { lerTarefas } from '../src/main/cofre/tarefas'

describe('gestão de projetos', () => {
  let cofre: string
  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-gestao-'))
    prepararCofre(cofre)
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  const nota = (nome: string): string => join(pastaDosProjetos(cofre), `${nome}.md`)

  it('cria a nota com status ativo; nome repetido (mesmo com outra caixa) ou inválido é recusado', () => {
    expect(criarProjeto(cofre, 'Alfa')).toEqual({ ok: true })
    expect(readFileSync(nota('Alfa'), 'utf8')).toBe('---\nstatus: ativo\n---\n')
    expect(criarProjeto(cofre, 'alfa').ok).toBe(false)
    expect(criarProjeto(cofre, 'a]]b').ok).toBe(false)
    expect(criarProjeto(cofre, '').ok).toBe(false)
    expect(criarProjeto(cofre, 42).ok).toBe(false)
    expect(lerProjetos(cofre)).toHaveLength(1)
  })

  it('cria a pasta se o cofre foi preparado em versão antiga', () => {
    rmSync(pastaDosProjetos(cofre), { recursive: true })
    expect(criarProjeto(cofre, 'Alfa')).toEqual({ ok: true })
    expect(lerProjetos(cofre).map((p) => p.nome)).toEqual(['Alfa'])
  })

  it('arquivar e restaurar trocam só a linha status e preservam o resto da nota', () => {
    writeFileSync(nota('Alfa'), '---\nstatus: ativo\ncliente: X\n---\nAnotações **minhas**\n')
    expect(mudarStatusDoProjeto(cofre, 'Alfa', 'arquivado')).toEqual({ ok: true })
    expect(readFileSync(nota('Alfa'), 'utf8')).toBe(
      '---\nstatus: arquivado\ncliente: X\n---\nAnotações **minhas**\n'
    )
    expect(lerProjetos(cofre)[0].status).toBe('arquivado')
    expect(mudarStatusDoProjeto(cofre, 'Alfa', 'ativo')).toEqual({ ok: true })
    expect(lerProjetos(cofre)[0].status).toBe('ativo')
  })

  it('arquivar recusa status estranho e projeto que não existe', () => {
    criarProjeto(cofre, 'Alfa')
    expect(mudarStatusDoProjeto(cofre, 'Alfa', 'apagado').ok).toBe(false)
    expect(mudarStatusDoProjeto(cofre, 'Nada', 'arquivado').ok).toBe(false)
  })

  it('renomear muda a nota e a linha projeto das tarefas, sem mexer nas de outros projetos', () => {
    criarProjeto(cofre, 'Alfa')
    criarProjeto(cofre, 'Beta')
    const a = criarTarefa(cofre, { titulo: 'Tarefa A', projeto: 'Alfa' })
    const b = criarTarefa(cofre, { titulo: 'Tarefa B', projeto: 'Beta' })
    expect(renomearProjeto(cofre, 'Alfa', 'Gama')).toEqual({ ok: true })
    expect(lerProjetos(cofre).map((p) => p.nome)).toEqual(['Beta', 'Gama'])
    const tarefas = lerTarefas(cofre).tarefas
    expect(tarefas.find((t) => t.arquivo === a.arquivo)?.projeto).toBe('Gama')
    expect(tarefas.find((t) => t.arquivo === b.arquivo)?.projeto).toBe('Beta')
  })

  it('renomear recusa nome já usado, inválido ou projeto inexistente', () => {
    criarProjeto(cofre, 'Alfa')
    criarProjeto(cofre, 'Beta')
    expect(renomearProjeto(cofre, 'Alfa', 'beta').ok).toBe(false)
    expect(renomearProjeto(cofre, 'Alfa', 'x|y').ok).toBe(false)
    expect(renomearProjeto(cofre, 'Nada', 'Novo').ok).toBe(false)
    expect(lerProjetos(cofre).map((p) => p.nome)).toEqual(['Alfa', 'Beta'])
  })

  it('renomear só a caixa das letras funciona', () => {
    criarProjeto(cofre, 'alfa')
    expect(renomearProjeto(cofre, 'alfa', 'Alfa')).toEqual({ ok: true })
    expect(lerProjetos(cofre).map((p) => p.nome)).toEqual(['Alfa'])
  })

  it('lista cada projeto com as tarefas por fazer e as concluídas', () => {
    criarProjeto(cofre, 'Alfa')
    criarProjeto(cofre, 'Vazio')
    const t1 = criarTarefa(cofre, { titulo: 'Por fazer', projeto: 'Alfa' })
    const t2 = criarTarefa(cofre, { titulo: 'Feita', projeto: 'Alfa' })
    criarTarefa(cofre, { titulo: 'De outro lugar' })
    mudarStatusDaTarefa(cofre, t2.arquivo, 'concluida')
    mudarStatusDaTarefa(cofre, t1.arquivo, 'fazendo')
    const lista = lerProjetosComTarefas(cofre)
    const alfa = lista.find((p) => p.nome === 'Alfa')
    expect(alfa?.pendentes).toEqual([{ arquivo: t1.arquivo, titulo: 'Por fazer', fazendo: true }])
    expect(alfa?.concluidas).toBe(1)
    expect(lista.find((p) => p.nome === 'Vazio')).toMatchObject({ pendentes: [], concluidas: 0 })
  })
})
