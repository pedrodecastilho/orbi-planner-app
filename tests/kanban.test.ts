import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { criarTarefa } from '../src/main/cofre/captura'
import { mudarStatusDaTarefa } from '../src/main/cofre/status'
import { lerKanban } from '../src/main/cofre/kanban'
import { lerStatus, montarFilaDeFoco, ordenarFila } from '../src/main/cofre/tarefas'
import { caminhoCompleto } from '../src/main/cofre/caminhos'
import { dataComTracos } from '../src/main/cofre/datas'
import type { StatusTarefa, Tarefa } from '../src/shared/tipos'

describe('status bloqueada e aguardando', () => {
  it('lerStatus reconhece os dois e aceita variações', () => {
    expect(lerStatus('bloqueada')).toBe('bloqueada')
    expect(lerStatus('Bloqueado')).toBe('bloqueada')
    expect(lerStatus('Aguardando')).toBe('aguardando')
    expect(lerStatus('algo estranho')).toBe('pendente')
  })

  it('ficam fora da fila de foco', () => {
    const base = {
      prioridade: null,
      prazo: null,
      projeto: null,
      pomodoros: 0,
      estimativa: null,
      adiadaAte: null,
      rotina: null,
      chamado: null,
      atividade: null,
      id: null
    }
    const t = (titulo: string, status: StatusTarefa): Tarefa => ({
      ...base,
      titulo,
      arquivo: `${titulo}.md`,
      status
    })
    const fila = ordenarFila([
      t('a', 'pendente'),
      t('b', 'bloqueada'),
      t('c', 'aguardando'),
      t('d', 'concluida')
    ])
    expect(fila.map((x) => x.titulo)).toEqual(['a'])
  })
})

describe('lerKanban', () => {
  let cofre: string
  const hoje = dataComTracos(new Date())
  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-kanban-'))
    prepararCofre(cofre)
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('cofre sem a pasta Orbi não é acessível', () => {
    const vazio = mkdtempSync(join(tmpdir(), 'orbi-vazio-'))
    try {
      expect(lerKanban(vazio, hoje).cofreAcessivel).toBe(false)
    } finally {
      rmSync(vazio, { recursive: true, force: true })
    }
  })

  it('separa as tarefas por status; bloqueada e aguardando vão para as arquivadas e fora da fila de foco', () => {
    const a = criarTarefa(cofre, { titulo: 'Pendente A', projeto: undefined })
    const b = criarTarefa(cofre, { titulo: 'Fazendo B' })
    const c = criarTarefa(cofre, { titulo: 'Feita C' })
    const d = criarTarefa(cofre, { titulo: 'Bloqueada D' })
    const e = criarTarefa(cofre, { titulo: 'Aguardando E' })
    mudarStatusDaTarefa(cofre, b.arquivo, 'fazendo')
    mudarStatusDaTarefa(cofre, c.arquivo, 'concluida')
    mudarStatusDaTarefa(cofre, d.arquivo, 'bloqueada')
    mudarStatusDaTarefa(cofre, e.arquivo, 'aguardando')
    const k = lerKanban(cofre, hoje)
    expect(k.cofreAcessivel).toBe(true)
    expect(k.pendente.map((x) => x.arquivo)).toEqual([a.arquivo])
    expect(k.fazendo.map((x) => x.arquivo)).toEqual([b.arquivo])
    expect(k.concluida.map((x) => x.titulo)).toEqual(['Feita C'])
    expect(k.concluida[0].hora).toMatch(/^\d{2}:\d{2}$/)
    expect(k.bloqueada.map((x) => x.titulo)).toEqual(['Bloqueada D'])
    expect(k.aguardando.map((x) => x.titulo)).toEqual(['Aguardando E'])
    const fila = montarFilaDeFoco(cofre, [], hoje)
    expect(fila.ordem.sort()).toEqual([a.arquivo, b.arquivo].sort())
  })

  it('concluída de outro dia não aparece; mostra o projeto no cartão', () => {
    const a = criarTarefa(cofre, { titulo: 'Velha' })
    mudarStatusDaTarefa(cofre, a.arquivo, 'concluida')
    const caminho = caminhoCompleto(cofre, a.arquivo)
    writeFileSync(caminho, '---\nstatus: concluida\nconcluida_em: 2020-01-02T09:00\n---\n', 'utf8')
    const b = criarTarefa(cofre, { titulo: 'Com projeto' })
    writeFileSync(
      caminhoCompleto(cofre, b.arquivo),
      '---\nstatus: pendente\nprojeto: "[[AMS]]"\n---\n',
      'utf8'
    )
    const k = lerKanban(cofre, hoje)
    expect(k.concluida).toEqual([])
    expect(k.pendente).toEqual([
      { arquivo: b.arquivo, titulo: 'Com projeto', projeto: 'AMS', hora: null }
    ])
  })

  it('arrastar entre colunas: sair de Concluída limpa a hora, e bloqueada volta a pendente sem perder o resto da nota', () => {
    const a = criarTarefa(cofre, { titulo: 'Vai e volta' })
    const caminho = caminhoCompleto(cofre, a.arquivo)
    expect(mudarStatusDaTarefa(cofre, a.arquivo, 'concluida').ok).toBe(true)
    expect(readFileSync(caminho, 'utf8')).toContain('concluida_em:')
    expect(mudarStatusDaTarefa(cofre, a.arquivo, 'bloqueada').ok).toBe(true)
    expect(readFileSync(caminho, 'utf8')).not.toContain('concluida_em')
    expect(lerKanban(cofre, hoje).bloqueada).toHaveLength(1)
    expect(mudarStatusDaTarefa(cofre, a.arquivo, 'pendente').ok).toBe(true)
    const k = lerKanban(cofre, hoje)
    expect(k.bloqueada).toEqual([])
    expect(k.pendente.map((x) => x.arquivo)).toEqual([a.arquivo])
  })
})
