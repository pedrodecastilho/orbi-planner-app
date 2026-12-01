// Tocar os sons do Orbi. Quem pede é o processo principal, que também decide quando NÃO tocar
// (Não perturbe ligado, silêncio de 1 hora) e informa o volume e a família das Configurações.
// Cada família é uma pasta em assets/sons/ com os mesmos 5 arquivos: trocar de família é trocar de pasta.

import { ehFamiliaDeSom, type FamiliaDeSom } from '../../shared/configuracoes'

const ARQUIVOS = import.meta.glob('./assets/sons/*/*.wav', {
  eager: true,
  query: '?url',
  import: 'default'
}) as Record<string, string>

// Nome do pedido (do processo principal) -> nome do arquivo.
const NOMES_DOS_ARQUIVOS: Record<string, string> = {
  'fim-do-foco': 'orbi-fim-do-foco',
  'fim-da-pausa': 'orbi-fim-da-pausa',
  lembrete: 'orbi-lembrete',
  'concluir-tarefa': 'orbi-concluir-tarefa',
  'encerrar-o-dia': 'orbi-encerrar-o-dia'
}

export const VOLUME_PADRAO = 0.6
export const FAMILIA_PADRAO: FamiliaDeSom = 'feltro'

/**
 * Toca o som pelo nome, na família pedida (uma família desconhecida toca o Feltro). Nome desconhecido
 * ou falha ao tocar não fazem nada (o som é só um reforço).
 */
export function tocarSom(
  nome: string,
  volume: number = VOLUME_PADRAO,
  familia: string = FAMILIA_PADRAO
): void {
  const arquivo = NOMES_DOS_ARQUIVOS[nome]
  if (!arquivo) return
  const pasta = ehFamiliaDeSom(familia) ? familia : FAMILIA_PADRAO
  const caminho = ARQUIVOS[`./assets/sons/${pasta}/${arquivo}.wav`]
  if (!caminho) return
  const audio = new Audio(caminho)
  audio.volume = Math.min(1, Math.max(0, volume))
  void audio.play().catch(() => undefined)
}
