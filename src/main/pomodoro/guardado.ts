// O relógio sobrevive a fechar e abrir o Orbi (ou a reiniciar o computador). O estado fica num
// arquivo da pasta de dados do app (relogio.json), fora do cofre: não é conteúdo seu, é só o relógio.
//
// Regras ao abrir (`restaurar`):
//  - Outro dia: começa do zero (o ciclo do dia é do dia).
//  - Foco contando: o tempo em que o Orbi ficou fechado NÃO conta como foco. O relógio volta
//    pausado, com o que faltava na última vez que o Orbi foi visto.
//  - Foco pausado, parado, pausa e blocos do dia: voltam como estavam. Pausa e blocos medem tempo
//    de relógio de parede: se o fim já passou, o relógio percebe ao abrir e avisa.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { EstadoDoRelogio, Fase, FocoInterrompido } from '../../shared/relogio'
import { dataComTracos } from '../cofre/datas'

export interface RelogioGuardado {
  estado: EstadoDoRelogio
  /** Quando o Orbi gravou isto pela última vez (ms desde 1970). */
  vistoEm: number
  /** A tarefa que estava em foco nessa hora (para perguntar no dia seguinte se continua). */
  tarefa?: { arquivo: string; titulo: string } | null
}

const FASES: Fase[] = ['parado', 'foco', 'pausa', 'pausa-longa', 'espera-volta', 'bloco']
const BLOCOS = ['rotina', 'lanche', 'almoco']

function numero(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function lerInterrompido(v: unknown): FocoInterrompido | null {
  const f = v as Partial<FocoInterrompido> | null | undefined
  if (!f || !numero(f.ciclo) || !numero(f.restanteMs) || !numero(f.duracaoMs)) return null
  if (!numero(f.minutosDaFase)) return null
  return {
    ciclo: f.ciclo,
    restanteMs: f.restanteMs,
    duracaoMs: f.duracaoMs,
    minutosDaFase: f.minutosDaFase
  }
}

/** O estado lido do arquivo, ou null se está ausente ou estranho. */
export function lerRelogioGuardado(pastaDeDados: string): RelogioGuardado | null {
  const arquivo = join(pastaDeDados, 'relogio.json')
  if (!existsSync(arquivo)) return null
  try {
    const lido = JSON.parse(readFileSync(arquivo, 'utf8')) as {
      estado?: Partial<EstadoDoRelogio>
      vistoEm?: unknown
      tarefa?: { arquivo?: unknown; titulo?: unknown } | null
    } | null
    const e = lido?.estado
    if (!e || !numero(lido?.vistoEm)) return null
    const ok =
      typeof e.fase === 'string' &&
      FASES.includes(e.fase) &&
      numero(e.ciclo) &&
      numero(e.voltas) &&
      typeof e.correndo === 'boolean' &&
      (e.fimEm === null || numero(e.fimEm)) &&
      numero(e.restanteMs) &&
      numero(e.duracaoMs) &&
      numero(e.minutosDaFase) &&
      (e.fase !== 'bloco' || (typeof e.bloco === 'string' && BLOCOS.includes(e.bloco)))
    if (!ok) return null
    return {
      estado: {
        ...(e as EstadoDoRelogio),
        pausadoPor:
          e.pausadoPor === 'voce' || e.pausadoPor === 'sono' || e.pausadoPor === 'reinicio'
            ? e.pausadoPor
            : null,
        lembretes: Array.isArray(e.lembretes) ? e.lembretes : [],
        bloco: e.fase === 'bloco' ? (e.bloco ?? null) : null,
        ...(e.fase === 'bloco' ? { interrompido: lerInterrompido(e.interrompido) } : {})
      },
      vistoEm: lido.vistoEm as number,
      ...(typeof lido.tarefa?.arquivo === 'string' && typeof lido.tarefa.titulo === 'string'
        ? { tarefa: { arquivo: lido.tarefa.arquivo, titulo: lido.tarefa.titulo } }
        : {})
    }
  } catch {
    return null
  }
}

/** Grava o estado (por um arquivo temporário, para um corte de energia não deixar o arquivo pela metade). */
export function gravarRelogio(
  pastaDeDados: string,
  estado: EstadoDoRelogio,
  agora: number,
  tarefa: { arquivo: string; titulo: string } | null = null
): void {
  try {
    mkdirSync(pastaDeDados, { recursive: true })
    const arquivo = join(pastaDeDados, 'relogio.json')
    const temporario = `${arquivo}.tmp`
    writeFileSync(temporario, JSON.stringify({ estado, vistoEm: agora, tarefa }), 'utf8')
    renameSync(temporario, arquivo)
  } catch {
    // não conseguir guardar o relógio não atrapalha nada; ele só não sobrevive ao reinício
  }
}

/** O estado com que o relógio começa ao abrir, ou null para começar do zero. */
export function restaurar(guardado: RelogioGuardado | null, agora: number): EstadoDoRelogio | null {
  if (!guardado) return null
  if (dataComTracos(new Date(guardado.vistoEm)) !== dataComTracos(new Date(agora))) return null
  const e = guardado.estado
  if (e.fase === 'foco' && e.correndo && e.fimEm !== null) {
    return {
      ...e,
      correndo: false,
      fimEm: null,
      restanteMs: Math.max(0, e.fimEm - guardado.vistoEm),
      pausadoPor: 'reinicio'
    }
  }
  return e
}
