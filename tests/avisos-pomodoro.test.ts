import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { descreverAviso } from '../src/main/pomodoro/avisos'
import { lerPerfilNaSaidaDoReg, perfilIndicaNaoPerturbar } from '../src/main/sistema/naoPerturbar'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { criarTarefa } from '../src/main/cofre/captura'
import { somarPomodoro } from '../src/main/cofre/pomodoros'
import { Relogio } from '../src/main/pomodoro/relogio'
import type { EventoDoRelogio } from '../src/main/pomodoro/motor'

describe('descreverAviso', () => {
  it('fim de um ciclo comum', () => {
    expect(descreverAviso({ tipo: 'fim-do-ciclo', ciclo: 1, pausaLonga: false }, 5, null)).toEqual({
      titulo: 'Fim do ciclo',
      texto: 'Hora de uma pausa. Levante e alongue.',
      som: 'fim-do-foco'
    })
  })

  it('fim do quarto ciclo: pausa longa, com os minutos', () => {
    expect(descreverAviso({ tipo: 'fim-do-ciclo', ciclo: 4, pausaLonga: true }, 15, null)).toEqual({
      titulo: 'Pausa longa',
      texto: 'Quatro ciclos concluídos. Descanse 15 minutos.',
      som: 'fim-do-foco'
    })
  })

  it('fim da pausa, com e sem a próxima tarefa', () => {
    const evento: EventoDoRelogio = { tipo: 'fim-da-pausa', pausaLonga: false }
    expect(descreverAviso(evento, 5, 'Revisar chamado')).toEqual({
      titulo: 'Pausa terminou',
      texto: 'Pronto para voltar? Depois: Revisar chamado.',
      som: 'fim-da-pausa'
    })
    expect(descreverAviso(evento, 5, null).texto).toBe('Pronto para voltar?')
  })

  it('o fim da pausa longa também usa o som de "pausa terminou"', () => {
    expect(descreverAviso({ tipo: 'fim-da-pausa', pausaLonga: true }, 15, null).som).toBe(
      'fim-da-pausa'
    )
  })

  it('o tom não tem exclamação nem emoji', () => {
    const eventos: EventoDoRelogio[] = [
      { tipo: 'fim-do-ciclo', ciclo: 1, pausaLonga: false },
      { tipo: 'fim-do-ciclo', ciclo: 4, pausaLonga: true },
      { tipo: 'fim-da-pausa', pausaLonga: false }
    ]
    for (const e of eventos) {
      const a = descreverAviso(e, 5, 'Algo')
      expect(a.titulo + a.texto).not.toMatch(/!|\p{Extended_Pictographic}/u)
    }
  })
})

describe('Não perturbe: lerPerfilNaSaidaDoReg', () => {
  // Saídas reais do `reg query` (a chave do Windows 11), com o Não perturbe desligado e ligado.
  const prefixo = '434201000a0201002a06bd94f7d7062a2b0e5e43420100c20a01d214284d00690063'
  const meio =
    '0072006f0073006f00660074002e005100750069006500740048006f00750072007300500072006f00660069006c0065002e00'
  const sufixo = 'ca280000000000'
  const desligado = `${prefixo}${meio}55006e00720065007300740072006900630074006500640${'0'}${sufixo}`
  const ligado = `${prefixo}${meio}5000720069006f0072006900740079004f006e006c0079${sufixo}`
  const saida = (hex: string): string =>
    `\r\nHKEY_CURRENT_USER\\Software\\...\\windows.data.donotdisturb.quiethourssettings\r\n    Data    REG_BINARY    ${hex}\r\n\r\n`

  it('desligado: Unrestricted', () => {
    expect(lerPerfilNaSaidaDoReg(saida(desligado))).toBe('Unrestricted')
  })

  it('ligado: PriorityOnly', () => {
    expect(lerPerfilNaSaidaDoReg(saida(ligado))).toBe('PriorityOnly')
  })

  it('formato inesperado ou vazio dá null', () => {
    expect(lerPerfilNaSaidaDoReg('')).toBeNull()
    expect(lerPerfilNaSaidaDoReg('ERRO: não foi possível localizar o valor')).toBeNull()
    expect(lerPerfilNaSaidaDoReg(saida('abc'))).toBeNull() // hex com tamanho ímpar
    expect(lerPerfilNaSaidaDoReg(saida('00112233'))).toBeNull() // sem o texto do perfil
  })

  it('só considera ligado quando sabe o perfil e ele não é Unrestricted', () => {
    expect(perfilIndicaNaoPerturbar('Unrestricted')).toBe(false)
    expect(perfilIndicaNaoPerturbar('PriorityOnly')).toBe(true)
    expect(perfilIndicaNaoPerturbar('AlarmsOnly')).toBe(true)
    expect(perfilIndicaNaoPerturbar(null)).toBe(false) // na dúvida, o som toca
  })
})

