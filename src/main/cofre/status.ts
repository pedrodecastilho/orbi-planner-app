// Mudar o `status` de uma tarefa (concluir e desfazer).
//
// Regra de ouro: mexer só no necessário. A nota pode ter anotações, links e campos que o Orbi
// não conhece; tudo isso precisa sair daqui exatamente como entrou. Por isso NÃO reescrevemos
// o frontmatter inteiro: trocamos só a linha `status:` (e, se faltar, acrescentamos `id:`).

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { ResultadoDeStatus, StatusTarefa } from '../../shared/tipos'
import { proximoId } from './captura'
import { definirCamposNoTexto } from './campos'
import { NOME_DA_PASTA, cofreEstaPronto } from './estrutura'
import { PASTA_DE_TAREFAS, lerStatus, lerTarefas } from './tarefas'

export interface TextoAlterado {
  texto: string
  /** O status que a nota tinha antes (pendente se não havia a linha). */
  statusAnterior: StatusTarefa
}

/**
 * Troca o status no texto de uma nota, sem tocar em mais nada.
 * Se `idNovo` for dado e a nota não tiver `id`, acrescenta a linha `id:`.
 * Não mexe em disco (por isso é fácil de testar).
 */
export function alterarStatusNoTexto(
  texto: string,
  novoStatus: StatusTarefa,
  idNovo: string | null = null
): TextoAlterado {
  const { texto: novo, anteriores } = definirCamposNoTexto(texto, [['status', novoStatus]], idNovo)
  const anterior = anteriores['status']
  return { texto: novo, statusAnterior: anterior === null ? 'pendente' : lerStatus(anterior) }
}

/** O nome vem da tela ("de fora"): só aceitamos um nome de arquivo .md simples, sem pastas. */
export function nomeDeNotaValido(arquivo: unknown): arquivo is string {
  return (
    typeof arquivo === 'string' &&
    arquivo.length > 0 &&
    arquivo === basename(arquivo) &&
    arquivo.toLowerCase().endsWith('.md') &&
    !arquivo.includes('..')
  )
}

export type ResultadoDaNota<T> = { ok: true; valor: T } | { ok: false; erro: string }

/**
 * Lê uma nota de Orbi/Tarefas/, deixa `transformar` produzir o texto novo e grava. Lê antes de gravar
 * e confere que ninguém (o Obsidian, por exemplo) mexeu na nota nesse meio tempo: se mexeu, recomeça.
 * `transformar` recebe o texto atual e um id novo para o caso de a nota ainda não ter um.
 */
export function atualizarNota<T>(
  pastaDoCofre: string,
  arquivo: string,
  transformar: (original: string, idNovo: string) => { texto: string; valor: T },
  agora = new Date()
): ResultadoDaNota<T> {
  if (!nomeDeNotaValido(arquivo)) return { ok: false, erro: 'Nome de tarefa inválido.' }
  if (!cofreEstaPronto(pastaDoCofre))
    return { ok: false, erro: 'Não encontrei a pasta Orbi no cofre.' }

  const caminho = join(pastaDoCofre, NOME_DA_PASTA, PASTA_DE_TAREFAS, arquivo)

  for (let tentativa = 0; tentativa < 3; tentativa++) {
    if (!existsSync(caminho)) return { ok: false, erro: 'Esta tarefa não está mais no cofre.' }

    let original: string
    try {
      original = readFileSync(caminho, 'utf8')
    } catch {
      return { ok: false, erro: 'Não consegui ler a tarefa.' }
    }

    const id = proximoId(
      lerTarefas(pastaDoCofre).tarefas.map((t) => t.id),
      agora
    )
    const { texto, valor } = transformar(original, id)

    try {
      if (readFileSync(caminho, 'utf8') !== original) continue
      writeFileSync(caminho, texto, 'utf8')
    } catch {
      return { ok: false, erro: 'Não consegui gravar a tarefa.' }
    }
    return { ok: true, valor }
  }
  return { ok: false, erro: 'A tarefa mudou enquanto eu a salvava. Tente de novo.' }
}

/** Muda o status da nota no disco. */
export function mudarStatusDaTarefa(
  pastaDoCofre: string,
  arquivo: string,
  novoStatus: StatusTarefa,
  agora = new Date()
): ResultadoDeStatus {
  const resultado = atualizarNota(
    pastaDoCofre,
    arquivo,
    (original, id) => {
      const { texto, statusAnterior } = alterarStatusNoTexto(original, novoStatus, id)
      return { texto, valor: statusAnterior }
    },
    agora
  )
  return resultado.ok ? { ok: true, statusAnterior: resultado.valor } : resultado
}
