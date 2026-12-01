// O estado do modo reunião: até que horas vale (ou nenhum). Só na memória: ao fechar o Orbi, acaba.

import { duracaoDaReuniaoValida } from '../../shared/reuniao'

export class ModoReuniao {
  private fim: number | null = null

  /** Até quando vale (ms desde 1970), ou null se não está ligado ou já acabou. */
  ate(agora: number): number | null {
    if (this.fim !== null && agora >= this.fim) this.fim = null
    return this.fim
  }

  /** Liga por `minutos` (30, 60 ou 120). Um valor fora da lista não muda nada. */
  ligar(minutos: unknown, agora: number): number | null {
    if (duracaoDaReuniaoValida(minutos)) this.fim = agora + minutos * 60_000
    return this.ate(agora)
  }

  desligar(): void {
    this.fim = null
  }
}
