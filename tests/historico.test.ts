import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { blocoDoResumo, comFimDoDia } from '../src/main/cofre/diario'
import {
  diaValido,
  lerDetalheDoDia,
  lerDetalheDoTexto,
  lerDiaDoTexto,
  listarDias
} from '../src/main/cofre/historico'
import { descreverDia } from '../src/shared/historico'
import type { ResumoDoDia } from '../src/shared/resumo'

const resumo: ResumoDoDia = {
  dia: '2026-12-03',
  concluidas: [
    { titulo: 'Fechar o chamado', arquivo: 'Fechar o chamado.md', hora: '10:15' },
    { titulo: 'Ler e-mails', arquivo: 'Rotinas/Ler e-mails.md', hora: '08:40' },
    { titulo: 'Feita no Obsidian', arquivo: 'Feita no Obsidian.md', hora: '' }
  ],
  adiadas: 1,
  pomodoros: 5,
  focoMinutos: 125,
  pausaMinutos: 25,
  lancheMinutos: 15,
  almocoMinutos: 60,
  tempoPorTarefa: [
    { titulo: 'Fechar o chamado', minutos: 80, sessoes: 3 },
    { titulo: 'A | B', minutos: 45, sessoes: 2 }
  ],
  tempoPorProjeto: [
    { projeto: 'AMS', minutos: 80, sessoes: 3 },
    { projeto: null, minutos: 45, sessoes: 2 }
  ],
  lembretes: {}
}

describe('histórico de dias', () => {
  let cofre: string
  let diario: string
  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-historico-'))
    prepararCofre(cofre)
    diario = join(cofre, 'Orbi', 'Diario')
    mkdirSync(diario, { recursive: true })
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('valida o dia', () => {
    expect(diaValido('2026-12-03')).toBe(true)
    for (const ruim of ['2026-13-01', '2026-02-30', '../x', '2026-12-3', '', null, 5]) {
      expect(diaValido(ruim)).toBe(false)
    }
  })

  it('lê os números do cabeçalho; campo faltando ou estranho vira zero ou null', () => {
    const d = lerDiaDoTexto(
      '2026-12-03',
      '---\npomodoros: 5\nfoco_minutos: muito\nconcluidas: 3\nadiadas: 1\nencerrado: automatico\n---\n'
    )
    expect(d).toEqual({
      dia: '2026-12-03',
      pomodoros: 5,
      focoMinutos: 0,
      pausaMinutos: 0,
      lancheMinutos: 0,
      almocoMinutos: 0,
      concluidas: 3,
      adiadas: 1,
      encerrado: 'automatico'
    })
    const aberto = lerDiaDoTexto('2026-12-04', '---\ndata: 2026-12-04\npomodoros: 2\n---\n')
    expect([aberto.encerrado, aberto.concluidas]).toEqual([null, null])
    expect(lerDiaDoTexto('2026-12-04', 'sem cabeçalho').pomodoros).toBe(0)
  })

  it('lista do mais recente ao mais antigo, ignora arquivos que não são dia e limita', () => {
    for (const d of ['2026-12-01', '2026-12-03', '2026-12-02']) {
      writeFileSync(join(diario, `${d}.md`), `---\npomodoros: ${Number(d.slice(-2))}\n---\n`)
    }
    writeFileSync(join(diario, 'rascunho.md'), 'x')
    writeFileSync(join(diario, '2026-13-45.md'), 'x')
    const tudo = listarDias(cofre, 30)
    expect(tudo.dias.map((d) => d.dia)).toEqual(['2026-12-03', '2026-12-02', '2026-12-01'])
    expect(tudo.temMais).toBe(false)
    const dois = listarDias(cofre, 2)
    expect(dois.dias.map((d) => d.pomodoros)).toEqual([3, 2])
    expect(dois.temMais).toBe(true)
  })

  it('sem pasta do Diário a lista é vazia', () => {
    rmSync(diario, { recursive: true })
    expect(listarDias(cofre, 30)).toEqual({ dias: [], temMais: false })
  })

  it('lê o resumo que o próprio Orbi escreveu (ida e volta)', () => {
    const texto = comFimDoDia(null, resumo, 'manual')
    expect(texto).toContain(blocoDoResumo(resumo))
    const d = lerDetalheDoTexto('2026-12-03', texto)
    expect(d.temResumo).toBe(true)
    expect(d.concluidas).toEqual([
      { titulo: 'Fechar o chamado', hora: '10:15' },
      { titulo: 'Ler e-mails', hora: '08:40' },
      { titulo: 'Feita no Obsidian', hora: '' }
    ])
    expect(d.tempoPorTarefa).toEqual([
      { nome: 'Fechar o chamado', foco: '1 h 20 min', minutos: 80, sessoes: 3 },
      { nome: 'A | B', foco: '45 min', minutos: 45, sessoes: 2 }
    ])
    expect(d.tempoPorProjeto).toEqual([
      { nome: 'AMS', foco: '1 h 20 min', minutos: 80, sessoes: 3 },
      { nome: 'Sem projeto', foco: '45 min', minutos: 45, sessoes: 2 }
    ])
  })

  it('dia sem resumo (não encerrado) devolve só temResumo falso', () => {
    writeFileSync(join(diario, '2026-12-04.md'), '---\npomodoros: 2\n---\nminhas notas\n')
    expect(lerDetalheDoDia(cofre, '2026-12-04')).toEqual({
      dia: '2026-12-04',
      temResumo: false,
      concluidas: [],
      tempoPorTarefa: [],
      tempoPorProjeto: []
    })
  })

  it('o detalhe recusa dia inválido e diário que não existe', () => {
    expect(lerDetalheDoDia(cofre, '../../Orbi/Rotina')).toBeNull()
    expect(lerDetalheDoDia(cofre, '2026-12-09')).toBeNull()
  })

  it('não altera nenhum diário', () => {
    const texto = comFimDoDia(null, resumo, 'manual')
    writeFileSync(join(diario, '2026-12-03.md'), texto)
    listarDias(cofre, 30)
    lerDetalheDoDia(cofre, '2026-12-03')
    expect(readFileSync(join(diario, '2026-12-03.md'), 'utf8')).toBe(texto)
  })

  it('descreve o dia da semana', () => {
    expect(descreverDia('2026-12-03')).toBe('quinta, 03/12')
    expect(descreverDia('lixo')).toBe('lixo')
  })
})
