// A atualização automática do Orbi, igual nos dois lados: o processo principal consulta o GitHub e
// baixa; a tela só mostra o aviso e pede para instalar.

import type { EstadoDoRelogio } from './relogio'

/** Em que pé está a atualização. */
export type EstadoDaAtualizacao =
  /** Nada a fazer: ainda não checou, está na versão mais nova ou a checagem falhou. */
  | { tipo: 'nada' }
  /** Achou uma versão mais nova e está baixando em segundo plano. */
  | { tipo: 'baixando'; versao: string }
  /** Baixou: instala ao reiniciar o Orbi (ou ao fechá-lo). */
  | { tipo: 'pronta'; versao: string }

export interface SituacaoDaAtualizacao {
  /** A versão que está rodando agora. */
  versaoAtual: string
  estado: EstadoDaAtualizacao
}

/**
 * Pode reiniciar o Orbi para atualizar agora? Só com o relógio parado: reiniciar no meio de um foco,
 * de uma pausa ou de um bloco (rotina, lanche, almoço) cortaria a contagem.
 */
export function podeInstalarAgora(relogio: EstadoDoRelogio | null): boolean {
  return relogio === null || relogio.fase === 'parado'
}

/** O texto curto do aviso, ou null quando não há nada a dizer. */
export function descreverAtualizacao(estado: EstadoDaAtualizacao): string | null {
  if (estado.tipo === 'baixando') return `Baixando a versão ${estado.versao}…`
  if (estado.tipo === 'pronta') return `Versão ${estado.versao} pronta.`
  return null
}

/** Lê a versão do que o atualizador mandou (aceita só um texto simples de versão, como "1.3.1"). */
export function versaoValida(valor: unknown): string | null {
  return typeof valor === 'string' && /^\d+\.\d+\.\d+([-+][0-9A-Za-z.-]+)?$/.test(valor)
    ? valor
    : null
}
