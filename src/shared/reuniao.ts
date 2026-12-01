// O modo reunião: por um tempo escolhido, o Orbi fica sem sons e sem avisos do Windows. O relógio
// continua e os avisos dentro da janela continuam aparecendo. Iguais nos dois lados.

/** Quanto tempo o modo reunião pode durar, em minutos. */
export const DURACOES_DA_REUNIAO = [30, 60, 120] as const

export type DuracaoDaReuniao = (typeof DURACOES_DA_REUNIAO)[number]

export function duracaoDaReuniaoValida(minutos: unknown): minutos is DuracaoDaReuniao {
  return DURACOES_DA_REUNIAO.some((d) => d === minutos)
}

export function rotuloDaDuracao(minutos: DuracaoDaReuniao): string {
  return minutos === 30 ? '30 minutos' : minutos === 60 ? '1 hora' : '2 horas'
}

/** A hora do fim, "15:30", no relógio de quem olha. */
export function horaDoFim(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
