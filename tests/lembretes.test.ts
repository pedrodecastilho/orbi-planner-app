import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  categoriaDoTitulo,
  fraseDaPausaComLembretes,
  type LembreteDaPausa
} from '../src/shared/lembretes'
import {
  atualizarModeloAntigoDosLembretes,
  lerHora,
  lerLembretesDoCofre,
  lerLembretesDoTexto,
  type Lembrete
} from '../src/main/lembretes/formato'
import { ControleDeRecorrentes, dentroDaJanela } from '../src/main/lembretes/recorrentes'
import {
  MODELO_ANTIGO_DOS_LEMBRETES,
  MODELO_DOS_LEMBRETES,
  prepararCofre
} from '../src/main/cofre/estrutura'
import { Relogio } from '../src/main/pomodoro/relogio'
import { descreverAviso } from '../src/main/pomodoro/avisos'
import { fraseDaPausa } from '../src/renderer/src/relogio'
import type { EstadoDoRelogio } from '../src/shared/relogio'

const texto = (...linhas: string[]): string => linhas.join('\n')

describe('lerHora', () => {
  it('aceita 09:00, 9h e 15h30', () => {
    expect(lerHora('09:00')).toBe(540)
    expect(lerHora('9h')).toBe(540)
    expect(lerHora('15h30')).toBe(930)
    expect(lerHora('9')).toBe(540)
    expect(lerHora('00:00')).toBe(0)
    expect(lerHora('23:59')).toBe(1439)
  })
  it('recusa o que não é hora', () => {
    expect(lerHora('24:00')).toBeNull()
    expect(lerHora('12:60')).toBeNull()
    expect(lerHora('meio-dia')).toBeNull()
    expect(lerHora('')).toBeNull()
  })
})

describe('lerLembretesDoTexto', () => {
  it('lê recorrentes com intervalo e janela', () => {
    expect(
      lerLembretesDoTexto(
        texto(
          '- Beber água | a cada 60 min | 09:00-18:00',
          '- Alongar | a cada 90 min | 09:00-18:00'
        )
      )
    ).toEqual<Lembrete[]>([
      {
        tipo: 'recorrente',
        titulo: 'Beber água',
        cadaMin: 60,
        janela: { inicioMin: 540, fimMin: 1080 }
      },
      {
        tipo: 'recorrente',
        titulo: 'Alongar',
        cadaMin: 90,
        janela: { inicioMin: 540, fimMin: 1080 }
      }
    ])
  })

  it('lê horário fixo com "às", "as" e "h"', () => {
    expect(
      lerLembretesDoTexto(texto('- Almoço | às 12:00', '- Lanche | as 15h30', '- Café | às 9h'))
    ).toEqual<Lembrete[]>([
      { tipo: 'fixo', titulo: 'Almoço', horaMin: 720 },
      { tipo: 'fixo', titulo: 'Lanche', horaMin: 930 },
      { tipo: 'fixo', titulo: 'Café', horaMin: 540 }
    ])
  })

  it('o intervalo aceita minutos por extenso e horas', () => {
    const [a, b, c] = lerLembretesDoTexto(
      texto('- A | a cada 90 minutos', '- B | a cada 2 h', '- C | A CADA 1 hora')
    )
    expect([a, b, c].map((l) => l.tipo === 'recorrente' && l.cadaMin)).toEqual([90, 120, 60])
  })

  it('sem janela, vale o dia todo', () => {
    const [a] = lerLembretesDoTexto('- Água | a cada 60 min')
    expect(a).toMatchObject({ janela: { inicioMin: 0, fimMin: 1440 } })
  })

  it('a ordem das partes não importa', () => {
    const [a] = lerLembretesDoTexto('- Água | 09:00-18:00 | a cada 60 min')
    expect(a).toMatchObject({
      tipo: 'recorrente',
      cadaMin: 60,
      janela: { inicioMin: 540, fimMin: 1080 }
    })
  })

  it('ignora comentários, títulos, texto solto e linhas sem frequência', () => {
    expect(
      lerLembretesDoTexto(
        texto(
          '# Lembretes',
          'Uma linha por lembrete.',
          '<!-- - Almoço | às 12:00 -->',
          '- Beber um copo de água',
          '- Levantar e alongar',
          '- Água | a cada 60 min'
        )
      ).map((l) => l.titulo)
    ).toEqual(['Água'])
  })

  it('uma linha com parte estranha é ignorada, e as outras continuam valendo', () => {
    expect(
      lerLembretesDoTexto(
        texto('- Água | de vez em quando', '- Alongar | a cada 90 min', '- Lanche | às 25:00')
      ).map((l) => l.titulo)
    ).toEqual(['Alongar'])
  })

  it('janela invertida ou impossível invalida a linha', () => {
    expect(lerLembretesDoTexto('- Água | a cada 60 min | 18:00-09:00')).toEqual([])
    expect(lerLembretesDoTexto('- Água | a cada 60 min | 09:00-25:00')).toEqual([])
  })

  it('tira repetidos (pelo título) e aceita quebras de linha do Windows', () => {
    expect(
      lerLembretesDoTexto(['- Água | a cada 60 min', '- água | a cada 30 min'].join('\r\n'))
    ).toHaveLength(1)
  })

  it('arquivo vazio ou sem lembretes dá lista vazia', () => {
    expect(lerLembretesDoTexto('')).toEqual([])
    expect(lerLembretesDoTexto('só texto')).toEqual([])
  })

  it('o modelo novo do primeiro uso rende os dois recorrentes e os exemplos fixos ficam comentados', () => {
    const lembretes = lerLembretesDoTexto(MODELO_DOS_LEMBRETES)
    expect(lembretes.map((l) => [l.tipo, l.titulo])).toEqual([
      ['recorrente', 'Beber água'],
      ['recorrente', 'Alongar']
    ])
  })
})

