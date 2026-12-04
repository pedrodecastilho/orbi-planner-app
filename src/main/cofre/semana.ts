// O resumo semanal: Orbi/Diario/Semanas/AAAA-Wss.md (semana ISO: segunda a domingo).
//
// Tudo é calculado dos diários da semana (ver historico.ts), sem reler as tarefas. Como nos diários,
// o Orbi escreve só o bloco entre `<!-- orbi:semana -->` e `<!-- /orbi:semana -->` e alguns campos do
// cabeçalho; o que você escrever fora deles fica como está.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { descreverDia, type LinhaDeTempo, type ResultadoDaSemana } from '../../shared/historico'
import { descreverFoco } from '../../shared/resumo'
import { definirCamposNoTexto } from './campos'
import { dataComTracos } from './datas'
import { PASTA_DO_DIARIO, caminhoDoDiario } from './diario'
import { NOME_DA_PASTA, cofreEstaPronto } from './estrutura'
import { diaValido, lerDetalheDoTexto, lerDiaDoTexto } from './historico'

export const PASTA_DAS_SEMANAS = 'Semanas'
const COMECO = '<!-- orbi:semana -->'
const FIM = '<!-- /orbi:semana -->'
const MAXIMO_DE_TAREFAS = 5

export interface Semana {
  /** "2026-W49" */
  id: string
  /** A segunda-feira, AAAA-MM-DD. */
  inicio: string
  /** O domingo, AAAA-MM-DD. */
  fim: string
}

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0')
}

function textoDoDia(d: Date): string {
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`
}

function dataDoDia(dia: string): Date {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(a, m - 1, d)
}

/** A semana ISO (segunda a domingo) que tem o dia `dia` (AAAA-MM-DD). */
export function semanaDoDia(dia: string): Semana {
  const d = dataDoDia(dia)
  const desdeSegunda = (d.getDay() + 6) % 7
  const segunda = new Date(d.getFullYear(), d.getMonth(), d.getDate() - desdeSegunda)
  const domingo = new Date(segunda.getFullYear(), segunda.getMonth(), segunda.getDate() + 6)
  // O ano e o número da semana vêm da quinta-feira dela (regra da ISO 8601).
  const quinta = new Date(segunda.getFullYear(), segunda.getMonth(), segunda.getDate() + 3)
  const primeiroDoAno = Date.UTC(quinta.getFullYear(), 0, 1)
  const hojeUtc = Date.UTC(quinta.getFullYear(), quinta.getMonth(), quinta.getDate())
  const numero = Math.floor((hojeUtc - primeiroDoAno) / 86_400_000 / 7) + 1
  return {
    id: `${quinta.getFullYear()}-W${doisDigitos(numero)}`,
    inicio: textoDoDia(segunda),
    fim: textoDoDia(domingo)
  }
}

/** Os sete dias da semana, de segunda a domingo. */
export function diasDaSemana(semana: Semana): string[] {
  const segunda = dataDoDia(semana.inicio)
  return Array.from({ length: 7 }, (_, i) =>
    textoDoDia(new Date(segunda.getFullYear(), segunda.getMonth(), segunda.getDate() + i))
  )
}

export function caminhoDaSemana(pastaDoCofre: string, id: string): string {
  return join(pastaDoCofre, NOME_DA_PASTA, PASTA_DO_DIARIO, PASTA_DAS_SEMANAS, `${id}.md`)
}

export function semanaValida(id: unknown): id is string {
  return typeof id === 'string' && /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(id)
}

export interface DiaDaSemana {
  dia: string
  pomodoros: number
  focoMinutos: number
  concluidas: number | null
  /** O diário tem o resumo escrito (o dia foi encerrado). */
  comResumo: boolean
}

export interface ResumoDaSemana {
  semana: Semana
  dias: DiaDaSemana[]
  diasComFoco: number
  pomodoros: number
  focoMinutos: number
  pausaMinutos: number
  lancheMinutos: number
  almocoMinutos: number
  concluidas: number
  adiadas: number
  /** O dia com mais foco (null se nenhum dia teve foco). */
  melhorDia: { dia: string; focoMinutos: number } | null
  tempoPorProjeto: LinhaDeTempo[]
  tempoPorTarefa: LinhaDeTempo[]
  /** Dias com diário mas sem resumo escrito: só os números do cabeçalho entram na conta. */
  diasSemResumo: number
}

function somar(mapa: Map<string, LinhaDeTempo>, linhas: LinhaDeTempo[]): void {
  for (const l of linhas) {
    const atual = mapa.get(l.nome)
    if (atual) {
      atual.minutos += l.minutos
      atual.sessoes += l.sessoes
    } else {
      mapa.set(l.nome, { ...l })
    }
  }
}

function ordenadas(mapa: Map<string, LinhaDeTempo>): LinhaDeTempo[] {
  return [...mapa.values()]
    .map((l) => ({ ...l, foco: descreverFoco(l.minutos) }))
    .sort((a, b) => b.minutos - a.minutos || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** O resumo da semana a partir dos diários dela; null se nenhum dia da semana tem diário. */
export function calcularResumoSemanal(pastaDoCofre: string, semana: Semana): ResumoDaSemana | null {
  const dias: DiaDaSemana[] = []
  const porProjeto = new Map<string, LinhaDeTempo>()
  const porTarefa = new Map<string, LinhaDeTempo>()
  const r = {
    pausaMinutos: 0,
    lancheMinutos: 0,
    almocoMinutos: 0,
    adiadas: 0,
    diasSemResumo: 0
  }
  for (const dia of diasDaSemana(semana)) {
    const arquivo = caminhoDoDiario(pastaDoCofre, dia)
    if (!existsSync(arquivo)) continue
    let texto: string
    try {
      texto = readFileSync(arquivo, 'utf8')
    } catch {
      continue
    }
    const numeros = lerDiaDoTexto(dia, texto)
    const detalhe = lerDetalheDoTexto(dia, texto)
    r.pausaMinutos += numeros.pausaMinutos
    r.lancheMinutos += numeros.lancheMinutos
    r.almocoMinutos += numeros.almocoMinutos
    r.adiadas += numeros.adiadas ?? 0
    if (!detalhe.temResumo) r.diasSemResumo++
    somar(porProjeto, detalhe.tempoPorProjeto)
    somar(porTarefa, detalhe.tempoPorTarefa)
    dias.push({
      dia,
      pomodoros: numeros.pomodoros,
      focoMinutos: numeros.focoMinutos,
      concluidas: numeros.concluidas ?? (detalhe.temResumo ? detalhe.concluidas.length : null),
      comResumo: detalhe.temResumo
    })
  }
  if (dias.length === 0) return null
  const melhor = dias.reduce<DiaDaSemana | null>(
    (m, d) => (d.focoMinutos > (m?.focoMinutos ?? 0) ? d : m),
    null
  )
  return {
    semana,
    dias,
    diasComFoco: dias.filter((d) => d.pomodoros > 0 || d.focoMinutos > 0).length,
    pomodoros: dias.reduce((s, d) => s + d.pomodoros, 0),
    focoMinutos: dias.reduce((s, d) => s + d.focoMinutos, 0),
    concluidas: dias.reduce((s, d) => s + (d.concluidas ?? 0), 0),
    melhorDia: melhor ? { dia: melhor.dia, focoMinutos: melhor.focoMinutos } : null,
    tempoPorProjeto: ordenadas(porProjeto),
    tempoPorTarefa: ordenadas(porTarefa).slice(0, MAXIMO_DE_TAREFAS),
    ...r
  }
}

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`
}

