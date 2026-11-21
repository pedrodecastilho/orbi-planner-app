// O lembrete do fim do dia ("Quer encerrar o dia?"): avisa uma vez por dia na hora marcada.
//
//  - "Mais tarde" volta em 30 minutos, UMA vez; na volta só dá para encerrar.
//  - Ignorar não cobra: o aviso some sozinho e não volta.
//  - Quem decide se vale avisar é quem chama (`podeAvisar`): por exemplo, sem tarefa concluída hoje
//    ou com o dia já encerrado, não avisa.
//  - Se o Orbi abre muito depois da hora (mais de 15 minutos), o lembrete daquele dia já passou.

import type { AvisoDoFimDoDia } from '../../shared/resumo'
import { dataComTracos } from '../cofre/datas'
import { TEMPO_NA_TELA_MS, TOLERANCIA_DE_ATRASO_MS } from './fixos'

export const HORA_DO_FIM_DO_DIA = 18 * 60 // 18:00, até existir a tela de Configurações
export const MAIS_TARDE_MS = 30 * 60_000

type Fase = 'disparado' | 'adiado' | 'encerrado' | 'ignorado' | 'perdido'

export type { AvisoDoFimDoDia }

export class ControleDoFimDoDia {
  private dia: string | null = null
  private fase: Fase | null = null
  private disparadoEm = 0
  private proximoEm = 0
  private adiamentos = 0

  /** O aviso que está na tela agora (null se não há). */
  ativo(): AvisoDoFimDoDia | null {
    return this.fase === 'disparado' ? { podeAdiar: this.adiamentos < 1 } : null
  }

  /** Olha o relógio. Devolve o aviso se ele deve aparecer AGORA. */
  verificar(agora: Date, horaMin: number, podeAvisar: () => boolean): AvisoDoFimDoDia | null {
    const hoje = dataComTracos(agora)
    if (this.dia !== hoje) {
      this.dia = hoje
      this.fase = null
      this.adiamentos = 0
    }
    const meiaNoite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime()
    const alvo = meiaNoite + horaMin * 60_000
    const t = agora.getTime()

    if (this.fase === null) {
      if (t < alvo) return null
      if (t - alvo <= TOLERANCIA_DE_ATRASO_MS && podeAvisar()) {
        this.fase = 'disparado'
        this.disparadoEm = t
        return this.ativo()
      }
      this.fase = 'perdido'
    } else if (this.fase === 'adiado' && t >= this.proximoEm) {
      if (podeAvisar()) {
        this.fase = 'disparado'
        this.disparadoEm = t
        return this.ativo()
      }
      this.fase = 'perdido'
    }
    return null
  }

  /** O aviso some sozinho depois de um tempo. Devolve se algo mudou. */
  expirar(agora: Date): boolean {
    if (this.fase === 'disparado' && agora.getTime() - this.disparadoEm >= TEMPO_NA_TELA_MS) {
      this.fase = 'ignorado'
      return true
    }
    return false
  }

  /** A resposta da pessoa. Devolve se valeu. */
  responder(resposta: 'encerrar' | 'depois', agora: Date): boolean {
    if (this.fase !== 'disparado') return false
    if (resposta === 'encerrar') {
      this.fase = 'encerrado'
      return true
    }
    if (this.adiamentos >= 1) return false
    this.adiamentos += 1
    this.fase = 'adiado'
    this.proximoEm = agora.getTime() + MAIS_TARDE_MS
    return true
  }
}