describe('recorrentes: o que venceu quando a pausa começa', () => {
  const agua: Lembrete = {
    tipo: 'recorrente',
    titulo: 'Beber água',
    cadaMin: 60,
    janela: { inicioMin: 540, fimMin: 1080 }
  }
  const alongar: Lembrete = {
    tipo: 'recorrente',
    titulo: 'Alongar',
    cadaMin: 90,
    janela: { inicioMin: 540, fimMin: 1080 }
  }
  const hora = (h: number, m = 0): Date => new Date(2026, 10, 21, h, m)

  it('o primeiro intervalo conta a partir da abertura do Orbi', () => {
    const c = new ControleDeRecorrentes(hora(9).getTime())
    expect(c.coletar([agua, alongar], hora(9, 25))).toEqual([]) // pausa às 9:25: ainda não venceu
    expect(c.coletar([agua, alongar], hora(10, 0)).map((l) => l.titulo)).toEqual(['Beber água'])
    expect(c.coletar([agua, alongar], hora(10, 30)).map((l) => l.titulo)).toEqual(['Alongar'])
  })

  it('depois de mostrado só volta depois de outro intervalo', () => {
    const c = new ControleDeRecorrentes(hora(9).getTime())
    c.coletar([agua], hora(10, 0))
    expect(c.coletar([agua], hora(10, 30))).toEqual([])
    expect(c.coletar([agua], hora(11, 0)).map((l) => l.titulo)).toEqual(['Beber água'])
  })

  it('várias pausas seguidas não repetem o lembrete', () => {
    const c = new ControleDeRecorrentes(hora(9).getTime())
    expect(c.coletar([agua], hora(10, 5)).length).toBe(1)
    expect(c.coletar([agua], hora(10, 35)).length).toBe(0)
    expect(c.coletar([agua], hora(10, 59)).length).toBe(0)
  })

  it('espera passar a hora: se ninguém pausou, o lembrete acumula só uma ocorrência', () => {
    const c = new ControleDeRecorrentes(hora(9).getTime())
    // 4 horas sem pausa: na próxima pausa aparece UMA vez, não quatro
    expect(c.coletar([agua], hora(13, 0)).length).toBe(1)
    expect(c.coletar([agua], hora(13, 10)).length).toBe(0)
  })

  it('fora da janela de horário não aparece, e volta a valer dentro dela', () => {
    const c = new ControleDeRecorrentes(hora(7).getTime())
    expect(c.coletar([agua], hora(8, 30))).toEqual([]) // antes das 9h
    expect(c.coletar([agua], hora(9, 5)).length).toBe(1)
    expect(c.coletar([agua], hora(19, 0))).toEqual([]) // depois das 18h
    expect(dentroDaJanela(agua, hora(18, 0))).toBe(false)
    expect(dentroDaJanela(agua, hora(17, 59))).toBe(true)
  })

  it('só considera os recorrentes (o horário fixo é da 5b)', () => {
    const c = new ControleDeRecorrentes(hora(9).getTime())
    const fixo: Lembrete = { tipo: 'fixo', titulo: 'Almoço', horaMin: 720 }
    expect(c.coletar([fixo], hora(13, 0))).toEqual([])
  })

  it('a categoria vem do título: água é azul, o resto é pausa', () => {
    expect(categoriaDoTitulo('Beber água')).toBe('agua')
    expect(categoriaDoTitulo('ÁGUA')).toBe('agua')
    expect(categoriaDoTitulo('Alongar')).toBe('pausa')
    const c = new ControleDeRecorrentes(hora(9).getTime())
    expect(c.coletar([agua, alongar], hora(11, 0))).toEqual<LembreteDaPausa[]>([
      { titulo: 'Beber água', categoria: 'agua' },
      { titulo: 'Alongar', categoria: 'pausa' }
    ])
  })

  it('lembrete que sai do arquivo e volta conta de novo a partir de quando o Orbi o vê', () => {
    const c = new ControleDeRecorrentes(hora(9).getTime())
    c.coletar([agua], hora(10, 0))
    c.coletar([], hora(10, 5)) // saiu do arquivo
    expect(c.coletar([agua], hora(10, 30)).length).toBe(0) // voltou: conta desde agora
    expect(c.coletar([agua], hora(11, 29)).length).toBe(0)
    expect(c.coletar([agua], hora(11, 30)).length).toBe(1)
  })

  it('lembrete acrescentado depois da abertura conta desde que foi visto, não desde a abertura', () => {
    const c = new ControleDeRecorrentes(hora(9).getTime())
    c.coletar([agua], hora(9, 10)) // primeira pausa do dia
    expect(c.coletar([agua, alongar], hora(11, 0)).map((l) => l.titulo)).toEqual(['Beber água'])
    expect(c.coletar([agua, alongar], hora(12, 0)).map((l) => l.titulo)).toEqual(['Beber água'])
    expect(c.coletar([agua, alongar], hora(12, 30)).map((l) => l.titulo)).toEqual(['Alongar'])
  })
})

