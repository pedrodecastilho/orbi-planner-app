import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Tarefa } from '../src/shared/tipos'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { criarTarefa } from '../src/main/cofre/captura'
import {
  alterarStatusNoTexto,
  mudarStatusDaTarefa,
  nomeDeNotaValido
} from '../src/main/cofre/status'
import { aplicarPuladas } from '../src/main/cofre/tarefas'

const nota = (...linhas: string[]): string => linhas.join('\n')

describe('alterarStatusNoTexto', () => {
  it('troca só a linha de status e deixa o resto idêntico', () => {
    const original = nota(
      '---',
      'id: t-1',
      'status: fazendo',
      'prioridade: alta',
      'prazo: 2026-11-20',
      'projeto: "[[AMS Cliente X]]"',
      'pomodoros: 3',
      '---',
      '',
      'Anotações livres com [[link]] e **negrito**.',
      '- [ ] subtarefa'
    )
    const { texto, statusAnterior } = alterarStatusNoTexto(original, 'concluida')
    expect(statusAnterior).toBe('fazendo')
    expect(texto).toBe(original.replace('status: fazendo', 'status: concluida'))
  })

  it('funciona com quebras de linha do Windows e as mantém', () => {
    const original = ['---', 'id: t-1', 'status: pendente', '---', 'texto'].join('\r\n')
    const { texto } = alterarStatusNoTexto(original, 'concluida')
    expect(texto).toBe(['---', 'id: t-1', 'status: concluida', '---', 'texto'].join('\r\n'))
  })

  it('aceita o status escrito com aspas ou outra grafia', () => {
    const { texto, statusAnterior } = alterarStatusNoTexto(
      nota('---', 'status: "Concluída"', '---', ''),
      'pendente'
    )
    expect(statusAnterior).toBe('concluida')
    expect(texto).toBe(nota('---', 'status: pendente', '---', ''))
  })

  it('sem linha de status, acrescenta no fim do frontmatter', () => {
    const { texto, statusAnterior } = alterarStatusNoTexto(
      nota('---', 'id: t-1', 'prioridade: alta', '---', 'corpo'),
      'concluida'
    )
    expect(statusAnterior).toBe('pendente')
    expect(texto).toBe(
      nota('---', 'id: t-1', 'prioridade: alta', 'status: concluida', '---', 'corpo')
    )
  })

  it('sem frontmatter, cria um e mantém o texto original inteiro', () => {
    const { texto } = alterarStatusNoTexto('só uma anotação\noutra linha', 'concluida')
    expect(texto).toBe(nota('---', 'status: concluida', '---', 'só uma anotação', 'outra linha'))
  })

  it('acrescenta o id só se a nota não tiver', () => {
    const sem = alterarStatusNoTexto(nota('---', 'status: pendente', '---', ''), 'concluida', 't-9')
    expect(sem.texto).toBe(nota('---', 'id: t-9', 'status: concluida', '---', ''))

    const com = alterarStatusNoTexto(
      nota('---', 'id: t-1', 'status: pendente', '---', ''),
      'concluida',
      't-9'
    )
    expect(com.texto).toBe(nota('---', 'id: t-1', 'status: concluida', '---', ''))
  })

  it('não confunde "status" dentro do corpo com o do frontmatter', () => {
    const original = nota('---', 'id: t-1', '---', 'status: isto é texto da nota')
    const { texto } = alterarStatusNoTexto(original, 'concluida')
    expect(texto).toBe(
      nota('---', 'id: t-1', 'status: concluida', '---', 'status: isto é texto da nota')
    )
  })

  it('desfazer devolve o status anterior', () => {
    const original = nota('---', 'id: t-1', 'status: fazendo', '---', 'corpo')
    const feito = alterarStatusNoTexto(original, 'concluida')
    const desfeito = alterarStatusNoTexto(feito.texto, feito.statusAnterior)
    expect(desfeito.texto).toBe(original)
  })
})

describe('nomeDeNotaValido', () => {
  it('aceita um nome simples de nota', () => {
    expect(nomeDeNotaValido('Ligar para o cliente.md')).toBe(true)
  })
  it('recusa caminhos, outras extensões e valores estranhos', () => {
    expect(nomeDeNotaValido('../Rotina.md')).toBe(false)
    expect(nomeDeNotaValido('Sub/Nota.md')).toBe(false)
    expect(nomeDeNotaValido('foto.png')).toBe(false)
    expect(nomeDeNotaValido('')).toBe(false)
    expect(nomeDeNotaValido(42)).toBe(false)
    expect(nomeDeNotaValido(null)).toBe(false)
  })
})

