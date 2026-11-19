// Editar uma tarefa: título, prioridade e prazo; deixar para amanhã; achar a nota para abrir no Obsidian.
//
// O título da tarefa é o nome do arquivo, então mudar o título RENOMEIA a nota. Os links que
// outras notas tenham para ela só são atualizados pelo próprio Obsidian (quando você renomeia lá);
// o campo `id` não muda, então o Orbi continua achando a tarefa.
// Prioridade, prazo e adiamento mexem só na linha do campo (ver campos.ts).

import { existsSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import type { Prioridade, ResultadoDaEdicao, ResultadoDoAdiamento } from '../../shared/tipos'
import { nomeDeArquivoSeguro } from './captura'
import { definirCamposNoTexto } from './campos'
import { NOME_DA_PASTA } from './estrutura'
import { atualizarNota, nomeDeNotaValido } from './status'
import { PASTA_DE_TAREFAS, lerTarefaDoTexto } from './tarefas'

export interface Edicao {
  titulo: string
  prioridade: Prioridade | null
  /** AAAA-MM-DD ou null para tirar o prazo. */
  prazo: string | null
}

/** "2026-11-20" é uma data de verdade? (recusa "2026-13-45" e textos soltos) */
export function dataValida(texto: unknown): texto is string {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false
  const [ano, mes, dia] = texto.split('-').map(Number)
  const data = new Date(ano, mes - 1, dia)
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia
}

function pastaDeTarefas(pastaDoCofre: string): string {
  return join(pastaDoCofre, NOME_DA_PASTA, PASTA_DE_TAREFAS)
}

/** Caminho completo da nota, se o nome for válido e ela existir; senão null. */
export function caminhoDaNota(pastaDoCofre: string, arquivo: unknown): string | null {
  if (!nomeDeNotaValido(arquivo)) return null
  const caminho = join(pastaDeTarefas(pastaDoCofre), arquivo)
  return existsSync(caminho) ? caminho : null
}

/** Aplica a edição: grava prioridade e prazo na nota e, se o título mudou, renomeia o arquivo. */
export function editarTarefa(
  pastaDoCofre: string,
  arquivo: string,
  edicao: Edicao,
  agora = new Date()
): ResultadoDaEdicao {
  if (edicao.prazo !== null && !dataValida(edicao.prazo)) {
    return { ok: false, erro: 'O prazo não é uma data válida.' }
  }
  const nome = nomeDeArquivoSeguro(edicao.titulo)
  if (nome === null) return { ok: false, erro: 'O título não pode ficar vazio.' }

  const novoArquivo = `${nome}.md`
  const mudouODoNome = novoArquivo !== arquivo
  const pasta = pastaDeTarefas(pastaDoCofre)
  // Só trocar maiúsculas por minúsculas ("a.md" para "A.md") não é conflito: é o mesmo arquivo.
  if (
    mudouODoNome &&
    novoArquivo.toLowerCase() !== arquivo.toLowerCase() &&
    existsSync(join(pasta, novoArquivo))
  ) {
    return { ok: false, erro: 'Já existe uma tarefa com esse título.' }
  }

  const resultado = atualizarNota(
    pastaDoCofre,
    arquivo,
    (original, id) => {
      const { texto } = definirCamposNoTexto(
        original,
        [
          ['prioridade', edicao.prioridade],
          ['prazo', edicao.prazo]
        ],
        id
      )
      return { texto, valor: texto }
    },
    agora
  )
  if (!resultado.ok) return resultado

  if (mudouODoNome) {
    try {
      renameSync(join(pasta, arquivo), join(pasta, novoArquivo))
    } catch {
      return { ok: false, erro: 'Salvei as alterações, mas não consegui renomear a tarefa.' }
    }
  }

  const lida = lerTarefaDoTexto(mudouODoNome ? novoArquivo : arquivo, resultado.valor)
  return 'tarefa' in lida
    ? { ok: true, tarefa: lida.tarefa }
    : { ok: false, erro: 'Não consegui ler a tarefa depois de salvar.' }
}

/**
 * "Deixar para amanhã": grava `adiada_ate` (a tarefa sai da fila até essa data). Com `ate` null,
 * tira o campo (usado pelo Desfazer). Devolve o valor que o campo tinha antes.
 */
export function definirAdiamento(
  pastaDoCofre: string,
  arquivo: string,
  ate: string | null,
  agora = new Date()
): ResultadoDoAdiamento {
  if (ate !== null && !dataValida(ate)) return { ok: false, erro: 'A data não é válida.' }
  const resultado = atualizarNota(
    pastaDoCofre,
    arquivo,
    (original, id) => {
      const { texto, anteriores } = definirCamposNoTexto(original, [['adiada_ate', ate]], id)
      const anterior = anteriores['adiada_ate']
      return { texto, valor: anterior === '' ? null : anterior }
    },
    agora
  )
  return resultado.ok ? { ok: true, anterior: resultado.valor ?? null } : resultado
}
