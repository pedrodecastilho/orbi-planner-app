// Desenha o selo (bolinha colorida) que fica no canto do ícone na barra de tarefas.
// Devolve pixels BGRA, que é o formato de `nativeImage.createFromBitmap`. Sem Electron, para testar.

/** As cores do tema A (claro): âmbar do foco, verde da pausa, violeta da rotina e rosa das refeições. */
export const CORES_DO_SELO = {
  foco: [0xc8, 0x74, 0x1f],
  pausa: [0x45, 0x7a, 0x53],
  rotina: [0x6b, 0x5b, 0xb0],
  refeicao: [0xb0, 0x48, 0x6e]
} as const

export const TAMANHO_DO_SELO = 16

/**
 * Um círculo de contorno branco (para aparecer sobre qualquer cor de barra) com o miolo na cor do
 * estado. `vazado`: só o anel colorido, o miolo fica branco (relógio parado ou pausado).
 */
export function desenharSelo(cor: keyof typeof CORES_DO_SELO, vazado: boolean): Buffer {
  const n = TAMANHO_DO_SELO
  const centro = (n - 1) / 2
  const raioDeFora = n / 2 - 0.5
  const raioDoMiolo = raioDeFora - 2
  const raioDoVazio = raioDoMiolo - 2.2
  const [r, g, b] = CORES_DO_SELO[cor]
  const pixels = Buffer.alloc(n * n * 4)

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - centro, y - centro)
      // A borda suave: 1 dentro do raio, caindo a 0 em 1 pixel.
      const cobertura = Math.min(1, Math.max(0, raioDeFora + 0.5 - d))
      let pr = 255
      let pg = 255
      let pb = 255
      if (d <= raioDoMiolo + 0.5) {
        const dentroDoVazio = vazado && d <= raioDoVazio
        if (!dentroDoVazio) {
          const mistura = Math.min(1, Math.max(0, raioDoMiolo + 0.5 - d))
          pr = Math.round(255 + (r - 255) * mistura)
          pg = Math.round(255 + (g - 255) * mistura)
          pb = Math.round(255 + (b - 255) * mistura)
        }
      }
      const i = (y * n + x) * 4
      pixels[i] = pb
      pixels[i + 1] = pg
      pixels[i + 2] = pr
      pixels[i + 3] = Math.round(cobertura * 255)
    }
  }
  return pixels
}
