// Ler as tarefas do cofre. Cada tarefa é uma nota em Orbi/Tarefas/ com frontmatter:
//
//   ---
//   id: t-20261117-001
//   status: fazendo          (pendente | fazendo | concluida)
//   prioridade: alta         (alta | media | baixa)
//   prazo: 2026-11-18
//   projeto: "[[AMS Cliente X]]"
//   pomodoros: 2
//   ---
//   Anotações livres...
//
// Aqui só LEMOS. Quem grava (concluir, editar) chega nas fatias seguintes.
// Somos tolerantes: o arquivo pode ter sido editado à mão no Obsidian, então um campo
// ausente ou escrito de outro jeito vira um valor padrão em vez de um erro.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import type { FilaDeFoco, Prioridade, StatusTarefa, Tarefa } from '../../shared/tipos'
import { dataComTracos } from './captura'
import { NOME_DA_PASTA } from './estrutura'

export const PASTA_DE_TAREFAS = 'Tarefas'

/** Minúsculas e sem acento, para aceitar "Média", "media" e "MEDIA" do mesmo jeito. */
function simplificar(valor: unknown): string {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
}

export function lerStatus(valor: unknown): StatusTarefa {
  const s = simplificar(valor)
  if (['concluida', 'concluido', 'feita', 'feito', 'done'].includes(s)) return 'concluida'
  if (['fazendo', 'em andamento', 'andamento'].includes(s)) return 'fazendo'
  return 'pendente'
}

export function lerPrioridade(valor: unknown): Prioridade | null {
  const s = simplificar(valor)
  if (s === 'alta') return 'alta'
  if (s === 'media') return 'media'
  if (s === 'baixa') return 'baixa'
  return null
}

/** Aceita "2026-11-18" (ou uma data vinda do YAML) e devolve AAAA-MM-DD; senão null. */
export function lerPrazo(valor: unknown): string | null {
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    return valor.toISOString().slice(0, 10)
  }
  const texto = String(valor ?? '').trim()
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

/** "[[AMS Cliente X]]" vira "AMS Cliente X"; "[[Pasta/Nota|apelido]]" vira "apelido". */
export function lerProjeto(valor: unknown): string | null {
  const texto = String(valor ?? '').trim()
  if (texto === '') return null
  const link = /^\[\[([^\]]+)\]\]$/.exec(texto)
  if (!link) return texto
  const [alvo, apelido] = link[1].split('|')
  return (apelido ?? alvo.split('/').pop() ?? alvo).trim() || null
}

/** Separa o bloco entre `---` do começo da nota. Devolve null se a nota não tem frontmatter. */
export function separarFrontmatter(texto: string): string | null {
  const m = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(texto)
  return m ? m[1] : null
}

export type ResultadoDaLeitura = { tarefa: Tarefa } | { erro: string }

/** Transforma o texto de uma nota numa tarefa. Não toca em disco. */
export function lerTarefaDoTexto(arquivo: string, texto: string): ResultadoDaLeitura {
  const bloco = separarFrontmatter(texto)
  let campos: Record<string, unknown> = {}
  if (bloco !== null) {
    try {
      const lido: unknown = parse(bloco)
      if (lido && typeof lido === 'object' && !Array.isArray(lido)) {
        campos = lido as Record<string, unknown>
      }
    } catch {
      return { erro: 'frontmatter inválido' }
    }
  }
  const pomodoros = Number(campos['pomodoros'])
  return {
    tarefa: {
      id: typeof campos['id'] === 'string' && campos['id'] !== '' ? campos['id'] : null,
      titulo: arquivo.replace(/\.md$/i, ''),
      arquivo,
      status: lerStatus(campos['status']),
      prioridade: lerPrioridade(campos['prioridade']),
      prazo: lerPrazo(campos['prazo']),
      projeto: lerProjeto(campos['projeto']),
      pomodoros: Number.isInteger(pomodoros) && pomodoros > 0 ? pomodoros : 0,
      adiadaAte: lerPrazo(campos['adiada_ate'])
    }
  }
}

