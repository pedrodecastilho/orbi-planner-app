// Tema por atributo `data-theme` no documento. Por enquanto só existe o tema A (Papel e âmbar),
// em claro e escuro, seguindo o modo do Windows.

export function seguirTemaDoWindows(): void {
  const escuro = window.matchMedia('(prefers-color-scheme: dark)')
  const aplicar = (): void => {
    document.documentElement.dataset.theme = escuro.matches ? 'a-dark' : 'a-light'
  }
  aplicar()
  escuro.addEventListener('change', aplicar)
}
