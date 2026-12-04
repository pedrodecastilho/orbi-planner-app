// Ler as tarefas do cofre. Cada tarefa é uma nota em Orbi/Tarefas/ com frontmatter:
//
//   ---
//   id: t-20261117-001
//   status: fazendo          (pendente | fazendo | concluida | bloqueada | aguardando)
//   prioridade: alta         (alta | media | baixa)
//   prazo: 2026-11-18
//   projeto: "[[AMS Cliente X]]"
//   pomodoros: 2
//   ---
//   Anotações livres...
//
// Aqui só LEMOS. Quem grava (concluir, editar) chega nas fatias seguintes.
// Somos tolerantes: o arquivo pode ter sido editado à mão no Obsidian, então um campo
// ausente ou escrito de outro jeito vira um valor padrão em vez de um erro.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import {
  estimativaValida,
  type DadosDoChamado,
  type FilaDeFoco,
  type ItemDaRotinaDoDia,
  type Mudanca,
  type Prioridade,
  type StatusTarefa,
  type Tarefa
} from '../../shared/tipos'
import {
  ATENDIMENTO_PADRAO,
  lerDataEHora,
  vencimentoDoSla,
  type Atendimento
} from '../../shared/sla'
import { horaDosMinutos, minutosDaHora } from '../../shared/configuracoes'
import { dataComTracos, dataEHora } from './datas'
import {
  PASTA_DE_TAREFAS,
  arquivoDeChamado,
  arquivoNaPasta,
  ehDeChamado,
  nomeSimples,
  pastaDasNotas,
  pastaDosChamados
} from './caminhos'
import { cofreEstaPronto } from './estrutura'

export { PASTA_DE_TAREFAS }

/** Minúsculas e sem acento, para aceitar "Média", "media" e "MEDIA" do mesmo jeito. */
export function simplificar(valor: unknown): string {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
}

export function lerStatus(valor: unknown): StatusTarefa {
  const s = simplificar(valor)
  if (['concluida', 'concluido', 'feita', 'feito', 'done'].includes(s)) return 'concluida'
  if (['fazendo', 'em andamento', 'andamento'].includes(s)) return 'fazendo'
  if (['bloqueada', 'bloqueado'].includes(s)) return 'bloqueada'
  if (['aguardando', 'em espera'].includes(s)) return 'aguardando'
  return 'pendente'
}

export function lerPrioridade(valor: unknown): Prioridade | null {
  const s = simplificar(valor)
  if (s === 'alta') return 'alta'
  if (s === 'media') return 'media'
  if (s === 'baixa') return 'baixa'
  return null
}

/** Aceita "2026-11-18" (ou uma data vinda do YAML) e devolve AAAA-MM-DD; senão null. */
export function lerPrazo(valor: unknown): string | null {
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    return valor.toISOString().slice(0, 10)
  }
  const texto = String(valor ?? '').trim()
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

/** "[[AMS Cliente X]]" vira "AMS Cliente X"; "[[Pasta/Nota|apelido]]" vira "apelido". */
export function lerProjeto(valor: unknown): string | null {
  const texto = String(valor ?? '').trim()
  if (texto === '') return null
  const link = /^\[\[([^\]]+)\]\]$/.exec(texto)
  if (!link) return texto
  const [alvo, apelido] = link[1].split('|')
  return (apelido ?? alvo.split('/').pop() ?? alvo).trim() || null
}

/** Separa o bloco entre `---` do começo da nota. Devolve null se a nota não tem frontmatter. */
export function separarFrontmatter(texto: string): string | null {
  const m = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(texto)
  return m ? m[1] : null
}

export type ResultadoDaLeitura = { tarefa: Tarefa } | { erro: string }

