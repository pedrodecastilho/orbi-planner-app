// Capturar uma tarefa: cria a nota em Orbi/Tarefas/. É a primeira vez que o Orbi GRAVA tarefas.
//
// Regras:
//  - O título vira o nome do arquivo, então é limpo dos caracteres que o Windows e o Obsidian
//    não aceitam em nomes.
//  - Nunca sobrescreve: se já existe uma nota com esse nome, a nova ganha " 2", " 3"...
//  - Cada tarefa recebe um `id` (t-AAAAMMDD-001...). Renomear o arquivo no Obsidian não
//    muda o id, então o Orbi não perde a tarefa.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  estimativaValida,
  type DadosDoChamado,
  type Prioridade,
  type Tarefa
} from '../../shared/tipos'
import { arquivoDeChamado, pastaDosChamados } from './caminhos'
import { linhasDoChamado } from './chamados'
import { dataCompacta, dataEHora } from './datas'
import { NOME_DA_PASTA, cofreEstaPronto } from './estrutura'
import { nomeDeProjetoValido, valorDoCampoProjeto } from './projetos'
import { PASTA_DE_TAREFAS, lerTarefas, lerTarefaDoTexto } from './tarefas'

export const TAMANHO_MAXIMO_DO_TITULO = 100

export interface NovaTarefa {
  titulo: string
  prioridade?: Prioridade | null
  /** Data limite, AAAA-MM-DD. */
  prazo?: string | null
  /** Estimativa em pomodoros (1 a 99). */
  estimativa?: number | null
  /** Nome de um projeto (vira `projeto: "[[Nome]]"`). */
  projeto?: string | null
  /** Se vier, a nota é um chamado AMS e vai para Orbi/AMS/Chamados/ (sem `abertoEm`, vale agora). */
  chamado?: DadosDoChamado
  /** Se vier, a nota é atividade de um chamado: o título da nota do chamado e a posição dela. */
  atividade?: { chamado: string; ordem: number }
}

const NOMES_RESERVADOS = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/**
 * Transforma o título digitado num nome de arquivo (sem a extensão). Devolve null se não sobrar nada.
 * Tira o que o Windows proíbe (\ / : * ? " < > |) e o que quebra links no Obsidian (# ^ [ ]).
 */
export function nomeDeArquivoSeguro(titulo: string): string | null {
  const proibidos = new Set(['\\', '/', ':', '*', '?', '"', '<', '>', '|', '#', '^', '[', ']'])
  let nome = [...titulo]
    .map((c) => (c.charCodeAt(0) < 32 || proibidos.has(c) ? ' ' : c))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  // O Windows não aceita nome terminado em ponto ou espaço; e ponto no começo esconde o arquivo.
  nome = nome
    .replace(/^\.+/, '')
    .slice(0, TAMANHO_MAXIMO_DO_TITULO)
    .replace(/[. ]+$/, '')
    .trim()
  if (nome === '') return null
  if (NOMES_RESERVADOS.test(nome)) nome = `${nome} (tarefa)`
  return nome
}

/** Próximo id do dia: t-20261119-001, depois -002... considerando os ids que já existem. */
export function proximoId(idsExistentes: Array<string | null>, quando: Date): string {
  const prefixo = `t-${dataCompacta(quando)}-`
  let maior = 0
  for (const id of idsExistentes) {
    if (id?.startsWith(prefixo)) {
      const n = Number(id.slice(prefixo.length))
      if (Number.isInteger(n) && n > maior) maior = n
    }
  }
  return `${prefixo}${String(maior + 1).padStart(3, '0')}`
}

/** O texto da nota nova. Só campos conhecidos; nada digitado pelo usuário entra no frontmatter. */
export function montarNota(id: string, nova: NovaTarefa): string {
  const linhas = ['---', `id: ${id}`, 'status: pendente']
  if (nova.prioridade) linhas.push(`prioridade: ${nova.prioridade}`)
  if (nova.prazo) linhas.push(`prazo: ${nova.prazo}`)
  if (estimativaValida(nova.estimativa)) linhas.push(`estimativa: ${nova.estimativa}`)
  if (nova.projeto && nomeDeProjetoValido(nova.projeto)) {
    linhas.push(`projeto: ${valorDoCampoProjeto(nova.projeto)}`)
  }
  linhas.push('pomodoros: 0')
  if (nova.chamado) linhas.push(...linhasDoChamado(nova.chamado))
  if (nova.atividade) {
    linhas.push(
      `chamado: ${JSON.stringify(`[[${nova.atividade.chamado}]]`)}`,
      `chamado_ordem: ${nova.atividade.ordem}`
    )
  }
  linhas.push('---', '')
  return linhas.join('\n')
}

/** Cria a nota da tarefa. Lança erro com mensagem pronta para mostrar se não der. */
export function criarTarefa(pastaDoCofre: string, nova: NovaTarefa, agora = new Date()): Tarefa {
  const nome = nomeDeArquivoSeguro(nova.titulo)
  if (nome === null) throw new Error('Escreva algo para capturar.')
  if (!cofreEstaPronto(pastaDoCofre)) throw new Error('Não encontrei a pasta Orbi no cofre.')

  const pasta = nova.chamado
    ? pastaDosChamados(pastaDoCofre)
    : join(pastaDoCofre, NOME_DA_PASTA, PASTA_DE_TAREFAS)
  mkdirSync(pasta, { recursive: true })

  const id = proximoId(
    lerTarefas(pastaDoCofre).tarefas.map((t) => t.id),
    agora
  )
  // Um chamado sem data de abertura foi aberto agora.
  const chamado = nova.chamado && {
    ...nova.chamado,
    abertoEm: nova.chamado.abertoEm ?? dataEHora(agora)
  }
  const texto = montarNota(id, { ...nova, chamado })

  // Se o nome já existe, tenta "Nome 2", "Nome 3"... A flag 'wx' falha se o arquivo existir,
  // então nunca sobrescrevemos, nem se o Obsidian criar o mesmo nome no mesmo instante.
  for (let tentativa = 1; tentativa < 1000; tentativa++) {
    const arquivo = tentativa === 1 ? `${nome}.md` : `${nome} ${tentativa}.md`
    if (existsSync(join(pasta, arquivo))) continue
    try {
      writeFileSync(join(pasta, arquivo), texto, { encoding: 'utf8', flag: 'wx' })
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code === 'EEXIST') continue
      throw new Error('Não consegui gravar a tarefa no cofre.', { cause: erro })
    }
    const lida = lerTarefaDoTexto(nova.chamado ? arquivoDeChamado(arquivo) : arquivo, texto)
    if ('tarefa' in lida) return lida.tarefa
    throw new Error('Não consegui ler a tarefa que acabei de gravar.')
  }
  throw new Error('Já existem notas demais com esse título.')
}
