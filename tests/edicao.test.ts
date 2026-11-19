import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { criarTarefa } from '../src/main/cofre/captura'
import { definirCamposNoTexto } from '../src/main/cofre/campos'
import { caminhoDaNota, dataValida, definirAdiamento, editarTarefa } from '../src/main/cofre/edicao'
import { montarFilaDeFoco } from '../src/main/cofre/tarefas'

const nota = (...linhas: string[]): string => linhas.join('\n')

describe('definirCamposNoTexto', () => {
  it('troca um campo e deixa todo o resto idêntico', () => {
    const original = nota('---', 'id: t-1', 'prioridade: baixa', 'projeto: "[[X]]"', '---', 'corpo')
    const { texto, anteriores } = definirCamposNoTexto(original, [['prioridade', 'alta']])
    expect(texto).toBe(
      nota('---', 'id: t-1', 'prioridade: alta', 'projeto: "[[X]]"', '---', 'corpo')
    )
    expect(anteriores).toEqual({ prioridade: 'baixa' })
  })

  it('acrescenta o campo que não existia, no fim do frontmatter', () => {
    const { texto, anteriores } = definirCamposNoTexto(nota('---', 'id: t-1', '---', 'corpo'), [
      ['prazo', '2026-11-20']
    ])
    expect(texto).toBe(nota('---', 'id: t-1', 'prazo: 2026-11-20', '---', 'corpo'))
    expect(anteriores).toEqual({ prazo: null })
  })

  it('tira o campo com valor null', () => {
    const { texto, anteriores } = definirCamposNoTexto(
      nota('---', 'id: t-1', 'prazo: 2026-11-20', 'prioridade: alta', '---', 'corpo'),
      [['prazo', null]]
    )
    expect(texto).toBe(nota('---', 'id: t-1', 'prioridade: alta', '---', 'corpo'))
    expect(anteriores).toEqual({ prazo: '2026-11-20' })
  })

  it('tirar um campo que não existe não muda nada', () => {
    const original = nota('---', 'id: t-1', '---', 'corpo')
    expect(definirCamposNoTexto(original, [['prazo', null]]).texto).toBe(original)
  })

  it('sem frontmatter e nada a escrever, devolve o texto como está', () => {
    expect(definirCamposNoTexto('só texto', [['prazo', null]]).texto).toBe('só texto')
  })

  it('mantém as quebras de linha do Windows', () => {
    const original = ['---', 'id: t-1', 'prazo: 2026-11-20', '---', 'corpo'].join('\r\n')
    const { texto } = definirCamposNoTexto(original, [
      ['prazo', '2026-12-01'],
      ['prioridade', 'alta']
    ])
    expect(texto).toBe(
      ['---', 'id: t-1', 'prazo: 2026-12-01', 'prioridade: alta', '---', 'corpo'].join('\r\n')
    )
  })

  it('a ordem dos campos e o texto da nota não mudam', () => {
    const original = nota(
      '---',
      'zeta: 1',
      'alfa: 2',
      'status: pendente',
      '---',
      '# Título',
      '',
      '- item'
    )
    const { texto } = definirCamposNoTexto(original, [['status', 'concluida']])
    expect(texto).toBe(original.replace('status: pendente', 'status: concluida'))
  })

  it('recusa nome de campo estranho', () => {
    expect(() => definirCamposNoTexto('x', [['a b', '1']])).toThrow()
  })
})

describe('dataValida', () => {
  it('aceita datas de verdade e recusa o resto', () => {
    expect(dataValida('2026-11-20')).toBe(true)
    expect(dataValida('2026-02-29')).toBe(false)
    expect(dataValida('2026-13-01')).toBe(false)
    expect(dataValida('amanhã')).toBe(false)
    expect(dataValida(20261120)).toBe(false)
  })
})

