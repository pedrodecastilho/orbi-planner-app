// Editar uma tarefa: título, prioridade e prazo; deixar para amanhã; achar a nota para abrir no Obsidian.
//
// O título da tarefa é o nome do arquivo, então mudar o título RENOMEIA a nota. Os links que
// outras notas tenham para ela só são atualizados pelo próprio Obsidian (quando você renomeia lá);
// o campo `id` não muda, então o Orbi continua achando a tarefa.
// Prioridade, prazo e adiamento mexem só na linha do campo (ver campos.ts).

import { existsSync, renameSync } from 'node:fs'
import {
  estimativaValida,
  type Prioridade,
  type ResultadoDaEdicao,
  type ResultadoDoAdiamento
} from '../../shared/tipos'
import { nomeDeArquivoSeguro } from './captura'
import { definirCamposNoTexto, type CampoNovo } from './campos'
import { arquivoNaPasta, caminhoCompleto, ehDeRotina, nomeDeNotaValido } from './caminhos'
import { nomeDeProjetoValido, valorDoCampoProjeto } from './projetos'
import { atualizarNota } from './status'
import { lerTarefaDoTexto } from './tarefas'

export interface Edicao {
  titulo: string
  prioridade: Prioridade | null
  /** AAAA-MM-DD ou null para tirar o prazo. */
  prazo: string | null
  /** Estimativa em pomodoros (1 a 99) ou null para tirar. */
  estimativa?: number | null
  /** Nome do projeto, null para tirar, ou ausente para não mexer no campo. */
  projeto?: string | null
}

/** "2026-11-20" é uma data de verdade? (recusa "2026-13-45" e textos soltos) */
export function dataValida(texto: unknown): texto is string {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false
  const [ano, mes, dia] = texto.split('-').map(Number)
  const data = new Date(ano, mes - 1, dia)
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia
}

/** Caminho completo da nota, se o nome for válido e ela existir; senão null. */
export function caminhoDaNota(pastaDoCofre: string, arquivo: unknown): string | null {
  if (!nomeDeNotaValido(arquivo)) return null
  const caminho = caminhoCompleto(pastaDoCofre, arquivo)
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
  const estimativa = edicao.estimativa ?? null
  if (estimativa !== null && !estimativaValida(estimativa)) {
    return { ok: false, erro: 'A estimativa deve ser um número de 1 a 99 pomodoros.' }
  }
  if (edicao.projeto && !nomeDeProjetoValido(edicao.projeto)) {
    return { ok: false, erro: 'O nome do projeto não é válido.' }
  }
  const nome = nomeDeArquivoSeguro(edicao.titulo)
  if (nome === null) return { ok: false, erro: 'O título não pode ficar vazio.' }

  // A nota continua na pasta em que está (Tarefas/ ou Rotinas/); só o nome muda.
  const novoArquivo = arquivoNaPasta(`${nome}.md`, ehDeRotina(arquivo))
  const mudouODoNome = novoArquivo !== arquivo
  // Só trocar maiúsculas por minúsculas ("a.md" para "A.md") não é conflito: é o mesmo arquivo.
  if (
    mudouODoNome &&
    novoArquivo.toLowerCase() !== arquivo.toLowerCase() &&
    existsSync(caminhoCompleto(pastaDoCofre, novoArquivo))
  ) {
    return { ok: false, erro: 'Já existe uma tarefa com esse título.' }
  }

  const resultado = atualizarNota(
    pastaDoCofre,
    arquivo,
    (original, id) => {
      const campos: CampoNovo[] = [
        ['prioridade', edicao.prioridade],
        ['prazo', edicao.prazo],
        ['estimativa', estimativa === null ? null : String(estimativa)]
      ]
      // O projeto só é regravado quando a edição mexe nele (senão o link da nota fica como está).
      if (edicao.projeto !== undefined) {
        campos.push(['projeto', edicao.projeto ? valorDoCampoProjeto(edicao.projeto) : null])
      }
      const { texto } = definirCamposNoTexto(original, campos, id)
      return { texto, valor: texto }
    },
    agora
  )
  if (!resultado.ok) return resultado

  if (mudouODoNome) {
    try {
      renameSync(caminhoCompleto(pastaDoCofre, arquivo), caminhoCompleto(pastaDoCofre, novoArquivo))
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
