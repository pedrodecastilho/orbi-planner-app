// As sessões de foco: cada trecho de tempo em que o relógio contou foco para uma tarefa.
// Quem observa o relógio é este rastreador, que não conhece o Electron nem o disco: recebe o estado
// de antes, o de depois e o instante, e devolve a sessão que acabou (ou null).
//
// Uma sessão acaba quando o foco deixa de contar: Pausar, o computador dormir, o fim do ciclo
// (começa a pausa), concluir ou pular (o relógio zera) ou começar um bloco do dia. Trechos com menos
// de 1 minuto não contam (um toque sem querer em Iniciar).

import type { EstadoDoRelogio } from '../../shared/relogio'

export const MINIMO_DA_SESSAO_MS = 60_000

export interface SessaoDeFoco {
  /** Instantes em ms desde 1970. */
  inicioMs: number
  fimMs: number
  /** O título da tarefa que estava em foco quando a sessão começou (null se não havia). */
  tarefa: string | null
}

function focoContando(e: EstadoDoRelogio | null): boolean {
  return e !== null && e.fase === 'foco' && e.correndo
}

export class RastreadorDeSessoes {
  private aberta: { inicioMs: number; tarefa: string | null } | null = null

  /** Chamado a cada mudança do relógio. Devolve a sessão que acabou agora, se houve. */
  observar(
    anterior: EstadoDoRelogio | null,
    novo: EstadoDoRelogio,
    agora: number,
    tarefaEmFoco: string | null
  ): SessaoDeFoco | null {
    const contava = focoContando(anterior)
    const conta = focoContando(novo)
    if (!contava && conta) {
      this.aberta = { inicioMs: agora, tarefa: tarefaEmFoco }
      return null
    }
    if (contava && !conta)
      return this.fechar(this.fimDaSessao(anterior as EstadoDoRelogio, novo, agora))
    return null
  }

  /** O Orbi vai fechar: se havia foco contando, a sessão acaba agora. */
  encerrar(agora: number): SessaoDeFoco | null {
    return this.fechar(agora)
  }

  // Onde o foco parou de verdade: se o relógio pausou (por você ou pelo sono), no ponto em que
  // parou; se o ciclo acabou, no instante em que acabava; senão, agora.
  private fimDaSessao(anterior: EstadoDoRelogio, novo: EstadoDoRelogio, agora: number): number {
    if (anterior.fimEm === null) return agora
    if (novo.fase === 'foco') return anterior.fimEm - novo.restanteMs
    if (novo.fase === 'pausa' || novo.fase === 'pausa-longa') return anterior.fimEm
    return agora
  }

  private fechar(fimMs: number): SessaoDeFoco | null {
    const aberta = this.aberta
    this.aberta = null
    if (!aberta || fimMs - aberta.inicioMs < MINIMO_DA_SESSAO_MS) return null
    return { inicioMs: aberta.inicioMs, fimMs, tarefa: aberta.tarefa }
  }
}
