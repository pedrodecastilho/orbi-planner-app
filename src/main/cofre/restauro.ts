// Restaurar uma tarefa que foi apagada fora do Orbi (no Obsidian, no Explorador de Arquivos...).
//
// O Orbi só sabe os CAMPOS da tarefa (id, status, prioridade, prazo, projeto, pomodoros), não o
// texto das anotações. Então a nota volta com os campos e sem as anotações. Se o texto era
// importante, o lugar certo para buscá-lo é a Lixeira do Windows, a lixeira do Obsidian ou o backup.
// Nunca sobrescreve: se já existe uma nota com esse nome, nada é gravado.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { estimativaValida, type Tarefa } from '../../shared/tipos'
import { caminhoCompleto, ehDeRotina, nomeDeNotaValido, pastaDasNotas } from './caminhos'
import { cofreEstaPronto } from './estrutura'
import { dataValida } from './edicao'

const STATUS = ['pendente', 'fazendo', 'concluida', 'bloqueada', 'aguardando']
const PRIORIDADES = ['alta', 'media', 'baixa']

function textoOuNull(valor: unknown): boolean {
  return valor === null || typeof valor === 'string'
}

/** O que a tela manda é "de fora": confere que é mesmo uma tarefa antes de usá-la. */
export function ehTarefa(valor: unknown): valor is Tarefa {
  if (!valor || typeof valor !== 'object') return false
  const t = valor as Record<string, unknown>
  return (
    nomeDeNotaValido(t['arquivo']) &&
    typeof t['titulo'] === 'string' &&
    textoOuNull(t['id']) &&
    typeof t['status'] === 'string' &&
    STATUS.includes(t['status']) &&
    (t['prioridade'] === null ||
      (typeof t['prioridade'] === 'string' && PRIORIDADES.includes(t['prioridade']))) &&
    (t['prazo'] === null || dataValida(t['prazo'])) &&
    (t['adiadaAte'] === null || dataValida(t['adiadaAte'])) &&
    textoOuNull(t['projeto']) &&
    Number.isInteger(t['pomodoros']) &&
    (t['estimativa'] === null || estimativaValida(t['estimativa']))
  )
}

/** O texto da nota restaurada: só os campos conhecidos. */
export function montarNotaRestaurada(t: Tarefa): string {
  const linhas = ['---']
  if (t.id) linhas.push(`id: ${t.id}`)
  linhas.push(`status: ${t.status}`)
  if (t.prioridade) linhas.push(`prioridade: ${t.prioridade}`)
  if (t.prazo) linhas.push(`prazo: ${t.prazo}`)
  if (t.projeto) linhas.push(`projeto: "[[${t.projeto.replace(/["\]]/g, '')}]]"`)
  linhas.push(`pomodoros: ${t.pomodoros}`)
  if (t.estimativa) linhas.push(`estimativa: ${t.estimativa}`)
  if (t.adiadaAte) linhas.push(`adiada_ate: ${t.adiadaAte}`)
  linhas.push('---', '')
  return linhas.join('\n')
}

export type ResultadoDoRestauro = { ok: true } | { ok: false; erro: string }

export function restaurarTarefa(pastaDoCofre: string, tarefa: Tarefa): ResultadoDoRestauro {
  if (!cofreEstaPronto(pastaDoCofre)) {
    return { ok: false, erro: 'Não encontrei a pasta Orbi no cofre.' }
  }
  mkdirSync(pastaDasNotas(pastaDoCofre, ehDeRotina(tarefa.arquivo)), { recursive: true })
  const caminho = caminhoCompleto(pastaDoCofre, tarefa.arquivo)
  if (existsSync(caminho)) return { ok: false, erro: 'Já existe uma nota com esse nome.' }
  try {
    // 'wx' falha se o arquivo existir: segunda proteção contra sobrescrever.
    writeFileSync(caminho, montarNotaRestaurada(tarefa), { encoding: 'utf8', flag: 'wx' })
  } catch {
    return { ok: false, erro: 'Não consegui restaurar a tarefa.' }
  }
  return { ok: true }
}
