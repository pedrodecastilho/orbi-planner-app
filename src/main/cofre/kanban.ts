// O que a janela do Kanban mostra: as tarefas do cofre separadas por status.
//
// Colunas: Pendente e Fazendo (na ordem da fila de foco) e Concluída (só as de hoje, a mais recente
// primeiro). Bloqueada e Aguardando não são colunas: vão para a faixa "Arquivadas". Só lê, não grava.

import { readFileSync, statSync } from 'node:fs'
import type { CartaoDoKanban, Kanban, Tarefa } from '../../shared/tipos'
import { caminhoCompleto } from './caminhos'
import { dataComTracos } from './datas'
import { cofreEstaPronto } from './estrutura'
import { diaDoArquivo, lerConcluidaEm } from './resumo'
import { ATENDIMENTO_PADRAO, type Atendimento } from '../../shared/sla'
import { lerTarefas, ordenarFila } from './tarefas'

function cartao(t: Tarefa, hora: string | null = null): CartaoDoKanban {
  return { arquivo: t.arquivo, titulo: t.titulo, projeto: t.projeto, hora }
}

function pastaExiste(caminho: string): boolean {
  try {
    return statSync(caminho).isDirectory()
  } catch {
    return false
  }
}

function kanbanVazio(cofreAcessivel: boolean): Kanban {
  return { cofreAcessivel, pendente: [], fazendo: [], concluida: [], bloqueada: [], aguardando: [] }
}

/** As concluídas de `hoje`, com a hora (vazia se foi concluída fora do Orbi), da mais recente para a mais antiga. */
function concluidasDeHoje(pastaDoCofre: string, tarefas: Tarefa[], hoje: string): CartaoDoKanban[] {
  const achadas: CartaoDoKanban[] = []
  for (const t of tarefas) {
    if (t.status !== 'concluida') continue
    const caminho = caminhoCompleto(pastaDoCofre, t.arquivo)
    let quando: string | null
    try {
      quando = lerConcluidaEm(readFileSync(caminho, 'utf8'))
    } catch {
      continue
    }
    if (quando !== null) {
      if (quando.startsWith(hoje)) achadas.push(cartao(t, quando.slice(11)))
    } else if (diaDoArquivo(caminho) === hoje) {
      achadas.push(cartao(t))
    }
  }
  // Sem hora (concluída no Obsidian) vai para o fim.
  return achadas.sort(
    (a, b) =>
      Number(a.hora === null) - Number(b.hora === null) ||
      (b.hora ?? '').localeCompare(a.hora ?? '') ||
      a.titulo.localeCompare(b.titulo, 'pt-BR')
  )
}

function porTitulo(tarefas: Tarefa[]): CartaoDoKanban[] {
  return tarefas.map((t) => cartao(t)).sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'))
}

/** Lê o cofre e monta o Kanban de `hoje` (AAAA-MM-DD). */
export function lerKanban(
  pastaDoCofre: string,
  hoje: string = dataComTracos(new Date()),
  atendimento: Atendimento = ATENDIMENTO_PADRAO
): Kanban {
  if (!pastaExiste(pastaDoCofre) || !cofreEstaPronto(pastaDoCofre)) return kanbanVazio(false)
  // Nota de rotina que não vale hoje não entra, como na fila de foco.
  const tarefas = lerTarefas(pastaDoCofre).tarefas.filter(
    (t) => !t.rotina || t.rotina.data === hoje
  )
  const fila = ordenarFila(tarefas, atendimento)
  return {
    cofreAcessivel: true,
    pendente: fila.filter((t) => t.status === 'pendente').map((t) => cartao(t)),
    fazendo: fila.filter((t) => t.status === 'fazendo').map((t) => cartao(t)),
    concluida: concluidasDeHoje(pastaDoCofre, tarefas, hoje),
    bloqueada: porTitulo(tarefas.filter((t) => t.status === 'bloqueada')),
    aguardando: porTitulo(tarefas.filter((t) => t.status === 'aguardando'))
  }
}
