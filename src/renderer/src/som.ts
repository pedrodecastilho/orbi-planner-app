// Tocar os sons do Orbi (família Madeira). Quem pede é o processo principal, que também decide
// quando NÃO tocar (Não perturbe ligado). O volume virá das Configurações (fatia 7); por ora, 60%.

import fimDoFoco from './assets/sons/orbi-fim-do-foco.wav?url'
import fimDaPausa from './assets/sons/orbi-fim-da-pausa.wav?url'
import lembrete from './assets/sons/orbi-lembrete.wav?url'

const SONS: Record<string, string> = {
  'fim-do-foco': fimDoFoco,
  'fim-da-pausa': fimDaPausa,
  lembrete
}

export const VOLUME_PADRAO = 0.6

/** Toca o som pelo nome. Nome desconhecido ou falha ao tocar não fazem nada (o som é só um reforço). */
export function tocarSom(nome: string, volume: number = VOLUME_PADRAO): void {
  const arquivo = SONS[nome]
  if (!arquivo) return
  const audio = new Audio(arquivo)
  audio.volume = Math.min(1, Math.max(0, volume))
  void audio.play().catch(() => undefined)
}