/** Transforma o texto de uma nota numa tarefa. Não toca em disco. */
export function lerTarefaDoTexto(arquivo: string, texto: string): ResultadoDaLeitura {
  const bloco = separarFrontmatter(texto)
  let campos: Record<string, unknown> = {}
  if (bloco !== null) {
    try {
      const lido: unknown = parse(bloco)
      if (lido && typeof lido === 'object' && !Array.isArray(lido)) {
        campos = lido as Record<string, unknown>
      }
    } catch {
      return { erro: 'frontmatter inválido' }
    }
  }
  const pomodoros = Number(campos['pomodoros'])
  const estimativa = Number(campos['estimativa'])
  return {
    tarefa: {
      id: typeof campos['id'] === 'string' && campos['id'] !== '' ? campos['id'] : null,
      titulo: nomeSimples(arquivo).replace(/\.md$/i, ''),
      arquivo,
      status: lerStatus(campos['status']),
      prioridade: lerPrioridade(campos['prioridade']),
      prazo: lerPrazo(campos['prazo']),
      projeto: lerProjeto(campos['projeto']),
      pomodoros: Number.isInteger(pomodoros) && pomodoros > 0 ? pomodoros : 0,
      estimativa: estimativaValida(estimativa) ? estimativa : null,
      adiadaAte: lerPrazo(campos['adiada_ate']),
      rotina: lerRotinaDaNota(campos),
      chamado: ehDeChamado(arquivo) ? lerChamadoDaNota(campos) : null,
      atividade: ehDeChamado(arquivo) ? null : lerAtividadeDaNota(campos)
    }
  }
}

/** "09:00" (ou 9:00) vira "09:00"; qualquer outra coisa, null. */
function lerHoraDaRotina(valor: unknown): string | null {
  const minutos = minutosDaHora(typeof valor === 'string' ? valor : null)
  return minutos === null ? null : horaDosMinutos(minutos)
}

/** Os campos `rotina`, `rotina_data` e `rotina_ordem` marcam a nota como item da rotina do dia. */
function lerRotinaDaNota(campos: Record<string, unknown>): Tarefa['rotina'] {
  const item = typeof campos['rotina'] === 'string' ? campos['rotina'].trim() : ''
  if (item === '') return null
  const ordem = Number(campos['rotina_ordem'])
  return {
    item,
    data: lerPrazo(campos['rotina_data']),
    ordem: Number.isInteger(ordem) && ordem >= 0 ? ordem : null,
    hora: lerHoraDaRotina(campos['rotina_hora'])
  }
}

/**
 * Uma atividade de chamado é uma tarefa comum com `chamado: "[[Título do chamado]]"` (o link para a nota
 * do chamado) e `chamado_ordem`. Sem o link, a nota é tarefa comum.
 */
function lerAtividadeDaNota(campos: Record<string, unknown>): Tarefa['atividade'] {
  const valor = campos['chamado']
  if (typeof valor !== 'string') return null
  const chamado = lerProjeto(valor)
  if (chamado === null) return null
  const ordem = Number(campos['chamado_ordem'])
  return { chamado, ordem: Number.isInteger(ordem) && ordem >= 0 ? ordem : 0 }
}

/** Status que não entram na fila de foco. */
const FORA_DA_FILA: StatusTarefa[] = ['concluida', 'bloqueada', 'aguardando']

/** Os campos `chamado` (ID), `cliente`, `aberto_em` e `sla_horas` de um chamado AMS. */
function lerChamadoDaNota(campos: Record<string, unknown>): DadosDoChamado {
  const texto = (v: unknown): string | null => {
    const t = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''
    return t === '' ? null : t
  }
  const aberto = campos['aberto_em']
  const abertoTexto = aberto instanceof Date ? dataEHora(aberto) : texto(aberto)
  const abertoData = abertoTexto === null ? null : lerDataEHora(abertoTexto)
  const horas = Number(campos['sla_horas'])
  return {
    id: texto(campos['chamado']),
    cliente: texto(campos['cliente']),
    abertoEm: abertoData === null ? null : dataEHora(abertoData),
    slaHoras: Number.isFinite(horas) && horas > 0 && horas <= 999 ? horas : null
  }
}

/** Quando o SLA do chamado vence; null se a tarefa não é um chamado com `aberto_em` e `sla_horas`. */
export function vencimentoDoChamado(t: Tarefa, atendimento: Atendimento): Date | null {
  const c = t.chamado
  if (c === null || c.slaHoras === null || c.abertoEm === null) return null
  const aberto = lerDataEHora(c.abertoEm)
  return aberto === null ? null : vencimentoDoSla(aberto, c.slaHoras, atendimento)
}

export interface VinculoDoChamado {
  chamado: Tarefa
  /** As atividades do chamado, na ordem definida (inclusive as concluídas). */
  atividades: Tarefa[]
}