const PESO_DA_PRIORIDADE: Record<Prioridade, number> = { alta: 0, media: 1, baixa: 2 }

/**
 * Ordem da fila: as que já estão `fazendo` primeiro; depois prioridade (alta antes);
 * depois o prazo mais próximo (sem prazo vai por último); empate pelo título.
 * Tarefas sem prioridade contam como média.
 */
export function ordenarFila(tarefas: Tarefa[]): Tarefa[] {
  return tarefas
    .filter((t) => t.status !== 'concluida')
    .sort((a, b) => {
      const fazendo = Number(b.status === 'fazendo') - Number(a.status === 'fazendo')
      if (fazendo !== 0) return fazendo
      const prioridade =
        PESO_DA_PRIORIDADE[a.prioridade ?? 'media'] - PESO_DA_PRIORIDADE[b.prioridade ?? 'media']
      if (prioridade !== 0) return prioridade
      if (a.prazo !== b.prazo) {
        if (a.prazo === null) return 1
        if (b.prazo === null) return -1
        return a.prazo < b.prazo ? -1 : 1
      }
      return a.titulo.localeCompare(b.titulo, 'pt-BR')
    })
}

/**
 * Aplica os "pulos": as tarefas puladas vão para o fim da fila, na ordem em que foram puladas
 * (a pulada há mais tempo fica na frente das outras puladas). Nomes que não estão mais na fila
 * são ignorados. Não altera a lista original.
 */
export function aplicarPuladas(fila: Tarefa[], puladas: string[]): Tarefa[] {
  const naFila = new Set(fila.map((t) => t.arquivo))
  const ativas = puladas.filter(
    (arquivo, i) => naFila.has(arquivo) && puladas.indexOf(arquivo) === i
  )
  const normais = fila.filter((t) => !ativas.includes(t.arquivo))
  const noFim = ativas.map((arquivo) => fila.find((t) => t.arquivo === arquivo) as Tarefa)
  return [...normais, ...noFim]
}

/** Lê todas as notas de Orbi/Tarefas/ (só o nível de cima). Nota ilegível é contada, não derruba o resto. */
export function lerTarefas(pastaDoCofre: string): { tarefas: Tarefa[]; ignoradas: number } {
  const pasta = join(pastaDoCofre, NOME_DA_PASTA, PASTA_DE_TAREFAS)
  if (!existsSync(pasta)) return { tarefas: [], ignoradas: 0 }

  const tarefas: Tarefa[] = []
  let ignoradas = 0
  for (const entrada of readdirSync(pasta, { withFileTypes: true })) {
    if (!entrada.isFile() || !entrada.name.toLowerCase().endsWith('.md')) continue
    try {
      const resultado = lerTarefaDoTexto(
        entrada.name,
        readFileSync(join(pasta, entrada.name), 'utf8')
      )
      if ('tarefa' in resultado) tarefas.push(resultado.tarefa)
      else ignoradas++
    } catch {
      ignoradas++
    }
  }
  return { tarefas, ignoradas }
}

/** A fila de foco do cofre: a tarefa de agora, a seguinte e as contagens. `hoje` é AAAA-MM-DD. */
export function montarFilaDeFoco(
  pastaDoCofre: string,
  puladas: string[] = [],
  hoje: string = dataComTracos(new Date())
): FilaDeFoco {
  const { tarefas, ignoradas } = lerTarefas(pastaDoCofre)
  // Tarefa "deixada para amanhã" fica fora da fila até a data chegar.
  const adiadas = tarefas.filter(
    (t) => t.status !== 'concluida' && t.adiadaAte !== null && t.adiadaAte > hoje
  )
  const visiveis = tarefas.filter((t) => !adiadas.includes(t))
  const fila = aplicarPuladas(ordenarFila(visiveis), puladas)
  return {
    atual: fila[0] ?? null,
    proxima: fila[1] ?? null,
    naFila: fila.length,
    adiadas: adiadas.length,
    total: tarefas.length,
    ignoradas
  }
}
