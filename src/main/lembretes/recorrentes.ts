// Lembretes recorrentes (água, alongar): decidem quais venceram na hora em que uma pausa começa.
//
// Regras do desenho:
//  - Esperam a próxima pausa do Pomodoro e aparecem nela, como etiquetas. Nunca interrompem o foco.
//  - Só valem dentro da janela de horário (por exemplo 09:00-18:00).
//  - Com o relógio pausado por você, esperam (não há pausa começando).
//  - Mostrados uma vez por ocorrência: depois de aparecer, só voltam depois de outro intervalo.
// O primeiro intervalo conta a partir de quando o Orbi abriu.

import type { LembreteDaPausa } from '../../shared/lembretes'
import { categoriaDoTitulo } from '../../shared/lembretes'
import type { Lembrete } from './formato'

type Recorrente = Extract<Lembrete, { tipo: 'recorrente' }>

/** A hora do dia (em minutos desde a meia-noite) está dentro da janela? */
export function dentroDaJanela(lembrete: Recorrente, agora: Date): boolean {
  const minutos = agora.getHours() * 60 + agora.getMinutes()
  return minutos >= lembrete.janela.inicioMin && minutos < lembrete.janela.fimMin
}

export class ControleDeRecorrentes {
  /** Desde quando cada lembrete conta (ms desde 1970): a última vez que apareceu ou, se ainda não apareceu, a abertura. */
  private readonly ultimaVez = new Map<string, number>()
  private primeiraColeta = true

  /** `inicio`: o instante em que o Orbi abriu; o primeiro intervalo conta daqui. */
  constructor(private readonly inicio: number) {}

  /**
   * Chamado quando uma pausa começa: devolve os recorrentes que venceram e os marca como mostrados.
   * Lembretes que sairam do arquivo deixam de ser lembrados.
   */
  coletar(lembretes: Lembrete[], agora: Date): LembreteDaPausa[] {
    const recorrentes = lembretes.filter((l): l is Recorrente => l.tipo === 'recorrente')
    const titulos = new Set(recorrentes.map((l) => l.titulo.toLowerCase()))
    for (const chave of [...this.ultimaVez.keys()]) {
      if (!titulos.has(chave)) this.ultimaVez.delete(chave)
    }

    // Um lembrete que já estava no arquivo quando o Orbi abriu conta desde a abertura; um que
    // você acrescentou (ou tirou e pôs de volta) depois conta desde que o Orbi o viu pela primeira vez.
    for (const lembrete of recorrentes) {
      const chave = lembrete.titulo.toLowerCase()
      if (!this.ultimaVez.has(chave)) {
        this.ultimaVez.set(chave, this.primeiraColeta ? this.inicio : agora.getTime())
      }
    }
    this.primeiraColeta = false

    const vencidos: LembreteDaPausa[] = []
    for (const lembrete of recorrentes) {
      const chave = lembrete.titulo.toLowerCase()
      const desde = this.ultimaVez.get(chave) ?? this.inicio
      const venceu = agora.getTime() - desde >= lembrete.cadaMin * 60_000
      if (venceu && dentroDaJanela(lembrete, agora)) {
        this.ultimaVez.set(chave, agora.getTime())
        vencidos.push({ titulo: lembrete.titulo, categoria: categoriaDoTitulo(lembrete.titulo) })
      }
    }
    return vencidos
  }
}
