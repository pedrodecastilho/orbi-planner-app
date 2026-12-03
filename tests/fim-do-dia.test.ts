import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { alterarStatusNoTexto, mudarStatusDaTarefa } from '../src/main/cofre/status'
import {
  blocoDoResumo,
  caminhoDoDiario,
  comFimDoDia,
  comMaisUmFeito,
  comMaisUmPomodoro,
  gravarFimDoDia,
  lerFocoDoDiario,
  lerLembretesFeitos,
  registrarLembreteFeito,
  registrarPomodoroNoDiario
} from '../src/main/cofre/diario'
import { calcularResumo, lerConcluidaEm } from '../src/main/cofre/resumo'
import { descreverFoco, frasesDoResumo, type ResumoDoDia } from '../src/shared/resumo'

const quando = (h: number, m = 0, dia = 21): Date => new Date(2026, 10, dia, h, m)

const resumoBase: ResumoDoDia = {
  dia: '2026-11-21',
  concluidas: [
    { titulo: 'Ligar para o cliente', arquivo: 'Ligar para o cliente.md', hora: '10:05' },
    { titulo: 'Ler e-mails', arquivo: 'Rotinas/Ler e-mails.md', hora: '14:32' }
  ],
  adiadas: 1,
  pomodoros: 7,
  focoMinutos: 175,
  pausaMinutos: 0,
  lancheMinutos: 0,
  almocoMinutos: 0,
  tempoPorTarefa: [],
  tempoPorProjeto: [],
  lembretes: { Água: 5 }
}

describe('concluida_em ao concluir', () => {
  const nota = ['---', 'status: pendente', 'prioridade: alta', '---', 'Anotações.'].join('\n')

  it('concluir grava a data e a hora; desfazer tira o campo', () => {
    const feita = alterarStatusNoTexto(nota, 'concluida', null, quando(14, 32)).texto
    expect(feita).toContain('status: concluida')
    expect(feita).toContain('concluida_em: 2026-11-21T14:32')
    expect(feita).toContain('Anotações.')
    expect(lerConcluidaEm(feita)).toBe('2026-11-21T14:32')

    const desfeita = alterarStatusNoTexto(feita, 'pendente', null, quando(14, 33)).texto
    expect(desfeita).toBe(nota)
  })

  it('sem "agora" não mexe em concluida_em (comportamento antigo)', () => {
    expect(alterarStatusNoTexto(nota, 'concluida').texto).not.toContain('concluida_em')
  })

  it('lerConcluidaEm ignora valor estranho', () => {
    expect(lerConcluidaEm('---\nconcluida_em: ontem\n---\n')).toBeNull()
    expect(lerConcluidaEm('sem frontmatter')).toBeNull()
  })
})

describe('diário: pomodoros do dia', () => {
  it('soma pomodoros e minutos de foco, sem apagar o resto', () => {
    let t = comMaisUmFeito(null, '2026-11-21', 'Água')
    t = comMaisUmPomodoro(t, '2026-11-21', 25)
    t = comMaisUmPomodoro(t, '2026-11-21', 25)
    expect(lerFocoDoDiario(t)).toEqual({ pomodoros: 2, focoMinutos: 50 })
    expect(lerLembretesFeitos(t)).toEqual({ Água: 1 })
  })

  it('campo estranho conta como zero', () => {
    const t = '---\npomodoros: muitos\n---\n'
    expect(lerFocoDoDiario(t)).toEqual({ pomodoros: 0, focoMinutos: 0 })
    expect(lerFocoDoDiario(comMaisUmPomodoro(t, '2026-11-21', 25))).toEqual({
      pomodoros: 1,
      focoMinutos: 25
    })
  })
})

describe('diário: fim do dia', () => {
  it('descrições em português', () => {
    expect(descreverFoco(175)).toBe('2 h 55 min')
    expect(descreverFoco(25)).toBe('25 min')
    expect(descreverFoco(120)).toBe('2 h')
    expect(frasesDoResumo(resumoBase)).toBe(
      '2 voltas fechadas, 1 adiada, 7 pomodoros (2 h 55 min de foco).'
    )
    expect(frasesDoResumo({ ...resumoBase, concluidas: [], adiadas: 0, pomodoros: 0 })).toBe(
      '0 voltas fechadas, 0 adiadas, 0 pomodoros.'
    )
  })

  it('o bloco lista as concluídas com link e inclui os lembretes', () => {
    const bloco = blocoDoResumo(resumoBase)
    expect(bloco).toContain('[x] [[Ligar para o cliente]] (10:05)')
    expect(bloco).toContain('[[Rotinas/Ler e-mails|Ler e-mails]] (14:32)')
    expect(bloco).toContain('Lembretes feitos — Água: 5.')
  })

  it('cria o diário, e encerrar de novo troca só o bloco', () => {
    const um = comFimDoDia(null, resumoBase, 'manual')
    expect(um).toContain('encerrado: manual')
    expect(um).toContain('concluidas: 2')
    expect(um).toContain('adiadas: 1')

    const comNota = um + '\nMinha anotação.\n'
    const dois = comFimDoDia(
      comNota,
      { ...resumoBase, concluidas: resumoBase.concluidas.slice(0, 1) },
      'manual'
    )
    expect(dois).toContain('Minha anotação.')
    expect(dois).toContain('concluidas: 1')
    expect(dois.match(/orbi:resumo -->/g)).toHaveLength(2) // abre e fecha, uma vez só
    expect(dois).not.toContain('Ler e-mails')
  })

  it('o que você escreveu antes e depois do bloco também fica', () => {
    const antes = ['---', 'data: 2026-11-21', '---', 'Começo.'].join('\n')
    const um = comFimDoDia(antes, resumoBase, 'automatico')
    expect(um.startsWith('---\ndata: 2026-11-21\nencerrado: automatico')).toBe(true)
    expect(um).toContain('Começo.')
    const editado = um.replace('<!-- /orbi:resumo -->', '<!-- /orbi:resumo -->\n\nDepois.')
    expect(comFimDoDia(editado, resumoBase, 'manual')).toContain('Depois.')
  })
})