/** Os chamados que têm atividades, pelo título do chamado. Atividade sem chamado na lista fica de fora. */
export function vinculosDeChamados(todas: Tarefa[]): Map<string, VinculoDoChamado> {
  const chamados = new Map<string, Tarefa>()
  for (const t of todas) if (t.chamado !== null) chamados.set(t.titulo, t)
  const vinculos = new Map<string, VinculoDoChamado>()
  for (const t of todas) {
    if (t.atividade === null) continue
    const chamado = chamados.get(t.atividade.chamado)
    if (!chamado) continue
    const v = vinculos.get(chamado.titulo) ?? { chamado, atividades: [] }
    v.atividades.push(t)
    vinculos.set(chamado.titulo, v)
  }
  for (const v of vinculos.values()) {
    v.atividades.sort(
      (a, b) =>
        (a.atividade?.ordem ?? 0) - (b.atividade?.ordem ?? 0) ||
        a.titulo.localeCompare(b.titulo, 'pt-BR')
    )
  }
  return vinculos
}

const PESO_DA_PRIORIDADE: Record<Prioridade, number> = { alta: 0, media: 1, baixa: 2 }

/**
 * Ordem da fila: primeiro a rotina do dia (na ordem do Rotina.md); depois as que já estão `fazendo`; depois prioridade (alta antes);
 * depois o prazo mais próximo (sem prazo vai por último); empate pelo título.
 * Tarefas sem prioridade contam como média.
 * Os chamados com SLA vêm logo depois da rotina, antes das tarefas comuns, pelo vencimento mais próximo
 * (os vencidos primeiro). A atividade de um chamado herda o vencimento do chamado e, dentro dele,
 * segue a ordem definida (`vinculos`: os chamados que têm atividades).
 */
export function ordenarFila(
  tarefas: Tarefa[],
  atendimento: Atendimento = ATENDIMENTO_PADRAO,
  vinculos: Map<string, VinculoDoChamado> = new Map()
): Tarefa[] {
  const vence = new Map<string, number>()
  for (const t of tarefas) {
    const dono = t.atividade ? vinculos.get(t.atividade.chamado)?.chamado : undefined
    const v = vencimentoDoChamado(dono ?? t, atendimento)
    if (v !== null) vence.set(t.arquivo, v.getTime())
  }
  return tarefas
    .filter((t) => !FORA_DA_FILA.includes(t.status))
    .sort((a, b) => {
      // A rotina do dia vem na frente, na ordem do Rotina.md.
      if ((a.rotina !== null) !== (b.rotina !== null)) return a.rotina !== null ? -1 : 1
      if (a.rotina && b.rotina) {
        const ordem = (a.rotina.ordem ?? Infinity) - (b.rotina.ordem ?? Infinity)
        if (ordem !== 0 && !Number.isNaN(ordem)) return ordem
      }
      const va = vence.get(a.arquivo)
      const vb = vence.get(b.arquivo)
      if ((va !== undefined) !== (vb !== undefined)) return va !== undefined ? -1 : 1
      if (va !== undefined && vb !== undefined && va !== vb) return va - vb
      if (a.atividade && b.atividade) {
        if (a.atividade.chamado !== b.atividade.chamado) {
          return a.atividade.chamado.localeCompare(b.atividade.chamado, 'pt-BR')
        }
        const ordem = a.atividade.ordem - b.atividade.ordem
        if (ordem !== 0) return ordem
      }
      const fazendo = Number(b.status === 'fazendo') - Number(a.status === 'fazendo')
      if (fazendo !== 0) return fazendo
      const prioridade =
        PESO_DA_PRIORIDADE[a.prioridade ?? 'media'] - PESO_DA_PRIORIDADE[b.prioridade ?? 'media']
      if (prioridade !== 0) return prioridade
      if (a.prazo !== b.prazo) {
        if (a.prazo === null) return 1
        if (b.prazo === null) return -1
        return a.prazo < b.prazo ? -1 : 1
      }
      return a.titulo.localeCompare(b.titulo, 'pt-BR')
    })
}

/**
 * Aplica os "pulos": as tarefas puladas vão para o fim da fila, na ordem em que foram puladas
 * (a pulada há mais tempo fica na frente das outras puladas). Nomes que não estão mais na fila
 * são ignorados. Não altera a lista original.
 */
