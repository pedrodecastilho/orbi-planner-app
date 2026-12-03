// Gerir projetos pela tela de Projetos: criar, renomear, arquivar/restaurar e listar com as tarefas.
// Toda gravação mexe só no necessário: a linha `status:` da nota do projeto, ou a linha `projeto:` das
// tarefas (ver campos.ts). Nunca sobrescreve uma nota existente.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ProjetoComTarefas, ResultadoSimples } from '../../shared/tipos'
import { definirCamposNoTexto } from './campos'
import { cofreEstaPronto } from './estrutura'
import { lerProjetos, nomeDeProjetoValido, pastaDosProjetos, valorDoCampoProjeto } from './projetos'
import { atualizarNota } from './status'
import { lerTarefas } from './tarefas'

/** Cada projeto com suas tarefas por fazer e quantas foram concluídas (para a tela de Projetos). */
export function lerProjetosComTarefas(pastaDoCofre: string): ProjetoComTarefas[] {
  const tarefas = lerTarefas(pastaDoCofre).tarefas
  return lerProjetos(pastaDoCofre).map((projeto) => {
    const dele = tarefas.filter((t) => t.projeto === projeto.nome)
    return {
      ...projeto,
      pendentes: dele
        .filter((t) => t.status !== 'concluida')
        .map((t) => ({ arquivo: t.arquivo, titulo: t.titulo, fazendo: t.status === 'fazendo' })),
      concluidas: dele.filter((t) => t.status === 'concluida').length
    }
  })
}

function caminhoDoProjeto(pastaDoCofre: string, nome: string): string {
  return join(pastaDosProjetos(pastaDoCofre), `${nome}.md`)
}

/** Já existe um projeto com esse nome (sem diferenciar maiúsculas, como o Windows)? */
function existeProjeto(pastaDoCofre: string, nome: string): boolean {
  return lerProjetos(pastaDoCofre).some((p) => p.nome.toLowerCase() === nome.toLowerCase())
}

/** Cria a nota do projeto (`status: ativo`). Nunca sobrescreve. */
export function criarProjeto(pastaDoCofre: string, nome: unknown): ResultadoSimples {
  if (!nomeDeProjetoValido(nome)) {
    return {
      ok: false,
      erro: 'Nome inválido: use até 100 letras ou números, sem / \\ : * ? " < > | # ^ [ ].'
    }
  }
  if (!cofreEstaPronto(pastaDoCofre))
    return { ok: false, erro: 'Não encontrei a pasta Orbi no cofre.' }
  if (existeProjeto(pastaDoCofre, nome))
    return { ok: false, erro: 'Já existe um projeto com esse nome.' }
  try {
    mkdirSync(pastaDosProjetos(pastaDoCofre), { recursive: true })
    writeFileSync(caminhoDoProjeto(pastaDoCofre, nome), '---\nstatus: ativo\n---\n', {
      encoding: 'utf8',
      flag: 'wx'
    })
  } catch {
    return { ok: false, erro: 'Não consegui criar o projeto.' }
  }
  return { ok: true }
}

/** Arquiva ou restaura: troca só a linha `status:` da nota do projeto. */
export function mudarStatusDoProjeto(
  pastaDoCofre: string,
  nome: unknown,
  status: unknown
): ResultadoSimples {
  if (!nomeDeProjetoValido(nome) || (status !== 'ativo' && status !== 'arquivado')) {
    return { ok: false, erro: 'Pedido inválido.' }
  }
  const caminho = caminhoDoProjeto(pastaDoCofre, nome)
  if (!existsSync(caminho)) return { ok: false, erro: 'Este projeto não está mais no cofre.' }
  try {
    const original = readFileSync(caminho, 'utf8')
    const { texto } = definirCamposNoTexto(original, [['status', status]])
    if (readFileSync(caminho, 'utf8') !== original) {
      return { ok: false, erro: 'O projeto mudou enquanto eu o salvava. Tente de novo.' }
    }
    writeFileSync(caminho, texto, 'utf8')
  } catch {
    return { ok: false, erro: 'Não consegui gravar o projeto.' }
  }
  return { ok: true }
}

/**
 * Renomeia a nota do projeto e aponta para o nome novo as tarefas que o usavam (só a linha `projeto:`
 * de cada uma). Se alguma tarefa não puder ser atualizada, o aviso diz quantas.
 */
export function renomearProjeto(
  pastaDoCofre: string,
  antigo: unknown,
  novo: unknown,
  agora = new Date()
): ResultadoSimples {
  if (!nomeDeProjetoValido(antigo)) return { ok: false, erro: 'Pedido inválido.' }
  if (!nomeDeProjetoValido(novo)) {
    return {
      ok: false,
      erro: 'Nome inválido: use até 100 letras ou números, sem / \\ : * ? " < > | # ^ [ ].'
    }
  }
  if (antigo === novo) return { ok: true }
  if (!existsSync(caminhoDoProjeto(pastaDoCofre, antigo))) {
    return { ok: false, erro: 'Este projeto não está mais no cofre.' }
  }
  // Só trocar maiúsculas por minúsculas não é conflito: é o mesmo arquivo.
  if (antigo.toLowerCase() !== novo.toLowerCase() && existeProjeto(pastaDoCofre, novo)) {
    return { ok: false, erro: 'Já existe um projeto com esse nome.' }
  }
  try {
    renameSync(caminhoDoProjeto(pastaDoCofre, antigo), caminhoDoProjeto(pastaDoCofre, novo))
  } catch {
    return { ok: false, erro: 'Não consegui renomear o projeto.' }
  }

  let falhas = 0
  for (const tarefa of lerTarefas(pastaDoCofre).tarefas.filter((t) => t.projeto === antigo)) {
    const r = atualizarNota(
      pastaDoCofre,
      tarefa.arquivo,
      (original, id) => {
        const { texto } = definirCamposNoTexto(
          original,
          [['projeto', valorDoCampoProjeto(novo)]],
          id
        )
        return { texto, valor: null }
      },
      agora
    )
    if (!r.ok) falhas++
  }
  return falhas === 0
    ? { ok: true }
    : {
        ok: false,
        erro: `Renomeei o projeto, mas ${falhas} tarefa(s) ainda apontam para o nome antigo.`
      }
}
