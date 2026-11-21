import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { mudarStatusDaTarefa } from '../src/main/cofre/status'
import {
  caminhoDoDiario,
  diarioEncerrado,
  gravarFimDoDia,
  registrarPomodoroNoDiario
} from '../src/main/cofre/diario'
import { calcularResumo } from '../src/main/cofre/resumo'
import {
  diaJaEncerrado,
  diasParaEncerrar,
  encerrarAutomaticamente
} from '../src/main/cofre/fimDoDia'
import {
  ControleDoFimDoDia,
  HORA_DO_FIM_DO_DIA,
  MAIS_TARDE_MS
} from '../src/main/lembretes/fimDoDia'
import { TEMPO_NA_TELA_MS } from '../src/main/lembretes/fixos'

const quando = (h: number, m = 0, s = 0, dia = 21): Date => new Date(2026, 10, dia, h, m, s)
const sim = (): boolean => true
const nao = (): boolean => false

describe('lembrete das 18:00', () => {
  it('antes da hora nada; na hora avisa uma vez', () => {
    const c = new ControleDoFimDoDia()
    expect(c.verificar(quando(17, 59), HORA_DO_FIM_DO_DIA, sim)).toBeNull()
    expect(c.verificar(quando(18, 0), HORA_DO_FIM_DO_DIA, sim)).toEqual({ podeAdiar: true })
    expect(c.verificar(quando(18, 0, 30), HORA_DO_FIM_DO_DIA, sim)).toBeNull()
    expect(c.ativo()).toEqual({ podeAdiar: true })
  })

  it('sem motivo para avisar (nada concluído, ou dia já encerrado), não avisa nem depois', () => {
    const c = new ControleDoFimDoDia()
    expect(c.verificar(quando(18, 0), HORA_DO_FIM_DO_DIA, nao)).toBeNull()
    expect(c.verificar(quando(18, 5), HORA_DO_FIM_DO_DIA, sim)).toBeNull()
    expect(c.ativo()).toBeNull()
  })

  it('aberto tarde demais (passou da tolerância) não avisa', () => {
    const c = new ControleDoFimDoDia()
    expect(c.verificar(quando(19, 0), HORA_DO_FIM_DO_DIA, sim)).toBeNull()
  })

  it('Mais tarde volta em 30 minutos, uma vez, e na volta só pode encerrar', () => {
    const c = new ControleDoFimDoDia()
    c.verificar(quando(18, 0), HORA_DO_FIM_DO_DIA, sim)
    expect(c.responder('depois', quando(18, 0, 10))).toBe(true)
    expect(c.ativo()).toBeNull()
    expect(c.verificar(quando(18, 29), HORA_DO_FIM_DO_DIA, sim)).toBeNull()
    const volta = new Date(quando(18, 0, 10).getTime() + MAIS_TARDE_MS)
    expect(c.verificar(volta, HORA_DO_FIM_DO_DIA, sim)).toEqual({ podeAdiar: false })
    expect(c.responder('depois', volta)).toBe(false)
    expect(c.responder('encerrar', volta)).toBe(true)
    expect(c.ativo()).toBeNull()
  })

  it('se você encerrou nesse meio tempo, o "mais tarde" não volta', () => {
    const c = new ControleDoFimDoDia()
    c.verificar(quando(18, 0), HORA_DO_FIM_DO_DIA, sim)
    c.responder('depois', quando(18, 1))
    expect(c.verificar(quando(18, 40), HORA_DO_FIM_DO_DIA, nao)).toBeNull()
  })

  it('ignorar não cobra: o aviso some sozinho e não volta', () => {
    const c = new ControleDoFimDoDia()
    c.verificar(quando(18, 0), HORA_DO_FIM_DO_DIA, sim)
    expect(c.expirar(quando(18, 0, 30))).toBe(false)
    expect(c.expirar(new Date(quando(18, 0).getTime() + TEMPO_NA_TELA_MS))).toBe(true)
    expect(c.ativo()).toBeNull()
    expect(c.verificar(quando(18, 5), HORA_DO_FIM_DO_DIA, sim)).toBeNull()
    expect(c.responder('encerrar', quando(18, 6))).toBe(false)
  })

  it('no dia seguinte avisa de novo', () => {
    const c = new ControleDoFimDoDia()
    c.verificar(quando(18, 0), HORA_DO_FIM_DO_DIA, sim)
    c.responder('encerrar', quando(18, 1))
    expect(c.verificar(quando(18, 0, 0, 22), HORA_DO_FIM_DO_DIA, sim)).toEqual({ podeAdiar: true })
  })
})

