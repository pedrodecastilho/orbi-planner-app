// O resumo do dia: o que a tela mostra no "Encerrar o dia" e o que vai para o Diário.

export interface TarefaConcluida {
  titulo: string
  /** Nome do arquivo da nota (com `.md`, e `Rotinas/` se for da rotina). */
  arquivo: string
  /** HH:MM em que foi concluída; vazio se foi concluída fora do Orbi (no Obsidian). */
  hora: string
}

/** O foco de uma tarefa no dia, somando as sessões (vem do Diário). */
export interface TempoPorTarefa {
  titulo: string
  minutos: number
  sessoes: number
}

/** O foco de um projeto no dia (as sessões das tarefas dele). `projeto` é null para o que não tem projeto. */
export interface TempoPorProjeto {
  projeto: string | null
  minutos: number
  sessoes: number
}

export interface ResumoDoDia {
  /** AAAA-MM-DD */
  dia: string
  concluidas: TarefaConcluida[]
  /** Tarefas deixadas para depois que ainda estão fora da fila. */
  adiadas: number
  pomodoros: number
  focoMinutos: number
  /** Tempo de pausa, lanche e almoço do dia (o que o relógio contou de verdade; a rotina fica de fora). */
  pausaMinutos: number
  lancheMinutos: number
  almocoMinutos: number
  /** O foco por tarefa, da que levou mais tempo para a que levou menos (vazio se não há sessões). */
  tempoPorTarefa: TempoPorTarefa[]
  /** O foco por projeto, do que levou mais tempo ao que levou menos, "sem projeto" por último. Vazio se nenhuma sessão do dia é de um projeto. */
  tempoPorProjeto: TempoPorProjeto[]
  /** Quantas vezes cada lembrete foi marcado como Feito no dia. */
  lembretes: Record<string, number>
  /** O backup de hoje falhou (e ainda não deu certo). Entra no resumo como fato. */
  backupFalhou?: boolean
}

export type ResultadoDoResumo = { ok: true; resumo: ResumoDoDia } | { ok: false; erro: string }

export type ResultadoDoEncerramento =
  { ok: true; resumo: ResumoDoDia; arquivo: string } | { ok: false; erro: string }

/** 175 -> "2 h 55 min"; 25 -> "25 min"; 120 -> "2 h". */
export function descreverFoco(minutos: number): string {
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

function plural(n: number, um: string, varios: string): string {
  return n === 1 ? `${n} ${um}` : `${n} ${varios}`
}

/** "5 voltas fechadas, 1 adiada, 7 pomodoros (2 h 55 min de foco)." */
export function frasesDoResumo(r: ResumoDoDia): string {
  const partes = [
    plural(r.concluidas.length, 'volta fechada', 'voltas fechadas'),
    plural(r.adiadas, 'adiada', 'adiadas'),
    r.pomodoros > 0
      ? `${plural(r.pomodoros, 'pomodoro', 'pomodoros')} (${descreverFoco(r.focoMinutos)} de foco)`
      : '0 pomodoros'
  ]
  return `${partes.join(', ')}.`
}

/** "Foco 2 h 55 min · Pausa 35 min · Lanche 15 min · Almoço 1 h". */
export function frasesDosTempos(r: ResumoDoDia): string {
  return [
    `Foco ${descreverFoco(r.focoMinutos)}`,
    `Pausa ${descreverFoco(r.pausaMinutos)}`,
    `Lanche ${descreverFoco(r.lancheMinutos)}`,
    `Almoço ${descreverFoco(r.almocoMinutos)}`
  ].join(' · ')
}

/** "Água: 5, Almoço: 1" (vazio se não houve lembretes feitos). */
export function frasesDosLembretes(lembretes: Record<string, number>): string {
  return Object.entries(lembretes)
    .map(([titulo, vezes]) => `${titulo}: ${vezes}`)
    .join(', ')
}

/** O lembrete "Quer encerrar o dia?" que está na tela esperando resposta. */
export interface AvisoDoFimDoDia {
  /** Pode escolher "Mais tarde"? (Só uma vez.) */
  podeAdiar: boolean
}