export function aplicarPuladas(fila: Tarefa[], puladas: string[]): Tarefa[] {
  const naFila = new Set(fila.map((t) => t.arquivo))
  const ativas = puladas.filter(
    (arquivo, i) => naFila.has(arquivo) && puladas.indexOf(arquivo) === i
  )
  const normais = fila.filter((t) => !ativas.includes(t.arquivo))
  const noFim = ativas.map((arquivo) => fila.find((t) => t.arquivo === arquivo) as Tarefa)
  return [...normais, ...noFim]
}

/** Lê as notas de uma pasta (só o nível de cima), somando em `tarefas`. Nota ilegível é contada. */
function lerPasta(pasta: string, tipo: 'tarefa' | 'rotina' | 'chamado', tarefas: Tarefa[]): number {
  if (!existsSync(pasta)) return 0
  let ignoradas = 0
  for (const entrada of readdirSync(pasta, { withFileTypes: true })) {
    if (!entrada.isFile() || !entrada.name.toLowerCase().endsWith('.md')) continue
    try {
      const resultado = lerTarefaDoTexto(
        tipo === 'chamado'
          ? arquivoDeChamado(entrada.name)
          : arquivoNaPasta(entrada.name, tipo === 'rotina'),
        readFileSync(join(pasta, entrada.name), 'utf8')
      )
      if ('tarefa' in resultado) tarefas.push(resultado.tarefa)
      else ignoradas++
    } catch {
      ignoradas++
    }
  }
  return ignoradas
}

/**
 * Lê todas as notas de Orbi/Tarefas/, Orbi/Rotinas/ e Orbi/AMS/Chamados/ (só o nível de cima de cada uma).
 * Nota ilegível é contada, não derruba o resto.
 */
export function lerTarefas(pastaDoCofre: string): { tarefas: Tarefa[]; ignoradas: number } {
  const tarefas: Tarefa[] = []
  const ignoradas =
    lerPasta(pastaDasNotas(pastaDoCofre, false), 'tarefa', tarefas) +
    lerPasta(pastaDasNotas(pastaDoCofre, true), 'rotina', tarefas) +
    lerPasta(pastaDosChamados(pastaDoCofre), 'chamado', tarefas)
  return { tarefas, ignoradas }
}

/**
 * Compara a tarefa que estava em foco com o que está no cofre agora e diz o que mudou fora do Orbi.
 * Devolve null se nada mudou. A ordem das tarefas na fila não conta; só o arquivo da tarefa.
 */
export function descobrirMudanca(todas: Tarefa[], antes: Tarefa): Mudanca | null {
  const agora = todas.find((t) => t.arquivo === antes.arquivo)

  if (!agora) {
    // O arquivo sumiu. Se existe uma nota com o mesmo id, foi renomeada (o id é o que nos guia).
    const renomeada = antes.id !== null ? todas.find((t) => t.id === antes.id) : undefined
    return renomeada ? { tipo: 'renomeada', tarefa: renomeada } : { tipo: 'removida', tarefa: null }
  }
  if (agora.status === 'concluida' && antes.status !== 'concluida') {
    return { tipo: 'concluida', tarefa: agora }
  }
  const mudou =
    agora.status !== antes.status ||
    agora.prioridade !== antes.prioridade ||
    agora.prazo !== antes.prazo ||
    agora.estimativa !== antes.estimativa ||
    agora.projeto !== antes.projeto ||
    agora.adiadaAte !== antes.adiadaAte
  return mudou ? { tipo: 'alterada', tarefa: agora } : null
}

/** Os itens da rotina de `hoje` (AAAA-MM-DD), na ordem do Rotina.md, feitos ou não. */
export function itensDaRotinaDoDia(tarefas: Tarefa[], hoje: string): ItemDaRotinaDoDia[] {
  return tarefas
    .filter((t) => t.rotina !== null && t.rotina.data === hoje)
    .sort((a, b) => (a.rotina?.ordem ?? Infinity) - (b.rotina?.ordem ?? Infinity))
    .map((t) => ({ arquivo: t.arquivo, titulo: t.titulo, concluida: t.status === 'concluida' }))
}

