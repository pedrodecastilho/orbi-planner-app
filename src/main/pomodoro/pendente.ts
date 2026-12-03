// A tarefa que ficou em andamento no dia anterior: o pomodoro foi interrompido (o Orbi foi fechado, ou o
// dia foi encerrado com o foco contando) e a tarefa não foi concluída. No dia seguinte, depois da rotina
// da manhã, o Orbi pergunta se você quer continuar o relógio de onde parou; ele nunca restaura sozinho.
//
// O que sobrou fica em pendente.json, na pasta de dados do app (fora do cofre), até você responder.

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  restanteAgora,
  type EstadoDoRelogio,
  type FocoInterrompido,
  type Pendente
} from '../../shared/relogio'
import { dataComTracos } from '../cofre/datas'
import type { RelogioGuardado } from './guardado'

export type { Pendente, TarefaPendente } from '../../shared/relogio'

/**
 * O foco que o relógio tem em aberto: o foco contando ou pausado, ou o que um bloco do dia
 * interrompeu. Null se não há (parado, pausa) ou se o tempo já tinha acabado.
 */
export function focoEmAberto(e: EstadoDoRelogio, agora: number): FocoInterrompido | null {
  let foco: FocoInterrompido | null = null
  if (e.fase === 'foco') {
    foco = {
      ciclo: e.ciclo,
      restanteMs: restanteAgora(e, agora),
      duracaoMs: e.duracaoMs,
      minutosDaFase: e.minutosDaFase
    }
  } else if (e.fase === 'bloco' && e.interrompido) {
    foco = e.interrompido
  }
  return foco && foco.restanteMs > 0 ? foco : null
}

/** O pendente que o relógio guardado deixou de um dia anterior (null se foi de hoje ou não há foco). */
export function pendenteDoRelogioGuardado(
  guardado: RelogioGuardado | null,
  agora: number
): Pendente | null {
  if (!guardado || !guardado.tarefa) return null
  const dia = dataComTracos(new Date(guardado.vistoEm))
  if (dia === dataComTracos(new Date(agora))) return null
  // O foco que estava contando parou quando o Orbi foi visto pela última vez.
  const foco = focoEmAberto(guardado.estado, guardado.vistoEm)
  return foco ? { dia, tarefa: guardado.tarefa, foco } : null
}

function numero(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

export function lerPendente(pastaDeDados: string): Pendente | null {
  const arquivo = join(pastaDeDados, 'pendente.json')
  if (!existsSync(arquivo)) return null
  try {
    const p = JSON.parse(readFileSync(arquivo, 'utf8')) as Partial<Pendente> | null
    const t = p?.tarefa
    const f = p?.foco
    if (typeof p?.dia !== 'string' || !t || typeof t.arquivo !== 'string') return null
    if (typeof t.titulo !== 'string' || !f) return null
    if (!numero(f.ciclo) || !numero(f.restanteMs) || !numero(f.duracaoMs)) return null
    if (!numero(f.minutosDaFase) || f.restanteMs <= 0) return null
    return {
      dia: p.dia,
      tarefa: { arquivo: t.arquivo, titulo: t.titulo },
      foco: {
        ciclo: f.ciclo,
        restanteMs: f.restanteMs,
        duracaoMs: f.duracaoMs,
        minutosDaFase: f.minutosDaFase
      }
    }
  } catch {
    return null
  }
}

export function gravarPendente(pastaDeDados: string, pendente: Pendente): void {
  try {
    mkdirSync(pastaDeDados, { recursive: true })
    const arquivo = join(pastaDeDados, 'pendente.json')
    const temporario = `${arquivo}.tmp`
    writeFileSync(temporario, JSON.stringify(pendente), 'utf8')
    renameSync(temporario, arquivo)
  } catch {
    // sem o arquivo, o Orbi só não pergunta no dia seguinte
  }
}

export function apagarPendente(pastaDeDados: string): void {
  try {
    rmSync(join(pastaDeDados, 'pendente.json'), { force: true })
  } catch {
    // nada a fazer
  }
}

/** O pendente que vale perguntar agora: só o de um dia anterior (o de hoje espera o dia seguinte). */
export function pendenteParaPerguntar(pastaDeDados: string, hoje: string): Pendente | null {
  const p = lerPendente(pastaDeDados)
  return p && p.dia !== hoje ? p : null
}
