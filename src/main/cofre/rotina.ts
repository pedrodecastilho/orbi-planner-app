// Rotinas: os itens de Orbi/Rotina.md viram tarefas nos dias em que valem.
//
// Rotina.md é uma lista, dividida por frequência com títulos (quem não tem título é diária):
//
//   ## Diária
//   - [ ] Ler e-mails da manhã
//
//   ## Semanal · sexta            (também: "segunda e quarta", "dias úteis")
//   - [ ] Enviar relatório
//
//   ## Mensal · dia 1             (também: "dia 15", "último dia")
//   - [ ] Fechar o mês
//
// Cada item vira uma nota em Orbi/Rotinas/ marcada com os campos:
//   rotina: "Ler e-mails da manhã"   (o item de Rotina.md)
//   rotina_data: 2026-11-20          (o último dia em que a nota valeu)
//   rotina_ordem: 0                  (a posição do item em Rotina.md)
//   rotina_hora: "09:00"             (só se o item tem hora: "Ler e-mails às 9:00" ou "09:00 Ler e-mails")
// Como é uma nota comum, Concluir, Pular e Editar funcionam como em qualquer tarefa.
//
// Nos dias em que o item vale, a MESMA nota é reaproveitada: volta para pendente, sem adiamento
// e com os pomodoros zerados. (O que aconteceu em cada dia fica no Diário, fatia 6.) Nos outros
// dias a nota não entra na fila. Se o item some do Rotina.md, a nota vira uma tarefa comum, em
// Orbi/Tarefas/.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Tarefa } from '../../shared/tipos'
import { nomeDeArquivoSeguro, proximoId } from './captura'
import { arquivoNaPasta, caminhoCompleto, ehDeRotina, nomeSimples, pastaDasNotas } from './caminhos'
import { minutosDaHora, horaDosMinutos } from '../../shared/configuracoes'
import { definirCamposNoTexto } from './campos'
import { dataComTracos } from './datas'
import { NOME_DA_PASTA, cofreEstaPronto } from './estrutura'
import { atualizarNota } from './status'
import { lerTarefas, simplificar } from './tarefas'

export const ARQUIVO_DA_ROTINA = 'Rotina.md'
const MAXIMO_DE_ITENS = 50

export type Frequencia = 'diaria' | 'semanal' | 'mensal'

export interface ItemDaRotina {
  texto: string
  frequencia: Frequencia
  /** Para a semanal: os dias da semana em que vale (0 = domingo ... 6 = sábado). */
  diasDaSemana: number[]
  /** Para a mensal: o dia do mês, ou 'ultimo' para o último dia. Dia 31 num mês curto vale no último. */
  diaDoMes: number | 'ultimo'
  /** A hora do item, "HH:MM", ou null (sem hora). */
  hora: string | null
}

const DIAS_DA_SEMANA: Array<[prefixo: string, dia: number]> = [
  ['dom', 0],
  ['seg', 1],
  ['ter', 2],
  ['qua', 3],
  ['qui', 4],
  ['sex', 5],
  ['sab', 6]
]

/** "sexta", "segunda e quarta", "dias úteis" viram a lista de dias da semana. Sem nada: segunda. */
function lerDiasDaSemana(resto: string): number[] {
  const dias = new Set<number>()
  for (const palavra of resto.split(/[^a-z]+/).filter(Boolean)) {
    // "úteis" (sem o acento fica "uteis") e "útil"
    if (palavra.startsWith('ute') || palavra.startsWith('util')) {
      ;[1, 2, 3, 4, 5].forEach((d) => dias.add(d))
    }
    for (const [prefixo, dia] of DIAS_DA_SEMANA) {
      if (palavra.startsWith(prefixo)) dias.add(dia)
    }
  }
  return dias.size > 0 ? [...dias].sort() : [1]
}

function lerDiaDoMes(resto: string): number | 'ultimo' {
  if (resto.includes('ultim')) return 'ultimo'
  const m = /(\d{1,2})/.exec(resto)
  return m ? Math.min(Math.max(Number(m[1]), 1), 31) : 1
}

/**
 * Separa a hora do texto do item: "Ler e-mails às 9:00" e "09:00 Ler e-mails" viram o título sem a hora
 * e "09:00". Hora que não existe ("às 25:00") ou sem título sobrando: o texto fica como está, sem hora.
 */