function celula(texto: string): string {
  return texto.replace(/\|/g, '\\|')
}

function curto(dia: string): string {
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}`
}

/** O bloco que o Orbi escreve no corpo da nota da semana. */
export function blocoDaSemana(r: ResumoDaSemana): string {
  const linhas = [
    COMECO,
    `## Resumo da semana (${curto(r.semana.inicio)} a ${curto(r.semana.fim)})`,
    ''
  ]
  linhas.push(
    `${plural(r.diasComFoco, 'dia com foco', 'dias com foco')}, ${plural(r.pomodoros, 'pomodoro', 'pomodoros')} ` +
      `(${descreverFoco(r.focoMinutos)} de foco), ${plural(r.concluidas, 'concluída', 'concluídas')}, ` +
      `${plural(r.adiadas, 'adiada', 'adiadas')}.`
  )
  const tempos: string[] = []
  if (r.pausaMinutos > 0) tempos.push(`pausas ${descreverFoco(r.pausaMinutos)}`)
  if (r.lancheMinutos > 0) tempos.push(`lanche ${descreverFoco(r.lancheMinutos)}`)
  if (r.almocoMinutos > 0) tempos.push(`almoço ${descreverFoco(r.almocoMinutos)}`)
  if (tempos.length > 0) linhas.push('', `Tempos — ${tempos.join(' · ')}.`)
  if (r.melhorDia) {
    linhas.push(
      '',
      `Melhor dia: ${descreverDia(r.melhorDia.dia)} (${descreverFoco(r.melhorDia.focoMinutos)} de foco).`
    )
  }
  if (r.diasSemResumo > 0) {
    linhas.push(
      '',
      `${plural(r.diasSemResumo, 'dia', 'dias')} sem resumo (não encerrado): só os números do cabeçalho entram na conta.`
    )
  }
  const tabela = (titulo: string, coluna: string, itens: LinhaDeTempo[]): void => {
    if (itens.length === 0) return
    linhas.push('', `### ${titulo}`, '', `| ${coluna} | Foco | Sessões |`, '| --- | --- | --- |')
    for (const l of itens) linhas.push(`| ${celula(l.nome)} | ${l.foco} | ${l.sessoes} |`)
  }
  tabela('Tempo por projeto', 'Projeto', r.tempoPorProjeto)
  tabela(`Tarefas com mais tempo`, 'Tarefa', r.tempoPorTarefa)
  linhas.push(
    '',
    '### Dias',
    '',
    '| Dia | Pomodoros | Foco | Concluídas |',
    '| --- | --- | --- | --- |'
  )
  for (const d of r.dias) {
    linhas.push(
      `| [[${d.dia}]] (${descreverDia(d.dia).split(',')[0]}) | ${d.pomodoros} | ${descreverFoco(d.focoMinutos)} | ${d.concluidas ?? '-'} |`
    )
  }
  linhas.push(FIM)
  return linhas.join('\n')
}

