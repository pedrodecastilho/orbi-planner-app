// Os tempos de pausa, lanche e almoço: cada trecho em que o relógio contou uma dessas fases.
// Como o rastreador de sessões de foco, não conhece o Electron nem o disco: recebe o estado de
// antes, o de depois e o instante, e devolve o trecho que acabou (ou null).
//
// Conta enquanto a pausa (curta ou longa) está correndo ou o lanche/almoço foi iniciado. A rotina da
// manhã fica de fora. O trecho acaba quando o relógio sai da fase: no fim natural, no instante em que
// ela acabava; se você voltou antes, agora (um lanche finalizado antes conta o que durou).

import type { EstadoDoRelogio } from '../../shared/relogio'

export type TipoDeTempo = 'pausa' | 'lanche' | 'almoco'

export interface TrechoDeTempo {
  tipo: TipoDeTempo
  /** Instantes em ms desde 1970. */
  inicioMs: number
  fimMs: number
}

/** Qual tempo o relógio está contando agora (null se nenhum dos três). */
export function tipoDeTempo(e: EstadoDoRelogio | null): TipoDeTempo | null {
  if (e === null || !e.correndo) return null
  if (e.fase === 'pausa' || e.fase === 'pausa-longa') return 'pausa'
  if (e.fase === 'bloco' && e.bloco === 'lanche') return 'lanche'
  if (e.fase === 'bloco' && e.bloco === 'almoco') return 'almoco'
  return null
}

export class RastreadorDeTempos {
  private aberto: { tipo: TipoDeTempo; inicioMs: number } | null = null

  /** O Orbi abriu com o relógio já numa dessas fases: o trecho conta a partir de agora. */
  comecarEm(estado: EstadoDoRelogio | null, agora: number): void {
    const tipo = tipoDeTempo(estado)
    this.aberto = tipo ? { tipo, inicioMs: agora } : null
  }

  /** Chamado a cada mudança do relógio. Devolve o trecho que acabou agora, se houve. */
  observar(
    anterior: EstadoDoRelogio | null,
    novo: EstadoDoRelogio,
    agora: number
  ): TrechoDeTempo | null {
    const antes = tipoDeTempo(anterior)
    const depois = tipoDeTempo(novo)
    if (antes === depois) return null
    let fechado: TrechoDeTempo | null = null
    if (antes !== null) {
      const fim = Math.min(agora, anterior?.fimEm ?? agora)
      fechado = this.fechar(fim)
    }
    if (depois !== null) this.aberto = { tipo: depois, inicioMs: agora }
    return fechado
  }

  /** O Orbi vai fechar: o trecho em andamento acaba agora. */
  encerrar(agora: number): TrechoDeTempo | null {
    return this.fechar(agora)
  }

  private fechar(fimMs: number): TrechoDeTempo | null {
    const aberto = this.aberto
    this.aberto = null
    if (!aberto || fimMs <= aberto.inicioMs) return null
    return { tipo: aberto.tipo, inicioMs: aberto.inicioMs, fimMs }
  }
}