describe('com arquivos de verdade', () => {
  let cofre: string
  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-fim-'))
    prepararCofre(cofre)
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  const nota = (pasta: string, nome: string, texto: string): void => {
    mkdirSync(join(cofre, 'Orbi', pasta), { recursive: true })
    writeFileSync(join(cofre, 'Orbi', pasta, nome), texto, 'utf8')
  }

  it('o resumo conta só o que foi concluído hoje pelo Orbi', () => {
    nota('Tarefas', 'A.md', '---\nstatus: pendente\n---\n')
    nota('Tarefas', 'B.md', '---\nstatus: pendente\n---\n')
    nota('Tarefas', 'Ontem.md', '---\nstatus: pendente\n---\n')
    nota('Tarefas', 'Manual.md', '---\nstatus: concluida\n---\n') // sem concluida_em
    nota('Tarefas', 'Adiada.md', '---\nstatus: pendente\nadiada_ate: 2026-11-22\n---\n')
    mudarStatusDaTarefa(cofre, 'B.md', 'concluida', quando(11, 0))
    mudarStatusDaTarefa(cofre, 'A.md', 'concluida', quando(9, 30))
    mudarStatusDaTarefa(cofre, 'Ontem.md', 'concluida', quando(17, 0, 20))
    registrarPomodoroNoDiario(cofre, 25, quando(9, 40))
    registrarPomodoroNoDiario(cofre, 25, quando(10, 10))
    registrarLembreteFeito(cofre, 'Água', quando(10, 15))

    const r = calcularResumo(cofre, '2026-11-21')
    expect(r.concluidas.map((t) => [t.titulo, t.hora])).toEqual([
      ['A', '09:30'],
      ['B', '11:00']
    ])
    expect(r.adiadas).toBe(1)
    expect(r.pomodoros).toBe(2)
    expect(r.focoMinutos).toBe(50)
    expect(r.lembretes).toEqual({ Água: 1 })
  })

  it('tarefa concluída no Obsidian entra no dia em que o arquivo foi modificado, sem hora', () => {
    nota('Tarefas', 'Manual.md', '---\nstatus: concluida\n---\n') // sem concluida_em
    nota('Tarefas', 'Velha.md', '---\nstatus: concluida\n---\n')
    nota('Tarefas', 'Pendente.md', '---\nstatus: pendente\n---\n')
    nota('Tarefas', 'ComHora.md', '---\nstatus: pendente\n---\n')
    mudarStatusDaTarefa(cofre, 'ComHora.md', 'concluida', quando(9, 30))
    utimesSync(join(cofre, 'Orbi', 'Tarefas', 'Manual.md'), quando(15, 0), quando(15, 0))
    utimesSync(join(cofre, 'Orbi', 'Tarefas', 'Velha.md'), quando(15, 0, 20), quando(15, 0, 20))
    utimesSync(join(cofre, 'Orbi', 'Tarefas', 'Pendente.md'), quando(15, 0), quando(15, 0))
    const r = calcularResumo(cofre, '2026-11-21')
    expect(r.concluidas.map((t) => [t.titulo, t.hora])).toEqual([
      ['ComHora', '09:30'],
      ['Manual', '']
    ])
  })

  it('no Diário, a concluída sem hora não leva parênteses', () => {
    const resumo = {
      ...resumoBase,
      concluidas: [{ titulo: 'Manual', arquivo: 'Manual.md', hora: '' }]
    }
    expect(blocoDoResumo(resumo)).toContain('- [x] [[Manual]]\n')
  })

  it('desfazer a conclusão tira a tarefa do resumo', () => {
    nota('Tarefas', 'A.md', '---\nstatus: pendente\n---\n')
    mudarStatusDaTarefa(cofre, 'A.md', 'concluida', quando(9, 30))
    mudarStatusDaTarefa(cofre, 'A.md', 'pendente', quando(9, 31))
    expect(calcularResumo(cofre, '2026-11-21').concluidas).toEqual([])
  })

  it('gravarFimDoDia cria o diário e mantém pomodoros e lembretes', () => {
    registrarPomodoroNoDiario(cofre, 25, quando(9, 40))
    registrarLembreteFeito(cofre, 'Água', quando(10, 15))
    expect(gravarFimDoDia(cofre, calcularResumo(cofre, '2026-11-21'), 'manual')).toBe(true)
    const texto = readFileSync(caminhoDoDiario(cofre, '2026-11-21'), 'utf8')
    expect(texto).toContain('encerrado: manual')
    expect(texto).toContain('pomodoros: 1')
    expect(lerLembretesFeitos(texto)).toEqual({ Água: 1 })
    expect(texto).toContain('## Resumo do dia')
  })

  it('sem a pasta Orbi, não grava', () => {
    const vazio = mkdtempSync(join(tmpdir(), 'orbi-fim-vazio-'))
    try {
      expect(gravarFimDoDia(vazio, resumoBase, 'manual')).toBe(false)
    } finally {
      rmSync(vazio, { recursive: true, force: true })
    }
  })
})