export function separarHoraDoItem(texto: string): { titulo: string; hora: string | null } {
  const sem = { titulo: texto, hora: null }
  const fim = /^(.*\S)\s+[àÀaA]s\s+(\d{1,2}:\d{2})$/.exec(texto)
  const comeco = /^(\d{1,2}:\d{2})\s+(\S.*)$/.exec(texto)
  const [bruta, titulo] = fim ? [fim[2], fim[1]] : comeco ? [comeco[1], comeco[2]] : [null, null]
  if (bruta === null || titulo === null) return sem
  const minutos = minutosDaHora(bruta)
  return minutos === null ? sem : { titulo, hora: horaDosMinutos(minutos) }
}

/** Os itens do texto de um Rotina.md, na ordem. Ignora comentários, títulos comuns e linhas soltas. */
export function lerItensDaRotina(texto: string): ItemDaRotina[] {
  const semComentarios = texto.replace(/<!--[\s\S]*?-->/g, '')
  const itens: ItemDaRotina[] = []
  const vistos = new Set<string>()

  // O título mais recente que fala de frequência vale para os itens abaixo dele.
  let atual: Pick<ItemDaRotina, 'frequencia' | 'diasDaSemana' | 'diaDoMes'> = {
    frequencia: 'diaria',
    diasDaSemana: [],
    diaDoMes: 1
  }

  for (const linha of semComentarios.split(/\r?\n/)) {
    const titulo = /^\s*#{1,6}\s+(.*?)\s*#*\s*$/.exec(linha)
    if (titulo) {
      const t = simplificar(titulo[1])
      const resto = t.replace(/^[a-z]+/, '')
      if (t.startsWith('diari')) {
        atual = { frequencia: 'diaria', diasDaSemana: [], diaDoMes: 1 }
      } else if (t.startsWith('seman')) {
        atual = { frequencia: 'semanal', diasDaSemana: lerDiasDaSemana(resto), diaDoMes: 1 }
      } else if (t.startsWith('mensal')) {
        atual = { frequencia: 'mensal', diasDaSemana: [], diaDoMes: lerDiaDoMes(resto) }
      }
      // Qualquer outro título ("# Rotina") não muda a frequência.
      continue
    }

    const m = /^\s*[-*+]\s+(?:\[[ xX]\]\s*)?(\S.*?)\s*$/.exec(linha)
    if (!m) continue
    const { titulo: item, hora } = separarHoraDoItem(m[1])
    // Uma caixa de seleção sem texto ("- [ ]") não é um item.
    if (/^\[[ xX]?\]$/.test(item)) continue
    // Dois itens com o mesmo nome virariam a mesma nota; fica o primeiro.
    const chave = item.toLowerCase()
    if (vistos.has(chave)) continue
    vistos.add(chave)
    itens.push({ texto: item, hora, ...atual })
    if (itens.length >= MAXIMO_DE_ITENS) break
  }
  return itens
}

/** "2026-11-20" como data local. */
function dataDeTexto(texto: string): Date {
  const [ano, mes, dia] = texto.split('-').map(Number)
  return new Date(ano, mes - 1, dia)
}

/** O item vale na data `hoje` (AAAA-MM-DD)? */
export function valeNoDia(item: ItemDaRotina, hoje: string): boolean {
  const data = dataDeTexto(hoje)
  if (item.frequencia === 'diaria') return true
  if (item.frequencia === 'semanal') return item.diasDaSemana.includes(data.getDay())
  const ultimoDoMes = new Date(data.getFullYear(), data.getMonth() + 1, 0).getDate()
  const alvo = item.diaDoMes === 'ultimo' ? ultimoDoMes : Math.min(item.diaDoMes, ultimoDoMes)
  return data.getDate() === alvo
}

export type AcaoDaRotina =
  /** Cria a nota do item em Orbi/Rotinas/ (`arquivo` é o nome simples). */
  | { tipo: 'criar'; item: string; ordem: number; arquivo: string; hora: string | null }
  /** Novo dia em que o item vale: a nota volta a pendente. */
  | { tipo: 'reiniciar'; arquivo: string; ordem: number; hora: string | null }
  | { tipo: 'reordenar'; arquivo: string; ordem: number }
  /** A hora do item mudou no Rotina.md (ou apareceu, ou sumiu). */
  | { tipo: 'hora'; arquivo: string; hora: string | null }
  /** Nota de rotina que ainda está em Orbi/Tarefas/ (da primeira versão): vai para Orbi/Rotinas/. */
  | { tipo: 'mover'; arquivo: string }
  /** O item saiu do Rotina.md: a nota perde os campos e fica em Orbi/Tarefas/. */
  | { tipo: 'converter'; arquivo: string }