describe('editar, adiar e achar a nota (com arquivos de verdade)', () => {
  let cofre: string
  let pasta: string
  const agora = new Date(2026, 10, 19, 10, 0, 0)

  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-edicao-'))
    prepararCofre(cofre)
    pasta = join(cofre, 'Orbi', 'Tarefas')
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('muda prioridade e prazo sem tocar nas anotações', () => {
    writeFileSync(
      join(pasta, 'A.md'),
      nota('---', 'id: t-1', 'status: fazendo', 'pomodoros: 2', '---', 'Minhas anotações.')
    )
    const r = editarTarefa(
      cofre,
      'A.md',
      { titulo: 'A', prioridade: 'alta', prazo: '2026-11-25' },
      agora
    )

    expect(r.ok && r.tarefa.prioridade).toBe('alta')
    expect(r.ok && r.tarefa.prazo).toBe('2026-11-25')
    expect(readFileSync(join(pasta, 'A.md'), 'utf8')).toBe(
      nota(
        '---',
        'id: t-1',
        'status: fazendo',
        'pomodoros: 2',
        'prioridade: alta',
        'prazo: 2026-11-25',
        '---',
        'Minhas anotações.'
      )
    )
  })

  it('"sem prioridade" e "sem prazo" tiram as linhas', () => {
    writeFileSync(
      join(pasta, 'A.md'),
      nota('---', 'id: t-1', 'prioridade: alta', 'prazo: 2026-11-25', '---', '')
    )
    const r = editarTarefa(cofre, 'A.md', { titulo: 'A', prioridade: null, prazo: null }, agora)
    expect(r.ok).toBe(true)
    expect(readFileSync(join(pasta, 'A.md'), 'utf8')).toBe(nota('---', 'id: t-1', '---', ''))
  })

  it('mudar o título renomeia a nota e mantém o id', () => {
    const t = criarTarefa(cofre, { titulo: 'Titulo velho' }, agora)
    const r = editarTarefa(
      cofre,
      t.arquivo,
      { titulo: 'Título novo', prioridade: null, prazo: null },
      agora
    )

    expect(r.ok && r.tarefa.arquivo).toBe('Título novo.md')
    expect(r.ok && r.tarefa.id).toBe(t.id)
    expect(readdirSync(pasta)).toEqual(['Título novo.md'])
  })

  it('título limpo de caracteres proibidos na hora de renomear', () => {
    const t = criarTarefa(cofre, { titulo: 'Original' }, agora)
    const r = editarTarefa(
      cofre,
      t.arquivo,
      { titulo: 'Novo: nome?', prioridade: null, prazo: null },
      agora
    )
    expect(r.ok && r.tarefa.arquivo).toBe('Novo nome.md')
  })

  it('não renomeia por cima de outra tarefa', () => {
    criarTarefa(cofre, { titulo: 'Existente' }, agora)
    const b = criarTarefa(cofre, { titulo: 'Outra' }, agora)
    const r = editarTarefa(
      cofre,
      b.arquivo,
      { titulo: 'Existente', prioridade: 'alta', prazo: null },
      agora
    )

    expect(r).toEqual({ ok: false, erro: 'Já existe uma tarefa com esse título.' })
    expect(readdirSync(pasta).sort()).toEqual(['Existente.md', 'Outra.md'])
    // nada foi gravado na tarefa "Outra"
    expect(readFileSync(join(pasta, 'Outra.md'), 'utf8')).not.toContain('prioridade')
  })

  it('trocar só maiúsculas e minúsculas é permitido', () => {
    const t = criarTarefa(cofre, { titulo: 'ligar' }, agora)
    const r = editarTarefa(
      cofre,
      t.arquivo,
      { titulo: 'Ligar', prioridade: null, prazo: null },
      agora
    )
    expect(r.ok).toBe(true)
    expect(readdirSync(pasta)).toEqual(['Ligar.md'])
  })

  it('título vazio e prazo inválido são erros com frase clara', () => {
    const t = criarTarefa(cofre, { titulo: 'A' }, agora)
    expect(
      editarTarefa(cofre, t.arquivo, { titulo: '  ', prioridade: null, prazo: null }, agora)
    ).toEqual({
      ok: false,
      erro: 'O título não pode ficar vazio.'
    })
    expect(
      editarTarefa(cofre, t.arquivo, { titulo: 'A', prioridade: null, prazo: '2026-02-30' }, agora)
    ).toEqual({ ok: false, erro: 'O prazo não é uma data válida.' })
  })

  it('tarefa que sumiu dá uma frase clara', () => {
    expect(
      editarTarefa(
        cofre,
        'Fantasma.md',
        { titulo: 'Fantasma', prioridade: null, prazo: null },
        agora
      )
    ).toEqual({ ok: false, erro: 'Esta tarefa não está mais no cofre.' })
  })

  it('deixar para amanhã tira a tarefa da fila e desfazer a devolve', () => {
    const t = criarTarefa(cofre, { titulo: 'Adiável' }, agora)
    criarTarefa(cofre, { titulo: 'Outra' }, agora)

    const r = definirAdiamento(cofre, t.arquivo, '2026-11-20', agora)
    expect(r).toEqual({ ok: true, anterior: null })
    expect(readFileSync(join(pasta, t.arquivo), 'utf8')).toContain('adiada_ate: 2026-11-20')

    const hoje = montarFilaDeFoco(cofre, [], '2026-11-19')
    expect(hoje.atual?.titulo).toBe('Outra')
    expect(hoje.naFila).toBe(1)
    expect(hoje.adiadas).toBe(1)

    // No dia seguinte ela volta sozinha.
    expect(montarFilaDeFoco(cofre, [], '2026-11-20').naFila).toBe(2)

    // Desfazer: tira o campo.
    definirAdiamento(cofre, t.arquivo, null, agora)
    expect(readFileSync(join(pasta, t.arquivo), 'utf8')).not.toContain('adiada_ate')
    expect(montarFilaDeFoco(cofre, [], '2026-11-19').naFila).toBe(2)
  })

  it('tarefa concluída não conta como adiada', () => {
    writeFileSync(
      join(pasta, 'A.md'),
      nota('---', 'status: concluida', 'adiada_ate: 2026-12-01', '---', '')
    )
    expect(montarFilaDeFoco(cofre, [], '2026-11-19').adiadas).toBe(0)
  })

  it('caminhoDaNota só devolve notas válidas que existem', () => {
    const t = criarTarefa(cofre, { titulo: 'A' }, agora)
    expect(caminhoDaNota(cofre, t.arquivo)).toBe(join(pasta, 'A.md'))
    expect(caminhoDaNota(cofre, 'Nao existe.md')).toBeNull()
    expect(caminhoDaNota(cofre, '../Rotina.md')).toBeNull()
    expect(existsSync(join(cofre, 'Orbi', 'Rotina.md'))).toBe(true)
    expect(caminhoDaNota(cofre, 42)).toBeNull()
  })
})
