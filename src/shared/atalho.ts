// O atalho global de captura (funciona com o Orbi em segundo plano). É um "acelerador" do Electron:
// modificadores e uma tecla, como "Ctrl+Alt+O". Texto vazio = atalho desligado. Iguais nos dois lados.

export const ATALHO_PADRAO = 'Ctrl+Alt+O'

const MODIFICADORES = ['Ctrl', 'Alt', 'Shift'] as const

/** Uma tecla que o atalho aceita: letra, número ou F1 a F12. */
function teclaValida(tecla: string): boolean {
  return /^[A-Z0-9]$/.test(tecla) || /^F([1-9]|1[0-2])$/.test(tecla)
}

/**
 * Confere e arruma um atalho ("alt+ctrl+o" vira "Ctrl+Alt+O"). Devolve null se não vale. Precisa de
 * Ctrl ou Alt (só Shift atrapalharia a digitação) e de uma tecla.
 */
export function normalizarAtalho(texto: unknown): string | null {
  if (typeof texto !== 'string') return null
  const partes = texto.split('+').map((p) => p.trim())
  const tecla = (partes.pop() ?? '').toUpperCase()
  if (!teclaValida(tecla)) return null
  const usados = new Set<string>()
  for (const p of partes) {
    const m = MODIFICADORES.find((x) => x.toLowerCase() === p.toLowerCase())
    if (!m || usados.has(m)) return null
    usados.add(m)
  }
  if (!usados.has('Ctrl') && !usados.has('Alt')) return null
  return [...MODIFICADORES.filter((m) => usados.has(m)), tecla].join('+')
}

/** O que a pessoa apertou, no formato de um evento de teclado da tela. */
export interface TeclaApertada {
  code: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
}

/** O atalho que a combinação apertada forma, ou null se ainda não forma um (só um modificador, etc.). */
export function atalhoDaTecla(t: TeclaApertada): string | null {
  const tecla =
    /^Key([A-Z])$/.exec(t.code)?.[1] ??
    /^Digit([0-9])$/.exec(t.code)?.[1] ??
    /^(F\d{1,2})$/.exec(t.code)?.[1]
  if (!tecla) return null
  const partes = [t.ctrlKey ? 'Ctrl' : '', t.altKey ? 'Alt' : '', t.shiftKey ? 'Shift' : '', tecla]
  return normalizarAtalho(partes.filter(Boolean).join('+'))
}
