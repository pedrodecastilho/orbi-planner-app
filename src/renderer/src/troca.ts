// Tempos da troca de tarefa ao concluir ou pular, em milissegundos.
// Seguem o design system: o anel fecha em 400, a tarefa sai em 200 e a próxima entra em 300 (0,9 s).

export interface TemposDaTroca {
  /** O anel fecha (só ao concluir). */
  anel: number
  /** A tarefa sai. */
  saida: number
  /** A próxima tarefa entra. */
  entrada: number
}

export const TEMPOS_DA_TROCA: TemposDaTroca = { anel: 400, saida: 200, entrada: 300 }

/** Com "reduzir animações" do Windows: nada se desloca, o anel não anima e tudo vira opacidade de 100 ms. */
export const TEMPOS_REDUZIDOS: TemposDaTroca = { anel: 0, saida: 100, entrada: 100 }

export function temposDaTroca(reduzirAnimacoes: boolean): TemposDaTroca {
  return reduzirAnimacoes ? TEMPOS_REDUZIDOS : TEMPOS_DA_TROCA
}

/** As fases da troca, em ordem: o anel fecha, a tarefa sai, a próxima entra. */
export type FaseDaTroca = 'repouso' | 'fechando' | 'saindo' | 'entrando'

/**
 * As tarefas puladas depois de apertar "voltar" (seta para a esquerda). `ordem` é a fila de agora
 * (as puladas já estão no fim). Se há tarefas puladas, a última delas volta à sua posição normal
 * e passa a ser a de agora. Se nenhuma foi pulada, as outras vão para o fim e a última da fila
 * passa para a frente (a fila é circular).
 */
export function puladasAoVoltar(ordem: string[], puladas: string[]): string[] {
  const ativas = puladas.filter((arquivo) => ordem.includes(arquivo))
  return ativas.length > 0 ? ativas.slice(0, -1) : ordem.slice(0, -1)
}
