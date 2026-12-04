// Mudar o `status` de uma tarefa (concluir e desfazer).
//
// Regra de ouro: mexer só no necessário. A nota pode ter anotações, links e campos que o Orbi
// não conhece; tudo isso precisa sair daqui exatamente como entrou. Por isso NÃO reescrevemos
// o frontmatter inteiro: trocamos só a linha `status:` (e, se faltar, acrescentamos `id:`).

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { ResultadoDeStatus, StatusTarefa } from '../../shared/tipos'
import { proximoId } from './captura'
import { definirCamposNoTexto, type CampoNovo } from './campos'
import { dataEHora } from './datas'
import { caminhoCompleto, nomeDeNotaValido } from './caminhos'
import { cofreEstaPronto } from './estrutura'
import { lerStatus, lerTarefas, vinculosDeChamados } from './tarefas'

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
  idNovo: string | null = null,
  /** Se dado, a nota guarda `concluida_em` ao concluir (e perde o campo ao voltar): o resumo do dia usa. */
  agora: Date | null = null
): TextoAlterado {
  const campos: CampoNovo[] = [['status', novoStatus]]
  if (agora) campos.push(['concluida_em', novoStatus === 'concluida' ? dataEHora(agora) : null])
  const { texto: novo, anteriores } = definirCamposNoTexto(texto, campos, idNovo)
  const anterior = anteriores['status']
  return { texto: novo, statusAnterior: anterior === null ? 'pendente' : lerStatus(anterior) }
}

export { nomeDeNotaValido }

/** Espera um instante (síncrono; só para as tentativas de gravação). */
function esperar(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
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

  const caminho = caminhoCompleto(pastaDoCofre, arquivo)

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
      // O arquivo pode estar preso por um instante (Obsidian, antivírus): tenta de novo, até 3 vezes.
      if (tentativa < 2) {
        esperar(150)
        continue
      }
      return { ok: false, erro: 'Não consegui gravar a tarefa.' }
    }
    return { ok: true, valor }
  }
  return { ok: false, erro: 'A tarefa mudou enquanto eu a salvava. Tente de novo.' }
}

/**
 * Atividade de chamado: concluir a última conclui o chamado (e o SLA para). Desfazer a conclusão de uma
 * atividade reabre o chamado que foi concluído por causa dela (senão a atividade sumiria da fila).
 * Devolve o título do chamado quando ele foi concluído.
 */
function acompanharOChamado(
  pastaDoCofre: string,
  arquivo: string,
  novoStatus: StatusTarefa,
  statusAnterior: StatusTarefa,
  agora: Date
): string | undefined {
  const todas = lerTarefas(pastaDoCofre).tarefas
  const t = todas.find((x) => x.arquivo === arquivo)
  const v = t?.atividade ? vinculosDeChamados(todas).get(t.atividade.chamado) : undefined
  if (!v) return undefined
  if (novoStatus === 'concluida') {
    if (v.chamado.status === 'concluida' || v.atividades.some((a) => a.status !== 'concluida')) {
      return undefined
    }
    const r = atualizarNota(
      pastaDoCofre,
      v.chamado.arquivo,
      (original, id) => ({
        texto: alterarStatusNoTexto(original, 'concluida', id, agora).texto,
        valor: 0
      }),
      agora
    )
    return r.ok ? v.chamado.titulo : undefined
  }
  if (statusAnterior === 'concluida' && v.chamado.status === 'concluida') {
    atualizarNota(
      pastaDoCofre,
      v.chamado.arquivo,
      (original, id) => ({
        texto: alterarStatusNoTexto(original, 'pendente', id, agora).texto,
        valor: 0
      }),
      agora
    )
  }
  return undefined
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
      const { texto, statusAnterior } = alterarStatusNoTexto(original, novoStatus, id, agora)
      return { texto, valor: statusAnterior }
    },
    agora
  )
  if (!resultado.ok) return resultado
  const chamadoConcluido = acompanharOChamado(
    pastaDoCofre,
    arquivo,
    novoStatus,
    resultado.valor,
    agora
  )
  return chamadoConcluido === undefined
    ? { ok: true, statusAnterior: resultado.valor }
    : { ok: true, statusAnterior: resultado.valor, chamadoConcluido }
}
