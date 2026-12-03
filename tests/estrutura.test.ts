import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cofreEstaPronto, prepararCofre } from '../src/main/cofre/estrutura'

// Cada teste usa uma pasta temporária nova, apagada no fim. Nenhum cofre real é tocado.
let cofre: string

beforeEach(() => {
  cofre = mkdtempSync(join(tmpdir(), 'orbi-teste-'))
})

afterEach(() => {
  rmSync(cofre, { recursive: true, force: true })
})

describe('prepararCofre', () => {
  it('cria Orbi/ com os três arquivos e as pastas Tarefas, Rotinas e Projetos', () => {
    const resultado = prepararCofre(cofre)

    expect(resultado.pastaOrbi).toBe(join(cofre, 'Orbi'))
    expect(resultado.criados.sort()).toEqual(
      ['Configuracoes.md', 'Lembretes.md', 'Rotina.md', 'Rotinas/', 'Tarefas/', 'Projetos/'].sort()
    )
    expect(resultado.jaExistiam).toEqual([])
    expect(existsSync(join(cofre, 'Orbi', 'Rotina.md'))).toBe(true)
    expect(existsSync(join(cofre, 'Orbi', 'Lembretes.md'))).toBe(true)
    expect(existsSync(join(cofre, 'Orbi', 'Configuracoes.md'))).toBe(true)
    expect(statSync(join(cofre, 'Orbi', 'Tarefas')).isDirectory()).toBe(true)
    expect(statSync(join(cofre, 'Orbi', 'Rotinas')).isDirectory()).toBe(true)
    expect(statSync(join(cofre, 'Orbi', 'Projetos')).isDirectory()).toBe(true)
  })

  it('cria também a pasta do cofre se ela ainda não existir', () => {
    const novaPasta = join(cofre, 'nao-existe-ainda')
    prepararCofre(novaPasta)
    expect(existsSync(join(novaPasta, 'Orbi', 'Rotina.md'))).toBe(true)
  })

  it('NUNCA sobrescreve um arquivo editado pelo usuário', () => {
    prepararCofre(cofre)
    const rotina = join(cofre, 'Orbi', 'Rotina.md')
    writeFileSync(rotina, 'minha rotina, editada no Obsidian', 'utf8')

    const resultado = prepararCofre(cofre)

    expect(readFileSync(rotina, 'utf8')).toBe('minha rotina, editada no Obsidian')
    expect(resultado.criados).toEqual([])
    expect(resultado.jaExistiam).toContain('Rotina.md')
  })

  it('só cria o que falta', () => {
    prepararCofre(cofre)
    rmSync(join(cofre, 'Orbi', 'Lembretes.md'))

    const resultado = prepararCofre(cofre)

    expect(resultado.criados).toEqual(['Lembretes.md'])
    expect(resultado.jaExistiam).toHaveLength(5)
  })

  it('não mexe em outros arquivos do cofre', () => {
    const nota = join(cofre, 'minha-nota.md')
    writeFileSync(nota, 'conteúdo', 'utf8')
    prepararCofre(cofre)
    expect(readFileSync(nota, 'utf8')).toBe('conteúdo')
  })

  it('grava os valores padrão do Pomodoro em Configuracoes.md', () => {
    prepararCofre(cofre)
    const texto = readFileSync(join(cofre, 'Orbi', 'Configuracoes.md'), 'utf8')
    expect(texto).toContain('foco_minutos: 25')
    expect(texto).toContain('pausa_minutos: 5')
    expect(texto).toContain('pausa_longa_minutos: 15')
    expect(texto).toContain('voltas_ate_pausa_longa: 4')
  })
})

describe('cofreEstaPronto', () => {
  it('é falso antes e verdadeiro depois de preparar', () => {
    expect(cofreEstaPronto(cofre)).toBe(false)
    prepararCofre(cofre)
    expect(cofreEstaPronto(cofre)).toBe(true)
  })
})
