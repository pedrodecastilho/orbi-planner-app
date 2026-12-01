// Tema por atributo `data-theme` no documento: paleta (a, d, e) + modo (claro ou escuro).
// No modo automático, o claro/escuro segue o Windows e muda sozinho quando o Windows muda.
import type { ModoDoTema, Paleta } from '../../shared/configuracoes'

const escuroDoWindows = window.matchMedia('(prefers-color-scheme: dark)')
let paletaAtual: Paleta = 'a'
let modoAtual: ModoDoTema = 'automatico'

function aplicar(): void {
  const escuro = modoAtual === 'automatico' ? escuroDoWindows.matches : modoAtual === 'escuro'
  document.documentElement.dataset.theme = `${paletaAtual}-${escuro ? 'dark' : 'light'}`
}

export function aplicarTema(paleta: Paleta, modo: ModoDoTema): void {
  paletaAtual = paleta
  modoAtual = modo
  aplicar()
}

/** Liga o tema: começa no padrão e acompanha o Windows quando o modo é automático. */
export function iniciarTema(): void {
  aplicar()
  escuroDoWindows.addEventListener('change', aplicar)
  void window.api.lerConfiguracoes().then((c) => aplicarTema(c.paleta, c.modoDoTema))
}
