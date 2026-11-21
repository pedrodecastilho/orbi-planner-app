// Lembretes de horário fixo (almoço, lanche): avisam NA HORA, sem esperar a pausa do Pomodoro.
//
// Regras do desenho:
//  - Cada um dispara uma vez por dia, no horário marcado.
//  - Feito registra no dia (ver cofre/diario.ts). Adiar volta em 10 minutos, UMA vez: depois disso só Feito.
//  - Ignorar não cobra nada: o aviso some sozinho depois de um tempo e não reaparece.
//  - O relógio do Pomodoro pausado não segura estes avisos (eles não dependem dele).
// Se o Orbi abre muito depois da hora (mais de 15 minutos), o lembrete daquele dia já passou: não
// avisa um almoço às 14h.

import type { LembreteAtivo, RespostaAoLembrete } from '../../shared/lembretes'
import { categoriaDoTitulo } from '../../shared/lembretes'
import { dataComTracos } from '../cofre/datas'
import type { Lembrete } from './formato'

export const ADIAMENTO_MS = 10 * 60_000
export const TOLERANCIA_DE_ATRASO_MS = 15 * 60_000
export const TEMPO_NA_TELA_MS = 60_000

type FaseDoRegistro = 'disparado' | 'adiado' | 'feito' | 'ignorado' | 'perdido'

interface Registro {
  titulo: string
  horaMin: number
  fase: FaseDoRegistro
  disparadoEm: number | null
  proximoEm: number | null
  adiamentos: number
}

function textoDaHora(minutos: number): string {
  const hh = String(Math.floor(minutos / 60)).padStart(2, '0')
  const mm = String(minutos % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

export class ControleDeFixos {
  private readonly registros = new Map<string, Registro>()

  private paraAtivo(id: string, r: Registro): LembreteAtivo {
    return {
      id,
      titulo: r.titulo,
      categoria: categoriaDoTitulo(r.titulo),
      hora: textoDaHora(r.horaMin),
      podeAdiar: r.adiamentos < 1
    }
  }

  /** Os avisos que estão na tela agora. */
  ativos(): LembreteAtivo[] {
    return [...this.registros.entries()]
      .filter(([, r]) => r.fase === 'disparado')
      .map(([id, r]) => this.paraAtivo(id, r))
  }

  /** Olha o relógio: devolve os lembretes que devem avisar AGORA (os que acabaram de disparar). */
  verificar(lembretes: Lembrete[], agora: Date): LembreteAtivo[] {
    const dia = dataComTracos(agora)
    for (const id of [...this.registros.keys()]) {
      if (!id.startsWith(`${dia}|`)) this.registros.delete(id) // ocorrências de dias anteriores
    }

    const novos: LembreteAtivo[] = []
    const meiaNoite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime()

    for (const lembrete of lembretes) {
      if (lembrete.tipo !== 'fixo') continue
      const id = `${dia}|${lembrete.titulo.toLowerCase()}`
      const alvo = meiaNoite + lembrete.horaMin * 60_000
      const registro = this.registros.get(id)

      if (!registro) {
        if (agora.getTime() < alvo) continue
        const novo: Registro = {
          titulo: lembrete.titulo,
          horaMin: lembrete.horaMin,
          fase: 'perdido',
          disparadoEm: null,
          proximoEm: null,
          adiamentos: 0
        }
        if (agora.getTime() - alvo <= TOLERANCIA_DE_ATRASO_MS) {
          novo.fase = 'disparado'
          novo.disparadoEm = agora.getTime()
          novos.push(this.paraAtivo(id, novo))
        }
        this.registros.set(id, novo)
      } else if (
        registro.fase === 'adiado' &&
        registro.proximoEm !== null &&
        agora.getTime() >= registro.proximoEm
      ) {
        registro.fase = 'disparado'
        registro.disparadoEm = agora.getTime()
        registro.proximoEm = null
        novos.push(this.paraAtivo(id, registro))
      }
    }
    return novos
  }

  /** Quem não respondeu some da tela depois de um tempo, sem cobrança. Devolve se algo mudou. */
  expirar(agora: Date): boolean {
    let mudou = false
    for (const r of this.registros.values()) {
      if (
        r.fase === 'disparado' &&
        r.disparadoEm !== null &&
        agora.getTime() - r.disparadoEm >= TEMPO_NA_TELA_MS
      ) {
        r.fase = 'ignorado'
        mudou = true
      }
    }
    return mudou
  }

  /** A resposta da pessoa. Devolve o que aconteceu, ou null se o pedido não vale (já respondido, etc.). */
  responder(
    id: string,
    resposta: RespostaAoLembrete,
    agora: Date
  ): { resultado: RespostaAoLembrete; titulo: string } | null {
    const r = this.registros.get(id)
    if (!r || r.fase !== 'disparado') return null
    if (resposta === 'feito') {
      r.fase = 'feito'
      return { resultado: 'feito', titulo: r.titulo }
    }
    if (r.adiamentos >= 1) return null
    r.fase = 'adiado'
    r.adiamentos += 1
    r.proximoEm = agora.getTime() + ADIAMENTO_MS
    return { resultado: 'adiar', titulo: r.titulo }
  }
}