describe('somarPomodoro (com arquivos de verdade)', () => {
  let cofre: string
  let pasta: string
  const agora = new Date(2026, 10, 20, 10, 0, 0)

  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-pomodoros-'))
    prepararCofre(cofre)
    pasta = join(cofre, 'Orbi', 'Tarefas')
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('soma 1 por ciclo, a partir do 0 da captura', () => {
    const t = criarTarefa(cofre, { titulo: 'Tarefa' }, agora)
    expect(somarPomodoro(cofre, t.arquivo, agora)).toEqual({ ok: true, valor: 1 })
    expect(somarPomodoro(cofre, t.arquivo, agora)).toEqual({ ok: true, valor: 2 })
    expect(readFileSync(join(pasta, t.arquivo), 'utf8')).toContain('pomodoros: 2')
  })

  it('mexe só na linha pomodoros: o resto da nota fica igual', () => {
    const original = [
      '---',
      'id: t-1',
      'status: fazendo',
      'pomodoros: 3',
      'prioridade: alta',
      '---',
      'Minhas anotações.'
    ].join('\n')
    writeFileSync(join(pasta, 'A.md'), original)
    somarPomodoro(cofre, 'A.md', agora)
    expect(readFileSync(join(pasta, 'A.md'), 'utf8')).toBe(
      original.replace('pomodoros: 3', 'pomodoros: 4')
    )
  })

  it('nota sem o campo ou com valor estranho começa de 0', () => {
    writeFileSync(join(pasta, 'B.md'), ['---', 'id: t-2', '---', ''].join('\n'))
    expect(somarPomodoro(cofre, 'B.md', agora)).toMatchObject({ ok: true, valor: 1 })
    writeFileSync(
      join(pasta, 'C.md'),
      ['---', 'id: t-3', 'pomodoros: muitos', '---', ''].join('\n')
    )
    expect(somarPomodoro(cofre, 'C.md', agora)).toMatchObject({ ok: true, valor: 1 })
  })

  it('tarefa que sumiu do cofre dá erro claro e não cria nada', () => {
    expect(somarPomodoro(cofre, 'Fantasma.md', agora)).toEqual({
      ok: false,
      erro: 'Esta tarefa não está mais no cofre.'
    })
  })

  it('funciona em notas da rotina (pasta Rotinas)', () => {
    writeFileSync(join(cofre, 'Orbi', 'Rotina.md'), '- [ ] Ler e-mails')
    // a nota é criada pela rotina; aqui só conferimos que o caminho Rotinas/ é aceito
    writeFileSync(
      join(cofre, 'Orbi', 'Rotinas', 'Ler e-mails.md'),
      ['---', 'id: t-9', 'pomodoros: 1', 'rotina: "Ler e-mails"', '---', ''].join('\n')
    )
    expect(somarPomodoro(cofre, 'Rotinas/Ler e-mails.md', agora)).toMatchObject({
      ok: true,
      valor: 2
    })
  })
})

describe('Relogio entrega o estado novo junto com o evento', () => {
  it('a pausa longa chega com os minutos da pausa', () => {
    const MIN = 60_000
    let agora = 1_000_000_000_000
    const recebidos: Array<[string, number]> = []
    const r = new Relogio({
      lerConfiguracao: () => ({
        focoMin: 1,
        pausaMin: 1,
        pausaLongaMin: 15,
        voltasAtePausaLonga: 1,
        pausaLongaLigada: true,
        rotinaMin: 15,
        lancheMin: 15,
        almocoMin: 60
      }),
      aoMudar: () => undefined,
      aoAcontecer: (evento, estado) => recebidos.push([evento.tipo, estado.minutosDaFase]),
      agora: () => agora
    })
    r.agir('alternar')
    for (let falta = MIN; falta > 0; falta -= 500) {
      agora += 500
      r.andar()
    }
    expect(recebidos).toEqual([['fim-do-ciclo', 15]])
  })
})