/** "2 de 4": quantos itens da rotina de hoje já foram concluídos, mais o que está em foco. */
function posicaoNaRotina(
  tarefas: Tarefa[],
  atual: Tarefa | null,
  hoje: string
): FilaDeFoco['rotina'] {
  if (!atual?.rotina || atual.rotina.data !== hoje) return null
  const doDia = tarefas.filter((t) => t.rotina !== null && t.rotina.data === hoje)
  const feitas = doDia.filter((t) => t.status === 'concluida').length
  return { posicao: Math.min(feitas + 1, doDia.length), total: doDia.length }
}

/** Se a tarefa de agora é atividade de um chamado: os dados do chamado e a posição entre as atividades. */
function posicaoNaAtividade(
  atual: Tarefa | null,
  vinculos: Map<string, VinculoDoChamado>
): FilaDeFoco['atividade'] {
  const v = atual?.atividade ? vinculos.get(atual.atividade.chamado) : undefined
  if (!atual || !v || v.chamado.chamado === null) return null
  const posicao = v.atividades.findIndex((a) => a.arquivo === atual.arquivo) + 1
  return { chamado: v.chamado.chamado, posicao, total: v.atividades.length }
}

function ehPasta(caminho: string): boolean {
  try {
    return statSync(caminho).isDirectory()
  } catch {
    return false
  }
}

/** Uma fila vazia, para quando o cofre não está acessível. */
function filaSemCofre(pastaDoCofre: string): FilaDeFoco {
  return {
    cofreAcessivel: false,
    cofre: pastaDoCofre,
    mudanca: null,
    rotina: null,
    atividade: null,
    atual: null,
    proxima: null,
    naFila: 0,
    ordem: [],
    adiadas: 0,
    total: 0,
    ignoradas: 0
  }
}

/**
 * A fila de foco do cofre: a tarefa de agora, a seguinte e as contagens. `hoje` é AAAA-MM-DD.
 * `acompanhando` é a tarefa que estava em foco na última leitura; se ela mudou fora do Orbi,
 * o resultado traz o que mudou.
 */
export function montarFilaDeFoco(
  pastaDoCofre: string,
  puladas: string[] = [],
  hoje: string = dataComTracos(new Date()),
  acompanhando: Tarefa | null = null,
  atendimento: Atendimento = ATENDIMENTO_PADRAO
): FilaDeFoco {
  if (!ehPasta(pastaDoCofre) || !cofreEstaPronto(pastaDoCofre)) return filaSemCofre(pastaDoCofre)

  const { tarefas: lidas, ignoradas } = lerTarefas(pastaDoCofre)
  // Nota de rotina que não vale hoje (por exemplo, a rotina de sexta numa terça) não entra na fila.
  const vinculos = vinculosDeChamados(lidas)
  // Um chamado com atividades abertas sai da fila: quem entra são as atividades. E as atividades saem
  // junto com o chamado quando ele é concluído, fica aguardando ou bloqueado (o SLA para).
  const escondida = (t: Tarefa): boolean => {
    if (t.chamado !== null) {
      const v = vinculos.get(t.titulo)
      return v !== undefined && v.atividades.some((a) => a.status !== 'concluida')
    }
    const dono = t.atividade ? vinculos.get(t.atividade.chamado)?.chamado : undefined
    return dono !== undefined && FORA_DA_FILA.includes(dono.status)
  }
  const tarefas = lidas.filter((t) => (!t.rotina || t.rotina.data === hoje) && !escondida(t))
  // Tarefa "deixada para amanhã" fica fora da fila até a data chegar.
  const adiadas = tarefas.filter(
    (t) => !FORA_DA_FILA.includes(t.status) && t.adiadaAte !== null && t.adiadaAte > hoje
  )
  const visiveis = tarefas.filter((t) => !adiadas.includes(t))
  const fila = aplicarPuladas(ordenarFila(visiveis, atendimento, vinculos), puladas)
  return {
    cofreAcessivel: true,
    cofre: pastaDoCofre,
    mudanca: acompanhando ? descobrirMudanca(lidas, acompanhando) : null,
    rotina: posicaoNaRotina(tarefas, fila[0] ?? null, hoje),
    atividade: posicaoNaAtividade(fila[0] ?? null, vinculos),
    atual: fila[0] ?? null,
    proxima: fila[1] ?? null,
    naFila: fila.length,
    ordem: fila.map((t) => t.arquivo),
    adiadas: adiadas.length,
    total: tarefas.length,
    ignoradas
  }
}