/** Escolhe um nome de arquivo livre em Rotinas/ para o item. */
function nomeLivre(item: string, usados: Set<string>): string | null {
  const base = nomeDeArquivoSeguro(item)
  if (base === null) return null
  for (let n = 1; n < 100; n++) {
    const candidato = n === 1 ? `${base}.md` : `${base} ${n}.md`
    if (!usados.has(candidato.toLowerCase())) return candidato
  }
  return null
}

/**
 * Decide o que precisa mudar no cofre para a rotina de `hoje`. Não mexe em disco.
 * Rodar duas vezes seguidas dá lista vazia na segunda: já está tudo em dia.
 */
export function planejarRotina(
  itens: ItemDaRotina[],
  tarefas: Tarefa[],
  hoje: string
): AcaoDaRotina[] {
  const acoes: AcaoDaRotina[] = []
  const usados = new Set(
    tarefas.filter((t) => ehDeRotina(t.arquivo)).map((t) => nomeSimples(t.arquivo).toLowerCase())
  )
  const daRotina = tarefas.filter((t) => t.rotina !== null)

  itens.forEach((item, ordem) => {
    const existente = daRotina.find(
      (t) => t.rotina?.item.toLowerCase() === item.texto.toLowerCase()
    )

    if (existente && !ehDeRotina(existente.arquivo)) {
      // Veio da primeira versão (em Tarefas/). Primeiro muda de pasta; o resto fica para a próxima rodada.
      acoes.push({ tipo: 'mover', arquivo: existente.arquivo })
      return
    }
    if (!valeNoDia(item, hoje)) return // fora do dia: a nota fica como está, e fora da fila

    if (!existente) {
      const arquivo = nomeLivre(item.texto, usados)
      if (arquivo === null) return
      usados.add(arquivo.toLowerCase())
      acoes.push({ tipo: 'criar', item: item.texto, ordem, arquivo, hora: item.hora })
    } else if (existente.rotina?.data !== hoje) {
      acoes.push({ tipo: 'reiniciar', arquivo: existente.arquivo, ordem, hora: item.hora })
    } else if (existente.rotina.ordem !== ordem) {
      acoes.push({ tipo: 'reordenar', arquivo: existente.arquivo, ordem })
    } else if ((existente.rotina.hora ?? null) !== item.hora) {
      acoes.push({ tipo: 'hora', arquivo: existente.arquivo, hora: item.hora })
    }
  })

  // Item que saiu do Rotina.md: a nota continua existindo, mas como tarefa comum.
  const chaves = new Set(itens.map((i) => i.texto.toLowerCase()))
  for (const t of daRotina) {
    if (t.rotina && !chaves.has(t.rotina.item.toLowerCase())) {
      acoes.push({ tipo: 'converter', arquivo: t.arquivo })
    }
  }
  return acoes
}

export interface ResultadoDaRotina {
  criadas: number
  reiniciadas: number
  movidas: number
  convertidas: number
}

export function lerRotinaDoCofre(pastaDoCofre: string): ItemDaRotina[] {
  const arquivo = join(pastaDoCofre, NOME_DA_PASTA, ARQUIVO_DA_ROTINA)
  if (!existsSync(arquivo)) return []
  try {
    return lerItensDaRotina(readFileSync(arquivo, 'utf8'))
  } catch {
    return []
  }
}

/** Há algo a fazer na rotina de hoje? (barato; serve para decidir se vale fazer backup antes de gravar) */
export function rotinaPrecisaDeTrabalho(
  pastaDoCofre: string,
  hoje: string = dataComTracos(new Date())
): boolean {
  if (!cofreEstaPronto(pastaDoCofre)) return false
  const itens = lerRotinaDoCofre(pastaDoCofre)
  const { tarefas } = lerTarefas(pastaDoCofre)
  return planejarRotina(itens, tarefas, hoje).length > 0
}

function textoDaNovaNota(
  item: string,
  id: string,
  ordem: number,
  hoje: string,
  hora: string | null
): string {
  // JSON.stringify gera um texto entre aspas que o YAML entende, qualquer que seja o item.
  return [
    '---',
    `id: ${id}`,
    'status: pendente',
    'pomodoros: 0',
    `rotina: ${JSON.stringify(item)}`,
    `rotina_data: ${hoje}`,
    `rotina_ordem: ${ordem}`,
    ...(hora ? [`rotina_hora: ${JSON.stringify(hora)}`] : []),
    '---',
    ''
  ].join('\n')
}

