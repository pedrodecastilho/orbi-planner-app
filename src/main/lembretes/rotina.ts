// Aviso dos itens da rotina que têm hora ("Ler e-mails às 9:00"): avisa NA HORA, uma vez por dia.
//
// Regras:
//  - Só avisa se o item de hoje ainda não foi feito (pendente ou fazendo).
//  - Não interrompe o pomodoro nem troca a tarefa: é só a notificação e o som padrão dos lembretes.
//  - Se o Orbi abre muito depois da hora (mais de 15 minutos), o aviso daquele dia já passou.

import type { Tarefa } from '../../shared/tipos'
import { minutosDaHora } from '../../shared/configuracoes'
import { dataComTracos } from '../cofre/datas'
import { TOLERANCIA_DE_ATRASO_MS } from './fixos'

export interface ItemComHora {
  titulo: string
  /** Minutos desde a meia-noite. */
  horaMin: number
}

export interface AvisoDaRotina {
  titulo: string
  /** "09:00" */
  hora: string
}

/** Os itens de rotina de hoje que têm hora e ainda não foram feitos. */
export function itensComHoraPendentes(tarefas: Tarefa[], hoje: string): ItemComHora[] {
  const itens: ItemComHora[] = []
  for (const t of tarefas) {
    if (!t.rotina || t.rotina.data !== hoje) continue
    if (t.status !== 'pendente' && t.status !== 'fazendo') continue
    const horaMin = minutosDaHora(t.rotina.hora)
    if (horaMin !== null) itens.push({ titulo: t.rotina.item, horaMin })
  }
  return itens
}

export class ControleDosAvisosDaRotina {
  private readonly registros = new Set<string>()

  /** Olha o relógio: devolve os itens que devem avisar AGORA. Cada item avisa uma vez por dia. */
  verificar(itens: ItemComHora[], agora: Date): AvisoDaRotina[] {
    const dia = dataComTracos(agora)
    for (const id of [...this.registros]) {
      if (!id.startsWith(`${dia}|`)) this.registros.delete(id) // ocorrências de dias anteriores
    }
    const meiaNoite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime()
    const novos: AvisoDaRotina[] = []
    for (const item of itens) {
      const id = `${dia}|${item.titulo.toLowerCase()}`
      const alvo = meiaNoite + item.horaMin * 60_000
      if (this.registros.has(id) || agora.getTime() < alvo) continue
      this.registros.add(id)
      if (agora.getTime() - alvo > TOLERANCIA_DE_ATRASO_MS) continue // o aviso daquele dia já passou
      const hh = String(Math.floor(item.horaMin / 60)).padStart(2, '0')
      const mm = String(item.horaMin % 60).padStart(2, '0')
      novos.push({ titulo: item.titulo, hora: `${hh}:${mm}` })
    }
    return novos
  }
}
