// O histórico de dias: lê as notas do Diário (Orbi/Diario/AAAA-MM-DD.md) sem alterá-las.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import {
  MAXIMO_DE_DIAS,
  type DetalheDoDia,
  type DiaDoHistorico,
  type LinhaDeTempo,
  type ListaDoHistorico,
  type TarefaDoHistorico
} from '../../shared/historico'
import { PASTA_DO_DIARIO, caminhoDoDiario } from './diario'
import { NOME_DA_PASTA, cofreEstaPronto } from './estrutura'
import { separarFrontmatter } from './tarefas'

const NOME_DE_DIA = /^(\d{4})-(\d{2})-(\d{2})\.md$/
const COMECO_DO_RESUMO = '<!-- orbi:resumo -->'
const FIM_DO_RESUMO = '<!-- /orbi:resumo -->'

/** AAAA-MM-DD de verdade (rejeita "2026-13-40" e qualquer texto que não seja uma data). */
export function diaValido(dia: unknown): dia is string {
  if (typeof dia !== 'string') return false
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia)
  if (!m) return false
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return (
    d.getFullYear() === Number(m[1]) &&
    d.getMonth() === Number(m[2]) - 1 &&
    d.getDate() === Number(m[3])
  )
}

function campos(texto: string): Record<string, unknown> {
  const bloco = separarFrontmatter(texto)
  if (bloco === null) return {}
  try {
    const lido: unknown = parse(bloco)
    return lido && typeof lido === 'object' && !Array.isArray(lido)
      ? (lido as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

function inteiro(valor: unknown): number | null {
  const n = Number(valor)
  return valor !== null && valor !== undefined && valor !== '' && Number.isInteger(n) && n >= 0
    ? n
    : null
}

/** Os números do cabeçalho de um diário. Campo faltando ou estranho conta como zero (ou null, nas contagens do fim do dia). */
export function lerDiaDoTexto(dia: string, texto: string): DiaDoHistorico {
  const c = campos(texto)
  const encerrado = typeof c['encerrado'] === 'string' ? c['encerrado'].trim() : ''
  return {
    dia,
    pomodoros: inteiro(c['pomodoros']) ?? 0,
    focoMinutos: inteiro(c['foco_minutos']) ?? 0,
    pausaMinutos: inteiro(c['pausa_minutos']) ?? 0,
    lancheMinutos: inteiro(c['lanche_minutos']) ?? 0,
    almocoMinutos: inteiro(c['almoco_minutos']) ?? 0,
    concluidas: inteiro(c['concluidas']),
    adiadas: inteiro(c['adiadas']),
    encerrado: encerrado === 'automatico' ? 'automatico' : encerrado === '' ? null : 'manual'
  }
}

/** Os dias que têm diário, do mais recente ao mais antigo, até `quantos`. */
export function listarDias(pastaDoCofre: string, quantos: number): ListaDoHistorico {
  const pasta = join(pastaDoCofre, NOME_DA_PASTA, PASTA_DO_DIARIO)
  if (!cofreEstaPronto(pastaDoCofre) || !existsSync(pasta)) return { dias: [], temMais: false }
  const limite = Math.min(Math.max(Math.floor(quantos) || 0, 1), MAXIMO_DE_DIAS)
  let nomes: string[]
  try {
    nomes = readdirSync(pasta)
  } catch {
    return { dias: [], temMais: false }
  }
  const dias = nomes
    .map((n) => NOME_DE_DIA.exec(n) && n.slice(0, 10))
    .filter((d): d is string => typeof d === 'string' && diaValido(d))
    .sort()
    .reverse()
  const dias_lidos: DiaDoHistorico[] = []
  for (const dia of dias.slice(0, limite)) {
    try {
      dias_lidos.push(lerDiaDoTexto(dia, readFileSync(join(pasta, `${dia}.md`), 'utf8')))
    } catch {
      // diário preso ou sumido por um instante: o dia fica fora desta leitura
    }
  }
  return { dias: dias_lidos, temMais: dias.length > limite }
}

/** Divide uma linha de tabela do Markdown em células (o `\|` dentro da célula é uma barra). */
function celulas(linha: string): string[] {
  return linha
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, '|'))
}

/** "1 h 20 min" -> 80; "45 min" -> 45; "2 h" -> 120; outra coisa -> 0. (O inverso de descreverFoco.) */
export function minutosDoTexto(texto: string): number {
  const m = /^(?:(\d+) h)?\s*(?:(\d+) min)?$/.exec(texto.trim())
  if (!m || (m[1] === undefined && m[2] === undefined)) return 0
  return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)
}

/** As linhas da tabela que vem depois do título `### nome` dentro do bloco do resumo. */
function tabelaDe(linhas: string[], titulo: string): LinhaDeTempo[] {
  const inicio = linhas.findIndex((l) => l.trim() === `### ${titulo}`)
  if (inicio < 0) return []
  const resultado: LinhaDeTempo[] = []
  for (const linha of linhas.slice(inicio + 1)) {
    if (linha.trim().startsWith('###')) break
    if (!linha.trim().startsWith('|')) continue
    const [nome, foco, sessoes] = celulas(linha)
    if (nome === undefined || foco === undefined || sessoes === undefined) continue
    const n = Number(sessoes)
    // O cabeçalho ("Tarefa | Foco | Sessões") e a linha de traços não são números e ficam de fora.
    if (!Number.isInteger(n)) continue
    resultado.push({ nome, foco, minutos: minutosDoTexto(foco), sessoes: n })
  }
  return resultado
}

/** O que o bloco do resumo do diário diz: tarefas concluídas e as tabelas de tempo. */
export function lerDetalheDoTexto(dia: string, texto: string): DetalheDoDia {
  const inicio = texto.indexOf(COMECO_DO_RESUMO)
  const fim = texto.indexOf(FIM_DO_RESUMO)
  if (inicio < 0 || fim <= inicio) {
    return { dia, temResumo: false, concluidas: [], tempoPorTarefa: [], tempoPorProjeto: [] }
  }
  const linhas = texto.slice(inicio, fim).split(/\r?\n/)
  const concluidas: TarefaDoHistorico[] = []
  const comeco = linhas.findIndex((l) => l.trim() === '### Concluídas')
  if (comeco >= 0) {
    for (const linha of linhas.slice(comeco + 1)) {
      if (linha.trim().startsWith('###')) break
      const m = /^- \[x\] \[\[([^\]|]+)(?:\|([^\]]+))?\]\](?: \((\d{2}:\d{2})\))?\s*$/i.exec(
        linha.trim()
      )
      if (!m) continue
      const titulo = (m[2] ?? m[1].split('/').pop() ?? m[1]).trim()
      concluidas.push({ titulo, hora: m[3] ?? '' })
    }
  }
  return {
    dia,
    temResumo: true,
    concluidas,
    tempoPorTarefa: tabelaDe(linhas, 'Tempo por tarefa'),
    tempoPorProjeto: tabelaDe(linhas, 'Tempo por projeto')
  }
}

/** O detalhe de um dia, ou null se o diário não existe. */
export function lerDetalheDoDia(pastaDoCofre: string, dia: unknown): DetalheDoDia | null {
  if (!diaValido(dia) || !cofreEstaPronto(pastaDoCofre)) return null
  const arquivo = caminhoDoDiario(pastaDoCofre, dia)
  if (!existsSync(arquivo)) return null
  try {
    return lerDetalheDoTexto(dia, readFileSync(arquivo, 'utf8'))
  } catch {
    return null
  }
}