/** Muda a nota de pasta (sem sobrescrever: nome ocupado vira "Nome 2"). Devolve o novo `arquivo`. */
function moverNota(pastaDoCofre: string, arquivo: string, paraRotinas: boolean): string | null {
  const origem = caminhoCompleto(pastaDoCofre, arquivo)
  const pasta = pastaDasNotas(pastaDoCofre, paraRotinas)
  mkdirSync(pasta, { recursive: true })
  const nome = nomeSimples(arquivo)
  const base = nome.replace(/\.md$/i, '')
  for (let n = 1; n < 100; n++) {
    const candidato = n === 1 ? nome : `${base} ${n}.md`
    if (existsSync(join(pasta, candidato))) continue
    renameSync(origem, join(pasta, candidato))
    return arquivoNaPasta(candidato, paraRotinas)
  }
  return null
}

/** Aplica a rotina de hoje: cria as notas que faltam, reinicia as de dias anteriores, arruma as pastas. */
export function prepararRotinaDoDia(pastaDoCofre: string, agora = new Date()): ResultadoDaRotina {
  const resultado: ResultadoDaRotina = { criadas: 0, reiniciadas: 0, movidas: 0, convertidas: 0 }
  if (!cofreEstaPronto(pastaDoCofre)) return resultado

  const hoje = dataComTracos(agora)
  const itens = lerRotinaDoCofre(pastaDoCofre)

  // Mudar de pasta pode exigir uma segunda rodada (reiniciar a nota que acabou de mudar de lugar).
  for (let rodada = 0; rodada < 3; rodada++) {
    const { tarefas } = lerTarefas(pastaDoCofre)
    const acoes = planejarRotina(itens, tarefas, hoje)
    if (acoes.length === 0) break
    const ids = tarefas.map((t) => t.id)

    for (const acao of acoes) {
      try {
        if (acao.tipo === 'criar') {
          const id = proximoId(ids, agora)
          ids.push(id)
          mkdirSync(pastaDasNotas(pastaDoCofre, true), { recursive: true })
          // 'wx': nunca sobrescreve uma nota que apareça nesse meio tempo.
          writeFileSync(
            join(pastaDasNotas(pastaDoCofre, true), acao.arquivo),
            textoDaNovaNota(acao.item, id, acao.ordem, hoje, acao.hora),
            { encoding: 'utf8', flag: 'wx' }
          )
          resultado.criadas++
        } else if (acao.tipo === 'reiniciar') {
          const r = atualizarNota(
            pastaDoCofre,
            acao.arquivo,
            (original, id) => ({
              texto: definirCamposNoTexto(
                original,
                [
                  ['status', 'pendente'],
                  ['pomodoros', '0'],
                  ['concluida_em', null],
                  ['adiada_ate', null],
                  ['rotina_data', hoje],
                  ['rotina_ordem', String(acao.ordem)],
                  ['rotina_hora', acao.hora === null ? null : JSON.stringify(acao.hora)]
                ],
                id
              ).texto,
              valor: true
            }),
            agora
          )
          if (r.ok) resultado.reiniciadas++
        } else if (acao.tipo === 'reordenar') {
          atualizarNota(
            pastaDoCofre,
            acao.arquivo,
            (original, id) => ({
              texto: definirCamposNoTexto(original, [['rotina_ordem', String(acao.ordem)]], id)
                .texto,
              valor: true
            }),
            agora
          )
        } else if (acao.tipo === 'hora') {
          atualizarNota(
            pastaDoCofre,
            acao.arquivo,
            (original, id) => ({
              texto: definirCamposNoTexto(
                original,
                [['rotina_hora', acao.hora === null ? null : JSON.stringify(acao.hora)]],
                id
              ).texto,
              valor: true
            }),
            agora
          )
        } else if (acao.tipo === 'mover') {
          if (moverNota(pastaDoCofre, acao.arquivo, true) !== null) resultado.movidas++
        } else {
          const r = atualizarNota(
            pastaDoCofre,
            acao.arquivo,
            (original, id) => ({
              texto: definirCamposNoTexto(
                original,
                [
                  ['rotina', null],
                  ['rotina_data', null],
                  ['rotina_ordem', null],
                  ['rotina_hora', null]
                ],
                id
              ).texto,
              valor: true
            }),
            agora
          )
          if (r.ok) {
            if (ehDeRotina(acao.arquivo)) moverNota(pastaDoCofre, acao.arquivo, false)
            resultado.convertidas++
          }
        }
      } catch {
        // Uma nota com problema não impede as outras: o próximo pedido tenta de novo.
      }
    }
    if (!acoes.some((a) => a.tipo === 'mover')) break
  }
  return resultado
}
