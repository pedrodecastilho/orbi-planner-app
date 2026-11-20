// Contar pomodoros: no fim de cada ciclo de foco, soma 1 no campo `pomodoros` da tarefa em foco.
// Mexe só nessa linha do frontmatter (ver campos.ts); o resto da nota fica como está.

import { definirCamposNoTexto } from './campos'
import { atualizarNota, type ResultadoDaNota } from './status'

/** Soma 1 ao campo `pomodoros` da nota. Devolve o novo total. Campo ausente ou estranho conta como 0. */
export function somarPomodoro(
  pastaDoCofre: string,
  arquivo: string,
  agora = new Date()
): ResultadoDaNota<number> {
  return atualizarNota(
    pastaDoCofre,
    arquivo,
    (original, id) => {
      const antes = definirCamposNoTexto(original, [['pomodoros', '0']]).anteriores['pomodoros']
      const lido = Number(antes)
      const total = (Number.isInteger(lido) && lido > 0 ? lido : 0) + 1
      return {
        texto: definirCamposNoTexto(original, [['pomodoros', String(total)]], id).texto,
        valor: total
      }
    },
    agora
  )
}
