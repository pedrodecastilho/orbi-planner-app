// O Diário do dia: Orbi/Diario/AAAA-MM-DD.md.
//
// Campos do frontmatter que o Orbi mantém: `lembretes_feitos` (quantas vezes cada lembrete foi
// marcado como Feito), `pomodoros` e `foco_minutos` (somados a cada ciclo de foco) e, ao encerrar o
// dia, `encerrado`, `concluidas` e `adiadas`. No texto, o Orbi escreve só o bloco entre
// `<!-- orbi:resumo -->` e `<!-- /orbi:resumo -->`; o que você escrever fora dele fica como está.
//
// Mexe só nesses campos e nesse bloco (ver campos.ts); o resto da nota fica como está.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import { definirCamposNoTexto } from './campos'
import { dataComTracos } from './datas'
import { NOME_DA_PASTA, cofreEstaPronto } from './estrutura'
import { separarFrontmatter } from './tarefas'
import {
  descreverFoco,
  frasesDoResumo,
  frasesDosLembretes,
  frasesDosTempos,
  type ResumoDoDia
} from '../../shared/resumo'
import type { SessaoDeFoco } from '../pomodoro/sessoes'
import type { TipoDeTempo, TrechoDeTempo } from '../pomodoro/tempos'
import { comMaisUmaSessao } from './sessoes'

export const PASTA_DO_DIARIO = 'Diario'

export function caminhoDoDiario(pastaDoCofre: string, dia: string): string {
  return join(pastaDoCofre, NOME_DA_PASTA, PASTA_DO_DIARIO, `${dia}.md`)
}

/** O mapa "lembrete -> quantas vezes" que está no texto de um diário. Valor ruim é ignorado. */
export function lerLembretesFeitos(texto: string): Record<string, number> {
  const bloco = separarFrontmatter(texto)
  if (bloco === null) return {}
  try {
    const campos: unknown = parse(bloco)
    const mapa = (campos as Record<string, unknown> | null)?.['lembretes_feitos']
    if (!mapa || typeof mapa !== 'object' || Array.isArray(mapa)) return {}
    const feitos: Record<string, number> = {}
    for (const [titulo, vezes] of Object.entries(mapa)) {
      const n = Number(vezes)
      if (Number.isInteger(n) && n > 0) feitos[titulo] = n
    }
    return feitos
  } catch {
    return {}
  }
}

/** O texto do diário com mais um Feito para `titulo`. Não mexe em disco (por isso é fácil de testar). */
export function comMaisUmFeito(texto: string | null, dia: string, titulo: string): string {
  const base = texto ?? ['---', `data: ${dia}`, '---', ''].join('\n')
  const feitos = lerLembretesFeitos(base)
  feitos[titulo] = (feitos[titulo] ?? 0) + 1
  // JSON numa linha só é YAML válido e cabe no campo de uma linha.
  return definirCamposNoTexto(base, [['lembretes_feitos', JSON.stringify(feitos)]]).texto
}

const COMECO_DO_RESUMO = '<!-- orbi:resumo -->'
const FIM_DO_RESUMO = '<!-- /orbi:resumo -->'

function diarioNovo(dia: string): string {
  return ['---', `data: ${dia}`, '---', ''].join('\n')
}

function lerNumero(texto: string, campo: string): number {
  const bloco = separarFrontmatter(texto)
  if (bloco === null) return 0
  try {
    const campos: unknown = parse(bloco)
    const n = Number((campos as Record<string, unknown> | null)?.[campo])
    return Number.isInteger(n) && n > 0 ? n : 0
  } catch {
    return 0
  }
}

/** Os pomodoros e os minutos de foco que o diário já tem. */
export function lerFocoDoDiario(texto: string): { pomodoros: number; focoMinutos: number } {
  return { pomodoros: lerNumero(texto, 'pomodoros'), focoMinutos: lerNumero(texto, 'foco_minutos') }
}

