// Tocar os sons do Orbi (família Feltro). Quem pede é o processo principal, que também decide
// quando NÃO tocar (Não perturbe ligado, silêncio de 1 hora) e informa o volume das Configurações.

import fimDoFoco from './assets/sons/orbi-fim-do-foco.wav?url'
import fimDaPausa from './assets/sons/orbi-fim-da-pausa.wav?url'
import lembrete from './assets/sons/orbi-lembrete.wav?url'
import concluirTarefa from './assets/sons/orbi-concluir-tarefa.wav?url'
import encerrarODia from './assets/sons/orbi-encerrar-o-dia.wav?url'

const SONS: Record<string, string> = {
  'fim-do-foco': fimDoFoco,
  'fim-da-pausa': fimDaPausa,
  lembrete,
  'concluir-tarefa': concluirTarefa,
  'encerrar-o-dia': encerrarODia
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
