// Dividir um chamado em atividades. Cada atividade é uma nota comum em Orbi/Tarefas com
// `chamado: "[[Título do chamado]]"` (link para a nota do chamado) e `chamado_ordem`.
// Só as atividades entram na fila de foco enquanto o chamado as tem (ver tarefas.ts).

import {
  estimativaValida,
  type AtividadesDoChamado,
  type NovaAtividade,
  type ResultadoDeAtividades
} from '../../shared/tipos'
import { ehDeChamado } from './caminhos'
import { criarTarefa, nomeDeArquivoSeguro } from './captura'
import { lerTarefas, vinculosDeChamados } from './tarefas'

export const MAXIMO_DE_ATIVIDADES = 30

/** O chamado (pelo `arquivo`, "Chamados/x.md") e as atividades que ele já tem, ou null se não existe. */
export function lerAtividadesDoChamado(
  pastaDoCofre: string,
  arquivo: string
): AtividadesDoChamado | null {
  if (!ehDeChamado(arquivo)) return null
  const todas = lerTarefas(pastaDoCofre).tarefas
  const chamado = todas.find((t) => t.arquivo === arquivo && t.chamado !== null)
  if (!chamado) return null
  const v = vinculosDeChamados(todas).get(chamado.titulo)
  return { chamado, atividades: v?.atividades ?? [] }
}

/** Confere a lista da tela: devolve a lista limpa ou a mensagem de erro. */
function conferirAtividades(
  lista: unknown
): { ok: true; atividades: NovaAtividade[] } | { ok: false; erro: string } {
  if (!Array.isArray(lista) || lista.length === 0) {
    return { ok: false, erro: 'Escreva ao menos uma atividade.' }
  }
  if (lista.length > MAXIMO_DE_ATIVIDADES) {
    return { ok: false, erro: `No máximo ${MAXIMO_DE_ATIVIDADES} atividades por vez.` }
  }
  const limpas: NovaAtividade[] = []
  for (const item of lista as unknown[]) {
    const a = item as Partial<NovaAtividade> | null
    if (!a || typeof a.titulo !== 'string' || nomeDeArquivoSeguro(a.titulo) === null) {
      return { ok: false, erro: 'Toda atividade precisa de um título.' }
    }
    if (!estimativaValida(a.pomodoros) || a.pomodoros === null) {
      return { ok: false, erro: 'Os pomodoros de cada atividade vão de 1 a 99.' }
    }
    limpas.push({ titulo: a.titulo, pomodoros: a.pomodoros })
  }
  return { ok: true, atividades: limpas }
}

/**
 * Cria uma nota por atividade, na ordem da lista, depois das que o chamado já tem. A atividade herda
 * a prioridade e o projeto do chamado; o título da nota leva o ID do chamado na frente
 * ("INC-4821 Debug"), para o nome não colidir com o de outro chamado.
 */
export function criarAtividades(
  pastaDoCofre: string,
  arquivoDoChamado: string,
  lista: unknown,
  agora = new Date()
): ResultadoDeAtividades {
  const conferida = conferirAtividades(lista)
  if (!conferida.ok) return conferida
  const lido = lerAtividadesDoChamado(pastaDoCofre, arquivoDoChamado)
  if (!lido) return { ok: false, erro: 'Não encontrei esse chamado no cofre.' }
  const { chamado, atividades: existentes } = lido
  if (chamado.status === 'concluida') {
    return { ok: false, erro: 'O chamado está concluído. Reabra-o antes de criar atividades.' }
  }
  const prefixo = chamado.chamado?.id ?? chamado.titulo
  let ordem = existentes.reduce((maior, a) => Math.max(maior, (a.atividade?.ordem ?? 0) + 1), 0)
  let criadas = 0
  try {
    for (const a of conferida.atividades) {
      criarTarefa(
        pastaDoCofre,
        {
          titulo: `${prefixo} ${a.titulo}`,
          prioridade: chamado.prioridade,
          estimativa: a.pomodoros,
          projeto: chamado.projeto,
          atividade: { chamado: chamado.titulo, ordem: ordem++ }
        },
        agora
      )
      criadas++
    }
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : 'Não consegui gravar as atividades.'
    return {
      ok: false,
      erro: criadas > 0 ? `${motivo} (${criadas} atividades já foram criadas.)` : motivo
    }
  }
  return { ok: true, criadas }
}