/** O texto do diário com mais um pomodoro de `minutos` de foco. Não mexe em disco. */
export function comMaisUmPomodoro(texto: string | null, dia: string, minutos: number): string {
  const base = texto ?? diarioNovo(dia)
  const { pomodoros, focoMinutos } = lerFocoDoDiario(base)
  return definirCamposNoTexto(base, [
    ['pomodoros', String(pomodoros + 1)],
    ['foco_minutos', String(focoMinutos + minutos)]
  ]).texto
}

/** Os campos do frontmatter onde o diário soma os minutos de pausa, lanche e almoço. */
const CAMPO_DO_TEMPO: Record<TipoDeTempo, string> = {
  pausa: 'pausa_minutos',
  lanche: 'lanche_minutos',
  almoco: 'almoco_minutos'
}

/** Os minutos de pausa, lanche e almoço que o diário já tem. */
export function lerTemposDoDiario(texto: string): {
  pausaMinutos: number
  lancheMinutos: number
  almocoMinutos: number
} {
  return {
    pausaMinutos: lerNumero(texto, CAMPO_DO_TEMPO.pausa),
    lancheMinutos: lerNumero(texto, CAMPO_DO_TEMPO.lanche),
    almocoMinutos: lerNumero(texto, CAMPO_DO_TEMPO.almoco)
  }
}

/** O texto do diário com mais `minutos` de pausa, lanche ou almoço. Não mexe em disco. */
export function comMaisTempo(
  texto: string | null,
  dia: string,
  tipo: TipoDeTempo,
  minutos: number
): string {
  const base = texto ?? diarioNovo(dia)
  const campo = CAMPO_DO_TEMPO[tipo]
  return definirCamposNoTexto(base, [[campo, String(lerNumero(base, campo) + minutos)]]).texto
}

/** O bloco que o Orbi escreve no corpo do diário ao encerrar o dia. */
export function blocoDoResumo(resumo: ResumoDoDia): string {
  const linhas = [COMECO_DO_RESUMO, '## Resumo do dia', '', frasesDoResumo(resumo)]
  linhas.push('', `${frasesDosTempos(resumo)}.`)
  const lembretes = frasesDosLembretes(resumo.lembretes)
  if (lembretes !== '') linhas.push('', `Lembretes feitos — ${lembretes}.`)
  if (resumo.backupFalhou) linhas.push('', 'Backup: falhou hoje e não foi refeito.')
  if (resumo.concluidas.length > 0) {
    linhas.push('', '### Concluídas')
    for (const t of resumo.concluidas) {
      const nome = t.arquivo.replace(/\.md$/i, '')
      const link = nome.startsWith('Rotinas/') ? `[[${nome}|${t.titulo}]]` : `[[${nome}]]`
      linhas.push(t.hora === '' ? `- [x] ${link}` : `- [x] ${link} (${t.hora})`)
    }
  }
  if (resumo.tempoPorTarefa.length > 0) {
    linhas.push(
      '',
      '### Tempo por tarefa',
      '',
      '| Tarefa | Foco | Sessões |',
      '| --- | --- | --- |'
    )
    for (const t of resumo.tempoPorTarefa) {
      linhas.push(
        `| ${t.titulo.replace(/\|/g, '\\|')} | ${descreverFoco(t.minutos)} | ${t.sessoes} |`
      )
    }
  }
  if (resumo.tempoPorProjeto.length > 0) {
    linhas.push(
      '',
      '### Tempo por projeto',
      '',
      '| Projeto | Foco | Sessões |',
      '| --- | --- | --- |'
    )
    for (const p of resumo.tempoPorProjeto) {
      const nome = p.projeto === null ? 'Sem projeto' : p.projeto.replace(/\|/g, '\\|')
      linhas.push(`| ${nome} | ${descreverFoco(p.minutos)} | ${p.sessoes} |`)
    }
  }
  linhas.push(FIM_DO_RESUMO)
  return linhas.join('\n')
}

/**
 * O texto do diário com o fim do dia: campos no frontmatter e o bloco do resumo no corpo.
 * Se o bloco já existe (o dia foi encerrado antes), troca só ele; senão acrescenta no fim.
 */