describe('mudarStatusDaTarefa (com arquivos de verdade)', () => {
  let cofre: string
  let pasta: string
  const agora = new Date(2026, 10, 19, 10, 0, 0)

  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-status-'))
    prepararCofre(cofre)
    pasta = join(cofre, 'Orbi', 'Tarefas')
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('conclui a tarefa e preserva as anotações', () => {
    const original = nota(
      '---',
      'id: t-1',
      'status: fazendo',
      '---',
      'Minhas anotações importantes.'
    )
    writeFileSync(join(pasta, 'A.md'), original)

    expect(mudarStatusDaTarefa(cofre, 'A.md', 'concluida', agora)).toEqual({
      ok: true,
      statusAnterior: 'fazendo'
    })
    expect(readFileSync(join(pasta, 'A.md'), 'utf8')).toBe(
      nota(
        '---',
        'id: t-1',
        'status: concluida',
        'concluida_em: 2026-11-19T10:00',
        '---',
        'Minhas anotações importantes.'
      )
    )
  })

  it('dá um id à nota que não tinha', () => {
    writeFileSync(join(pasta, 'B.md'), nota('---', 'status: pendente', '---', ''))
    mudarStatusDaTarefa(cofre, 'B.md', 'concluida', agora)
    expect(readFileSync(join(pasta, 'B.md'), 'utf8')).toBe(
      nota(
        '---',
        'id: t-20261119-001',
        'status: concluida',
        'concluida_em: 2026-11-19T10:00',
        '---',
        ''
      )
    )
  })

  it('concluir e desfazer na tarefa criada pela captura volta ao que era', () => {
    const t = criarTarefa(cofre, { titulo: 'Capturada', prioridade: 'alta' }, agora)
    const antes = readFileSync(join(pasta, t.arquivo), 'utf8')

    const feito = mudarStatusDaTarefa(cofre, t.arquivo, 'concluida', agora)
    expect(readFileSync(join(pasta, t.arquivo), 'utf8')).toContain('status: concluida')
    expect(feito.ok && feito.statusAnterior).toBe('pendente')

    mudarStatusDaTarefa(cofre, t.arquivo, 'pendente', agora)
    expect(readFileSync(join(pasta, t.arquivo), 'utf8')).toBe(antes)
  })

  it('tarefa que sumiu do cofre dá uma frase clara e não cria nada', () => {
    expect(mudarStatusDaTarefa(cofre, 'Fantasma.md', 'concluida', agora)).toEqual({
      ok: false,
      erro: 'Esta tarefa não está mais no cofre.'
    })
  })

  it('recusa nomes que tentam sair da pasta de tarefas', () => {
    writeFileSync(join(cofre, 'Orbi', 'Rotina.md'), 'minha rotina')
    const r = mudarStatusDaTarefa(cofre, '../Rotina.md', 'concluida', agora)
    expect(r.ok).toBe(false)
    expect(readFileSync(join(cofre, 'Orbi', 'Rotina.md'), 'utf8')).toBe('minha rotina')
  })
})

describe('aplicarPuladas', () => {
  const t = (arquivo: string): Tarefa => ({
    id: null,
    titulo: arquivo,
    arquivo,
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
  })
  const nomes = (lista: Tarefa[]): string[] => lista.map((x) => x.arquivo)

  it('sem puladas, a fila fica como está', () => {
    expect(nomes(aplicarPuladas([t('a'), t('b')], []))).toEqual(['a', 'b'])
  })
  it('a pulada vai para o fim', () => {
    expect(nomes(aplicarPuladas([t('a'), t('b'), t('c')], ['a']))).toEqual(['b', 'c', 'a'])
  })
  it('várias puladas rodam na ordem em que foram puladas', () => {
    expect(nomes(aplicarPuladas([t('a'), t('b'), t('c')], ['a', 'b']))).toEqual(['c', 'a', 'b'])
  })
  it('ignora nomes que não estão mais na fila e repetidos', () => {
    expect(nomes(aplicarPuladas([t('a'), t('b')], ['sumiu', 'a', 'a']))).toEqual(['b', 'a'])
  })
  it('não altera a lista original', () => {
    const fila = [t('a'), t('b')]
    aplicarPuladas(fila, ['a'])
    expect(nomes(fila)).toEqual(['a', 'b'])
  })
})