describe('encerrar dias que ficaram abertos', () => {
  let cofre: string
  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-auto-'))
    prepararCofre(cofre)
    mkdirSync(join(cofre, 'Orbi', 'Tarefas'), { recursive: true })
    mkdirSync(join(cofre, 'Orbi', 'Rotinas'), { recursive: true })
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  const nota = (pasta: string, nome: string, texto: string): void =>
    writeFileSync(join(cofre, 'Orbi', pasta, nome), texto, 'utf8')

  it('acha ontem (tarefa concluída e/ou pomodoros) e ignora hoje', () => {
    nota('Tarefas', 'A.md', '---\nstatus: pendente\n---\n')
    nota('Tarefas', 'B.md', '---\nstatus: pendente\n---\n')
    mudarStatusDaTarefa(cofre, 'A.md', 'concluida', quando(10, 0, 0, 20))
    mudarStatusDaTarefa(cofre, 'B.md', 'concluida', quando(9, 0, 0, 21))
    registrarPomodoroNoDiario(cofre, 25, quando(8, 0, 0, 19)) // só pomodoro, sem tarefa
    expect(diasParaEncerrar(cofre, '2026-11-21')).toEqual(['2026-11-19', '2026-11-20'])
  })

  it('dia já encerrado não entra de novo', () => {
    nota('Tarefas', 'A.md', '---\nstatus: pendente\n---\n')
    mudarStatusDaTarefa(cofre, 'A.md', 'concluida', quando(10, 0, 0, 20))
    gravarFimDoDia(cofre, calcularResumo(cofre, '2026-11-20'), 'manual')
    expect(diaJaEncerrado(cofre, '2026-11-20')).toBe(true)
    expect(diasParaEncerrar(cofre, '2026-11-21')).toEqual([])
  })

  it('grava o Diário de ontem como automático e é idempotente', () => {
    nota('Tarefas', 'A.md', '---\nstatus: pendente\n---\n')
    mudarStatusDaTarefa(cofre, 'A.md', 'concluida', quando(10, 0, 0, 20))
    const dias = diasParaEncerrar(cofre, '2026-11-21')
    expect(encerrarAutomaticamente(cofre, dias)).toEqual(['2026-11-20'])
    const texto = readFileSync(caminhoDoDiario(cofre, '2026-11-20'), 'utf8')
    expect(texto).toContain('encerrado: automatico')
    expect(texto).toContain('[[A]] (10:00)')
    expect(diarioEncerrado(texto)).toBe(true)
    expect(diasParaEncerrar(cofre, '2026-11-21')).toEqual([])
  })

  it('o resumo de ontem sai certo mesmo depois de a rotina reiniciar a nota', () => {
    // Quem chama encerra ANTES de reiniciar; aqui conferimos que o Diário guarda a tarefa da rotina.
    nota('Rotinas', 'Ler e-mails.md', '---\nstatus: pendente\n---\n')
    mudarStatusDaTarefa(cofre, 'Rotinas/Ler e-mails.md', 'concluida', quando(8, 30, 0, 20))
    encerrarAutomaticamente(cofre, diasParaEncerrar(cofre, '2026-11-21'))
    const texto = readFileSync(caminhoDoDiario(cofre, '2026-11-20'), 'utf8')
    expect(texto).toContain('[[Rotinas/Ler e-mails|Ler e-mails]] (08:30)')
  })

  it('sem nada no passado, não há o que encerrar', () => {
    expect(diasParaEncerrar(cofre, '2026-11-21')).toEqual([])
  })
})
