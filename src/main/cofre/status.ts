// Mudar o `status` de uma tarefa (concluir e desfazer).
//
// Regra de ouro: mexer só no necessário. A nota pode ter anotações, links e campos que o Orbi
// não conhece; tudo isso precisa sair daqui exatamente como entrou. Por isso NÃO reescrevemos
// o frontmatter inteiro: trocamos só a linha `status:` (e, se faltar, acrescentamos `id:`).

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { ResultadoDeStatus, StatusTarefa } from '../../shared/tipos'
import { proximoId } from './captura'
import { NOME_DA_PASTA, cofreEstaPronto } from './estrutura'
import { PASTA_DE_TAREFAS, lerStatus, lerTarefas } from './tarefas'

// Começo, miolo e fim do bloco de frontmatter.
const BLOCO = /^(\uFEFF?---[ \t]*\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/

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
  const eol = texto.includes('\r\n') ? '\r\n' : '\n'
  const bloco = BLOCO.exec(texto)

  // Nota sem frontmatter: cria um, e o texto original continua inteiro logo abaixo.
  if (!bloco) {
    const linhas = ['---']
    if (idNovo) linhas.push(`id: ${idNovo}`)
    linhas.push(`status: ${novoStatus}`, '---', '')
    return { texto: linhas.join(eol) + texto, statusAnterior: 'pendente' }
  }

  const [inteiro, abre, miolo, fecha] = bloco
  let novoMiolo = miolo
  let statusAnterior: StatusTarefa = 'pendente'

  const linhaDeStatus = /^status[ \t]*:[ \t]*(.*)$/m.exec(novoMiolo)
  if (linhaDeStatus) {
    statusAnterior = lerStatus(linhaDeStatus[1].replace(/\r$/, '').replace(/^["']|["']$/g, ''))
    const fim = linhaDeStatus[0].endsWith('\r') ? '\r' : ''
    novoMiolo =
      novoMiolo.slice(0, linhaDeStatus.index) +
      `status: ${novoStatus}${fim}` +
      novoMiolo.slice(linhaDeStatus.index + linhaDeStatus[0].length)
  } else {
    novoMiolo =
      novoMiolo === '' ? `status: ${novoStatus}` : `${novoMiolo}${eol}status: ${novoStatus}`
  }

  if (idNovo && !/^id[ \t]*:[ \t]*\S/m.test(novoMiolo)) {
    novoMiolo = `id: ${idNovo}${eol}${novoMiolo}`
  }

  return {
    texto: abre + novoMiolo + fecha + texto.slice(inteiro.length),
    statusAnterior
  }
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

/** Muda o status da nota no disco. Lê antes de gravar e confere que ninguém mexeu nesse meio tempo. */
export function mudarStatusDaTarefa(
  pastaDoCofre: string,
  arquivo: string,
  novoStatus: StatusTarefa,
  agora = new Date()
): ResultadoDeStatus {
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
    const { texto, statusAnterior } = alterarStatusNoTexto(original, novoStatus, id)

    // Segunda leitura: se o Obsidian alterou a nota agora há pouco, recomeçamos com o texto novo
    // em vez de gravar por cima.
    try {
      if (readFileSync(caminho, 'utf8') !== original) continue
      writeFileSync(caminho, texto, 'utf8')
    } catch {
      return { ok: false, erro: 'Não consegui gravar a tarefa.' }
    }
    return { ok: true, statusAnterior }
  }
  return { ok: false, erro: 'A tarefa mudou enquanto eu a salvava. Tente de novo.' }
}
