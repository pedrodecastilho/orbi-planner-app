// O que o Orbi diz e toca quando uma fase do Pomodoro termina. Só texto e escolha do som:
// quem mostra a notificação e toca o som é o processo principal (ipc.ts).
// Tom do companheiro sereno: fato, depois ação; sem exclamação e sem cobrança.

import { fraseDaPausaComLembretes, type LembreteDaPausa } from '../../shared/lembretes'
import type { EventoDoRelogio } from './motor'

export type NomeDoSom =
  'fim-do-foco' | 'fim-da-pausa' | 'lembrete' | 'concluir-tarefa' | 'encerrar-o-dia'

export interface Aviso {
  titulo: string
  texto: string
  som: NomeDoSom
}

/**
 * @param minutosDaPausa  duração da pausa que começou (para o texto da pausa longa)
 * @param depois          título da tarefa que vem depois da pausa, se houver
 * @param lembretes       lembretes recorrentes que venceram e aparecem nesta pausa
 */
export function descreverAviso(
  evento: EventoDoRelogio,
  minutosDaPausa: number,
  depois: string | null,
  lembretes: LembreteDaPausa[] = []
): Aviso {
  if (evento.tipo === 'fim-do-bloco') {
    const nome = { rotina: 'Rotina', lanche: 'Lanche', almoco: 'Almoço' }[evento.bloco]
    return {
      titulo: `${nome} terminou`,
      texto: depois ? `Pronto para voltar? Depois: ${depois}.` : 'Pronto para voltar?',
      som: 'fim-da-pausa'
    }
  }
  if (evento.tipo === 'fim-do-ciclo') {
    return evento.pausaLonga
      ? {
          titulo: 'Pausa longa',
          texto: `Quatro ciclos concluídos. Descanse ${minutosDaPausa} minutos.`,
          som: 'fim-do-foco'
        }
      : {
          titulo: 'Fim do ciclo',
          texto: fraseDaPausaComLembretes(lembretes) || 'Hora de uma pausa.',
          som: 'fim-do-foco'
        }
  }
  return {
    titulo: 'Pausa terminou',
    texto: depois ? `Pronto para voltar? Depois: ${depois}.` : 'Pronto para voltar?',
    som: 'fim-da-pausa'
  }
}