describe('a frase da pausa com lembretes', () => {
  const agua: LembreteDaPausa = { titulo: 'Beber água', categoria: 'agua' }
  const alongar: LembreteDaPausa = { titulo: 'Alongar', categoria: 'pausa' }
  const lanche: LembreteDaPausa = { titulo: 'Lanche', categoria: 'pausa' }

  it('combina água e alongar', () => {
    expect(fraseDaPausaComLembretes([agua, alongar])).toBe(
      'Hora de uma pausa. Beba água e alongue.'
    )
    expect(fraseDaPausaComLembretes([agua])).toBe('Hora de uma pausa. Beba água.')
    expect(fraseDaPausaComLembretes([alongar])).toBe('Hora de uma pausa. Levante e alongue.')
  })
  it('sem lembretes, a frase de sempre', () => {
    expect(fraseDaPausaComLembretes([])).toBe('Hora de uma pausa. Levante e alongue.')
  })
  it('outro lembrete manda ver as etiquetas', () => {
    expect(fraseDaPausaComLembretes([lanche])).toBe('Hora de uma pausa. Veja os lembretes abaixo.')
    expect(fraseDaPausaComLembretes([agua, lanche])).toBe('Hora de uma pausa. Beba água.')
  })
  it('a notificação do fim do ciclo usa a mesma frase', () => {
    const aviso = descreverAviso({ tipo: 'fim-do-ciclo', ciclo: 1, pausaLonga: false }, 5, null, [
      agua,
      alongar
    ])
    expect(aviso.texto).toBe('Hora de uma pausa. Beba água e alongue.')
  })
  it('a tela de pausa usa a mesma frase', () => {
    const estado = { fase: 'pausa', lembretes: [agua] } as unknown as EstadoDoRelogio
    expect(fraseDaPausa(estado)).toBe('Hora de uma pausa. Beba água.')
  })
})

