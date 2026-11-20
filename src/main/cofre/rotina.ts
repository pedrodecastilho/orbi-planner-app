// Rotina do dia: os itens de Orbi/Rotina.md viram tarefas na primeira abertura de cada dia.
//
// Rotina.md é uma lista (`- [ ] Ler e-mails da manhã`, uma por linha). Cada item vira uma nota
// em Orbi/Tarefas/ marcada com os campos:
//   rotina: "Ler e-mails da manhã"   (o item de Rotina.md)
//   rotina_data: 2026-11-20          (o dia em que a nota valeu pela última vez)
//   rotina_ordem: 0                  (a posição do item em Rotina.md)
// Como é uma nota comum, Concluir, Pular e Editar funcionam como em qualquer tarefa.
//
// No dia seguinte a MESMA nota é reaproveitada: volta para pendente, sem adiamento e com os
// pomodoros zerados. (O que aconteceu em cada dia fica no Diário, fatia 6.)
// Se o item some do Rotina.md, a nota vira uma tarefa comum (perde os campos rotina*).

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Tarefa } from '../../shared/tipos'
import { nomeDeArquivoSeguro, proximoId } from './captura'
import { definirCamposNoTexto } from './campos'
import { dataComTracos } from './datas'
import { NOME_DA_PASTA, cofreEstaPronto } from './estrutura'
import { atualizarNota } from './status'
import { PASTA_DE_TAREFAS, lerTarefas } from './tarefas'

export const ARQUIVO_DA_ROTINA = 'Rotina.md'
const MAXIMO_DE_ITENS = 50

/** Os itens do texto de um Rotina.md, na ordem. Ignora títulos, comentários HTML e linhas soltas. */
export function lerItensDaRotina(texto: string): string[] {
  const semComentarios = texto.replace(/<!--[\s\S]*?-->/g, '')
  const itens: string[] = []
  const vistos = new Set<string>()
  for (const linha of semComentarios.split(/\r?\n/)) {
    const m = /^\s*[-*+]\s+(?:\[[ xX]\]\s*)?(\S.*?)\s*$/.exec(linha)
    if (!m) continue
    const item = m[1]
    // Uma caixa de seleção sem texto ("- [ ]") não é um item.
    if (/^\[[ xX]?\]$/.test(item)) continue
    // Dois itens com o mesmo nome virariam a mesma nota; fica o primeiro.
    const chave = item.toLowerCase()
    if (vistos.has(chave)) continue
    vistos.add(chave)
    itens.push(item)
    if (itens.length >= MAXIMO_DE_ITENS) break
  }
  return itens
}

export type AcaoDaRotina =
  | { tipo: 'criar'; item: string; ordem: number; arquivo: string }
  | { tipo: 'reiniciar'; arquivo: string; item: string; ordem: number }
  | { tipo: 'reordenar'; arquivo: string; ordem: number }
  | { tipo: 'converter'; arquivo: string }

/** Escolhe um nome de arquivo livre para o item (sem acento problemático, sem colidir com outra nota). */
function nomeLivre(item: string, usados: Set<string>): string | null {
  const base = nomeDeArquivoSeguro(item)
  if (base === null) return null
  for (const candidato of [`${base}.md`, `${base} (rotina).md`]) {
    if (!usados.has(candidato.toLowerCase())) return candidato
  }
  for (let n = 2; n < 100; n++) {
    const candidato = `${base} (rotina ${n}).md`
    if (!usados.has(candidato.toLowerCase())) return candidato
  }
  return null
}

/**
 * Decide o que precisa mudar no cofre para a rotina de `hoje`. Não mexe em disco.
 * Rodar duas vezes seguidas dá lista vazia na segunda: já está tudo em dia.
 */
export function planejarRotina(itens: string[], tarefas: Tarefa[], hoje: string): AcaoDaRotina[] {
  const acoes: AcaoDaRotina[] = []
  const usados = new Set(tarefas.map((t) => t.arquivo.toLowerCase()))
  const daRotina = tarefas.filter((t) => t.rotina !== null)

  itens.forEach((item, ordem) => {
    const existente = daRotina.find((t) => t.rotina?.item.toLowerCase() === item.toLowerCase())
    if (!existente) {
      const arquivo = nomeLivre(item, usados)
      if (arquivo === null) return
      usados.add(arquivo.toLowerCase())
      acoes.push({ tipo: 'criar', item, ordem, arquivo })
    } else if (existente.rotina?.data !== hoje) {
      acoes.push({ tipo: 'reiniciar', arquivo: existente.arquivo, item, ordem })
    } else if (existente.rotina.ordem !== ordem) {
      acoes.push({ tipo: 'reordenar', arquivo: existente.arquivo, ordem })
    }
  })

  // Item que saiu do Rotina.md: a nota continua existindo, mas como tarefa comum.
  const chaves = new Set(itens.map((i) => i.toLowerCase()))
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
  convertidas: number
}

export function lerRotinaDoCofre(pastaDoCofre: string): string[] {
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

function textoDaNovaNota(item: string, id: string, ordem: number, hoje: string): string {
  // JSON.stringify gera um texto entre aspas que o YAML entende, qualquer que seja o item.
  return [
    '---',
    `id: ${id}`,
    'status: pendente',
    'pomodoros: 0',
    `rotina: ${JSON.stringify(item)}`,
    `rotina_data: ${hoje}`,
    `rotina_ordem: ${ordem}`,
    '---',
    ''
  ].join('\n')
}

/** Aplica a rotina de hoje: cria as notas que faltam, reinicia as de ontem e solta as que saíram. */
export function prepararRotinaDoDia(pastaDoCofre: string, agora = new Date()): ResultadoDaRotina {
  const resultado: ResultadoDaRotina = { criadas: 0, reiniciadas: 0, convertidas: 0 }
  if (!cofreEstaPronto(pastaDoCofre)) return resultado

  const hoje = dataComTracos(agora)
  const itens = lerRotinaDoCofre(pastaDoCofre)
  const { tarefas } = lerTarefas(pastaDoCofre)
  const acoes = planejarRotina(itens, tarefas, hoje)
  const pasta = join(pastaDoCofre, NOME_DA_PASTA, PASTA_DE_TAREFAS)
  const ids = tarefas.map((t) => t.id)

  for (const acao of acoes) {
    try {
      if (acao.tipo === 'criar') {
        const id = proximoId(ids, agora)
        ids.push(id)
        // 'wx': nunca sobrescreve uma nota que apareça nesse meio tempo.
        writeFileSync(join(pasta, acao.arquivo), textoDaNovaNota(acao.item, id, acao.ordem, hoje), {
          encoding: 'utf8',
          flag: 'wx'
        })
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
                ['adiada_ate', null],
                ['rotina_data', hoje],
                ['rotina_ordem', String(acao.ordem)]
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
            texto: definirCamposNoTexto(original, [['rotina_ordem', String(acao.ordem)]], id).texto,
            valor: true
          }),
          agora
        )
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
                ['rotina_ordem', null]
              ],
              id
            ).texto,
            valor: true
          }),
          agora
        )
        if (r.ok) resultado.convertidas++
      }
    } catch {
      // Uma nota com problema não impede as outras: o próximo pedido tenta de novo.
    }
  }
  return resultado
}