export function comFimDoDia(
  texto: string | null,
  resumo: ResumoDoDia,
  modo: 'manual' | 'automatico'
): string {
  const base = texto ?? diarioNovo(resumo.dia)
  const comCampos = definirCamposNoTexto(base, [
    ['encerrado', modo],
    ['concluidas', String(resumo.concluidas.length)],
    ['adiadas', String(resumo.adiadas)]
  ]).texto
  const bloco = blocoDoResumo(resumo)
  const inicio = comCampos.indexOf(COMECO_DO_RESUMO)
  const fim = comCampos.indexOf(FIM_DO_RESUMO)
  if (inicio >= 0 && fim > inicio) {
    return comCampos.slice(0, inicio) + bloco + comCampos.slice(fim + FIM_DO_RESUMO.length)
  }
  const separador = comCampos.endsWith('\n') ? '\n' : '\n\n'
  return `${comCampos}${separador}${bloco}\n`
}

/** Lê o diário do dia (null se ainda não existe), deixa `transformar` mexer e grava. */
function atualizarDiario(
  pastaDoCofre: string,
  dia: string,
  transformar: (atual: string | null) => string
): boolean {
  if (!cofreEstaPronto(pastaDoCofre)) return false
  const arquivo = caminhoDoDiario(pastaDoCofre, dia)
  try {
    mkdirSync(join(pastaDoCofre, NOME_DA_PASTA, PASTA_DO_DIARIO), { recursive: true })
    const atual = existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : null
    writeFileSync(arquivo, transformar(atual), 'utf8')
    return true
  } catch {
    return false
  }
}

/** Registra um "Feito" no diário de hoje. Devolve se gravou. */
export function registrarLembreteFeito(
  pastaDoCofre: string,
  titulo: string,
  agora = new Date()
): boolean {
  const dia = dataComTracos(agora)
  return atualizarDiario(pastaDoCofre, dia, (atual) => comMaisUmFeito(atual, dia, titulo))
}

/** Soma um pomodoro (e os minutos de foco) ao diário de hoje. Devolve se gravou. */
export function registrarPomodoroNoDiario(
  pastaDoCofre: string,
  minutos: number,
  agora = new Date()
): boolean {
  const dia = dataComTracos(agora)
  return atualizarDiario(pastaDoCofre, dia, (atual) => comMaisUmPomodoro(atual, dia, minutos))
}

/** Soma um trecho de pausa, lanche ou almoço (em minutos, arredondados) ao diário do dia em que acabou. */
export function registrarTempoNoDiario(pastaDoCofre: string, trecho: TrechoDeTempo): boolean {
  const minutos = Math.round((trecho.fimMs - trecho.inicioMs) / 60_000)
  if (minutos <= 0) return true
  const dia = dataComTracos(new Date(trecho.fimMs))
  return atualizarDiario(pastaDoCofre, dia, (atual) =>
    comMaisTempo(atual, dia, trecho.tipo, minutos)
  )
}

/** Acrescenta uma sessão de foco ao diário do dia em que ela acabou. Devolve se gravou. */
export function registrarSessaoNoDiario(pastaDoCofre: string, sessao: SessaoDeFoco): boolean {
  const dia = dataComTracos(new Date(sessao.fimMs))
  return atualizarDiario(pastaDoCofre, dia, (atual) =>
    comMaisUmaSessao(atual ?? diarioNovo(dia), sessao)
  )
}

/** Grava o fim do dia no diário. Devolve se gravou. */
export function gravarFimDoDia(
  pastaDoCofre: string,
  resumo: ResumoDoDia,
  modo: 'manual' | 'automatico'
): boolean {
  return atualizarDiario(pastaDoCofre, resumo.dia, (atual) => comFimDoDia(atual, resumo, modo))
}

/** O diário já foi encerrado (manual ou automaticamente)? */
export function diarioEncerrado(texto: string): boolean {
  const bloco = separarFrontmatter(texto)
  if (bloco === null) return false
  try {
    const campos: unknown = parse(bloco)
    const valor = (campos as Record<string, unknown> | null)?.['encerrado']
    return typeof valor === 'string' && valor.trim() !== ''
  } catch {
    return false
  }
}