describe('Relogio entrega os lembretes junto com a pausa', () => {
  it('a pausa começa com os lembretes vencidos; o foco e a espera não pedem', () => {
    const MIN = 60_000
    let agora = 1_000_000_000_000
    let pedidos = 0
    const r = new Relogio({
      lerConfiguracao: () => ({
        focoMin: 1,
        pausaMin: 1,
        pausaLongaMin: 15,
        voltasAtePausaLonga: 4,
        pausaLongaLigada: true,
        rotinaMin: 15,
        lancheMin: 15,
        almocoMin: 60
      }),
      aoMudar: () => undefined,
      aoAcontecer: () => undefined,
      lembretesDaPausa: () => {
        pedidos++
        return [{ titulo: 'Beber água', categoria: 'agua' }]
      },
      agora: () => agora
    })
    r.agir('alternar')
    expect(r.estadoAtual().lembretes).toEqual([])
    for (let falta = MIN; falta > 0; falta -= 500) {
      agora += 500
      r.andar()
    }
    expect(r.estadoAtual().fase).toBe('pausa')
    expect(r.estadoAtual().lembretes).toEqual([{ titulo: 'Beber água', categoria: 'agua' }])
    expect(pedidos).toBe(1)

    for (let falta = MIN; falta > 0; falta -= 500) {
      agora += 500
      r.andar()
    }
    expect(r.estadoAtual().fase).toBe('espera-volta')
    expect(pedidos).toBe(1)

    r.agir('voltar')
    expect(r.estadoAtual().lembretes).toEqual([]) // o novo foco começa limpo
  })
})

describe('atualizarModeloAntigoDosLembretes (com arquivos de verdade)', () => {
  let cofre: string
  let arquivo: string

  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-lembretes-'))
    mkdirSync(join(cofre, 'Orbi'))
    arquivo = join(cofre, 'Orbi', 'Lembretes.md')
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('troca o arquivo que ainda está exatamente como o primeiro uso criou', () => {
    writeFileSync(arquivo, MODELO_ANTIGO_DOS_LEMBRETES)
    expect(atualizarModeloAntigoDosLembretes(cofre)).toBe(true)
    expect(readFileSync(arquivo, 'utf8')).toBe(MODELO_DOS_LEMBRETES)
  })

  it('também reconhece o arquivo com quebras de linha do Windows', () => {
    writeFileSync(arquivo, MODELO_ANTIGO_DOS_LEMBRETES.replace(/\n/g, '\r\n'))
    expect(atualizarModeloAntigoDosLembretes(cofre)).toBe(true)
  })

  it('não toca num arquivo que você editou, nem uma vírgula', () => {
    const editado = MODELO_ANTIGO_DOS_LEMBRETES + '- Meu lembrete\n'
    writeFileSync(arquivo, editado)
    expect(atualizarModeloAntigoDosLembretes(cofre)).toBe(false)
    expect(readFileSync(arquivo, 'utf8')).toBe(editado)
  })

  it('depois de atualizado, não faz mais nada (já não é o modelo antigo)', () => {
    writeFileSync(arquivo, MODELO_ANTIGO_DOS_LEMBRETES)
    atualizarModeloAntigoDosLembretes(cofre)
    expect(atualizarModeloAntigoDosLembretes(cofre)).toBe(false)
  })

  it('sem arquivo, não faz nada', () => {
    expect(atualizarModeloAntigoDosLembretes(cofre)).toBe(false)
  })

  it('um cofre novo já nasce com o modelo novo, que o Orbi entende', () => {
    const novo = mkdtempSync(join(tmpdir(), 'orbi-novo-'))
    try {
      prepararCofre(novo)
      expect(lerLembretesDoCofre(novo).map((l) => l.titulo)).toEqual(['Beber água', 'Alongar'])
    } finally {
      rmSync(novo, { recursive: true, force: true })
    }
  })
})