/**
 * O texto da nota da semana com o resumo: campos no cabeçalho e o bloco no corpo. Se o bloco já existe,
 * troca só ele; senão acrescenta no fim. Não mexe em disco.
 */
export function comResumoSemanal(texto: string | null, r: ResumoDaSemana): string {
  const base = texto ?? ['---', `semana: ${r.semana.id}`, '---', ''].join('\n')
  const comCampos = definirCamposNoTexto(base, [
    ['semana', r.semana.id],
    ['inicio', r.semana.inicio],
    ['fim', r.semana.fim],
    ['dias_com_foco', String(r.diasComFoco)],
    ['pomodoros', String(r.pomodoros)],
    ['foco_minutos', String(r.focoMinutos)],
    ['concluidas', String(r.concluidas)]
  ]).texto
  const bloco = blocoDaSemana(r)
  const inicio = comCampos.indexOf(COMECO)
  const fim = comCampos.indexOf(FIM)
  if (inicio >= 0 && fim > inicio) {
    return comCampos.slice(0, inicio) + bloco + comCampos.slice(fim + FIM.length)
  }
  const separador = comCampos.endsWith('\n') ? '\n' : '\n\n'
  return `${comCampos}${separador}${bloco}\n`
}

/** Grava (ou atualiza) a nota da semana do dia `dia`. */
export function gravarResumoSemanal(pastaDoCofre: string, dia: unknown): ResultadoDaSemana {
  if (!diaValido(dia)) return { ok: false, erro: 'Pedido inválido.' }
  if (!cofreEstaPronto(pastaDoCofre)) return { ok: false, erro: 'Não encontrei o cofre.' }
  const semana = semanaDoDia(dia)
  const resumo = calcularResumoSemanal(pastaDoCofre, semana)
  if (resumo === null) return { ok: false, erro: 'Não há diários nessa semana.' }
  const arquivo = caminhoDaSemana(pastaDoCofre, semana.id)
  try {
    mkdirSync(join(pastaDoCofre, NOME_DA_PASTA, PASTA_DO_DIARIO, PASTA_DAS_SEMANAS), {
      recursive: true
    })
    const atual = existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : null
    writeFileSync(arquivo, comResumoSemanal(atual, resumo), 'utf8')
  } catch {
    return { ok: false, erro: 'Não consegui gravar o resumo da semana.' }
  }
  return {
    ok: true,
    semana: semana.id,
    arquivo: `${NOME_DA_PASTA}/${PASTA_DO_DIARIO}/${PASTA_DAS_SEMANAS}/${semana.id}.md`
  }
}

/** A semana anterior à de `hoje` ainda não tem nota e tem diário? */
export function semanaAnteriorPendente(pastaDoCofre: string, hoje: string): Semana | null {
  if (!cofreEstaPronto(pastaDoCofre)) return null
  const d = dataDoDia(hoje)
  const semana = semanaDoDia(textoDoDia(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7)))
  if (existsSync(caminhoDaSemana(pastaDoCofre, semana.id))) return null
  return calcularResumoSemanal(pastaDoCofre, semana) === null ? null : semana
}

/** Gera a nota da semana anterior se faltar (na primeira abertura depois que a semana fecha). */
export function gerarSemanaAnteriorSeFaltar(
  pastaDoCofre: string,
  hoje: string = dataComTracos(new Date())
): ResultadoDaSemana | null {
  const semana = semanaAnteriorPendente(pastaDoCofre, hoje)
  return semana === null ? null : gravarResumoSemanal(pastaDoCofre, semana.inicio)
}
