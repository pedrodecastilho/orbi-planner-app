import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { camposInvalidos, camposInvalidosDoTexto } from '../src/main/cofre/configuracoes'
import { blocoDoResumo } from '../src/main/cofre/diario'
import { mudarStatusDaTarefa } from '../src/main/cofre/status'
import type { ResumoDoDia } from '../src/shared/resumo'

describe('valor inválido em Configuracoes.md', () => {
  it('arquivo certo ou sem os campos: nenhum problema', () => {
    expect(camposInvalidosDoTexto('---\nfoco_minutos: 25\nvolume: 60\n---\n')).toEqual([])
    expect(camposInvalidosDoTexto('---\n---\n')).toEqual([])
    expect(camposInvalidosDoTexto('Sem cabeçalho.')).toEqual([])
  })

  it('diz quais campos estão inválidos', () => {
    const t = [
      '---',
      'foco_minutos: 0',
      'pausa_minutos: dez',
      'volume: 300',
      'hora_fim_do_dia: tarde',
      'som_concluir_tarefa: talvez',
      'pausa_longa_minutos: 15',
      '---'
    ].join('\n')
    expect(camposInvalidosDoTexto(t)).toEqual([
      'foco_minutos',
      'pausa_minutos',
      'hora_fim_do_dia',
      'volume',
      'som_concluir_tarefa'
    ])
  })

  it('cabeçalho quebrado vale como um problema só', () => {
    expect(camposInvalidosDoTexto('---\nfoco_minutos: [25\n---\n')).toEqual(['cabeçalho'])
  })

  it('sem cofre ou sem arquivo, nada a avisar', () => {
    expect(camposInvalidos(null)).toEqual([])
    const vazio = mkdtempSync(join(tmpdir(), 'orbi-inv-'))
    try {
      expect(camposInvalidos(vazio)).toEqual([])
    } finally {
      rmSync(vazio, { recursive: true, force: true })
    }
  })
})

describe('backup falhou no resumo', () => {
  const base: ResumoDoDia = {
    dia: '2026-11-21',
    concluidas: [],
    adiadas: 0,
    pomodoros: 0,
    focoMinutos: 0,
    pausaMinutos: 0,
    lancheMinutos: 0,
    almocoMinutos: 0,
    tempoPorTarefa: [],
    tempoPorProjeto: [],
    lembretes: {}
  }

  it('entra como fato só quando falhou', () => {
    expect(blocoDoResumo(base)).not.toContain('Backup')
    expect(blocoDoResumo({ ...base, backupFalhou: true })).toContain(
      'Backup: falhou hoje e não foi refeito.'
    )
  })
})

describe('falha ao gravar a tarefa', () => {
  let cofre: string
  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-falha-'))
    prepararCofre(cofre)
    mkdirSync(join(cofre, 'Orbi', 'Tarefas'), { recursive: true })
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('arquivo que não aceita gravação devolve erro e não perde o conteúdo; depois do conserto, grava', () => {
    const arquivo = join(cofre, 'Orbi', 'Tarefas', 'A.md')
    writeFileSync(arquivo, '---\nstatus: pendente\n---\nAnotação.\n', 'utf8')
    chmodSync(arquivo, 0o444) // somente leitura
    try {
      const r = mudarStatusDaTarefa(cofre, 'A.md', 'concluida')
      expect(r).toEqual({ ok: false, erro: 'Não consegui gravar a tarefa.' })
      expect(readFileSync(arquivo, 'utf8')).toContain('status: pendente')
    } finally {
      chmodSync(arquivo, 0o666)
    }
    expect(mudarStatusDaTarefa(cofre, 'A.md', 'concluida')).toMatchObject({ ok: true })
    expect(readFileSync(arquivo, 'utf8')).toContain('status: concluida')
    expect(readFileSync(arquivo, 'utf8')).toContain('Anotação.')
  })
})
