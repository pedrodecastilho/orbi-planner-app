// A fila de foco e as ações sobre as tarefas (concluir, editar, adiar, capturar).

import { app, ipcMain, shell } from 'electron'
import {
  estimativaValida,
  type AtividadesDoChamado,
  type FilaDeFoco,
  type ItemDaRotinaDoDia,
  type PedidoDeCaptura,
  type PedidoDeEdicao,
  type Prioridade,
  type Projeto,
  type ProjetoComTarefas,
  type ResultadoDaCaptura,
  type ResultadoDeAtividades,
  type ResultadoDaEdicao,
  type ResultadoDeStatus,
  type ResultadoDoAdiamento,
  type ResultadoSimples,
  type StatusTarefa
} from '../../shared/tipos'
import { atendimentoDaConfiguracao } from '../../shared/sla'
import { criarAtividades, lerAtividadesDoChamado } from '../cofre/atividades'
import { conferirChamado } from '../cofre/chamados'
import { lerCofreEscolhido } from '../configuracao'
import { itensDaRotinaDoDia, lerTarefas, montarFilaDeFoco } from '../cofre/tarefas'
import { mudarStatusDaTarefa } from '../cofre/status'
import { ehTarefa, restaurarTarefa } from '../cofre/restauro'
import { lerProjetosAtivos, nomeDeProjetoValido } from '../cofre/projetos'
import {
  criarProjeto,
  lerProjetosComTarefas,
  mudarStatusDoProjeto,
  renomearProjeto
} from '../cofre/gestao-de-projetos'
import { caminhoDaNota, dataValida, definirAdiamento, editarTarefa } from '../cofre/edicao'
import { TAMANHO_MAXIMO_DO_TITULO, criarTarefa } from '../cofre/captura'
import { dataComTracos } from '../cofre/datas'
import { lerConfiguracoes } from '../cofre/configuracoes'
import { gerarSemanaAnteriorSeFaltar, semanaAnteriorPendente } from '../cofre/semana'
import { diasParaEncerrar, encerrarAutomaticamente } from '../cofre/fimDoDia'
import { atualizarModeloAntigoDosLembretes } from '../lembretes/formato'
import { prepararRotinaDoDia, rotinaPrecisaDeTrabalho } from '../cofre/rotina'
import { ehAPrimeiraAberturaDoDia } from '../abertura'
import { executarBackup } from './backup'
import { tocarSomDoOrbi } from './som'

const STATUS_VALIDOS: StatusTarefa[] = [
  'pendente',
  'fazendo',
  'concluida',
  'bloqueada',
  'aguardando'
]

async function mudarStatus(
  arquivo: unknown,
  status: unknown,
  silencioso = false
): Promise<ResultadoDeStatus> {
  if (typeof arquivo !== 'string' || !STATUS_VALIDOS.includes(status as StatusTarefa)) {
    return { ok: false, erro: 'Pedido inválido.' }
  }
  const cofre = lerCofreEscolhido(app.getPath('userData'))
  if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
  await executarBackup(false)
  const resultado = mudarStatusDaTarefa(cofre, arquivo, status as StatusTarefa)
  // `silencioso`: os itens da rotina não tocam o sino ao serem marcados (ele toca ao concluir a rotina).
  if (
    !silencioso &&
    resultado.ok &&
    status === 'concluida' &&
    lerConfiguracoes(cofre).somConcluir
  ) {
    void tocarSomDoOrbi('concluir-tarefa')
  }
  return resultado
}

// Na primeira abertura do dia (ou quando a data vira com o Orbi aberto), os itens do Rotina.md viram
// tarefas. Antes da primeira gravação, garante o backup do dia. Pedidos juntos esperam o mesmo trabalho.
let preparandoARotina: Promise<void> | null = null

// Dias que ficaram sem "Encerrar o dia" (você esqueceu) são encerrados na primeira abertura seguinte.
// Confere uma vez por dia (e de novo se o cofre mudar).
let diaConferido: string | null = null

async function encerrarOsDiasAbertos(cofre: string): Promise<void> {
  const hoje = dataComTracos(new Date())
  const chave = `${cofre}|${hoje}`
  if (diaConferido === chave) return
  const dias = diasParaEncerrar(cofre, hoje)
  if (dias.length > 0) {
    await executarBackup(false)
    encerrarAutomaticamente(cofre, dias)
  }
  // Na primeira abertura depois que a semana fecha, gera a nota dela (Orbi/Diario/Semanas/).
  if (semanaAnteriorPendente(cofre, hoje) !== null) {
    await executarBackup(false)
    gerarSemanaAnteriorSeFaltar(cofre, hoje)
  }
  diaConferido = chave
}

function prepararARotinaDeHoje(cofre: string): Promise<void> {
  if (preparandoARotina) return preparandoARotina
  preparandoARotina = (async (): Promise<void> => {
    await encerrarOsDiasAbertos(cofre) // antes de a rotina reiniciar as notas de ontem
    if (!rotinaPrecisaDeTrabalho(cofre)) return
    await executarBackup(false)
    prepararRotinaDoDia(cofre)
  })()
    .catch(() => undefined)
    .finally(() => {
      preparandoARotina = null
    })
  return preparandoARotina
}

function dataDoPrazo(prazo: 'hoje' | 'amanha', agora: Date): string {
  const dia = new Date(agora)
  if (prazo === 'amanha') dia.setDate(dia.getDate() + 1)
  return dataComTracos(dia)
}

// A primeira abertura do dia é decidida uma vez por execução do Orbi: pedidos seguintes (por exemplo, a
// tela recarregada) respondem não.
let aberturaDoDiaJaConferida = false

export function registrarAsTarefas(): void {
  ipcMain.handle('primeira-abertura-do-dia', (): boolean => {
    if (aberturaDoDiaJaConferida) return false
    aberturaDoDiaJaConferida = true
    return ehAPrimeiraAberturaDoDia(app.getPath('userData'), dataComTracos(new Date()))
  })

  // Os itens da rotina de hoje (a lista do bloco da Rotina da manhã).
  ipcMain.handle('rotina-do-dia', (): ItemDaRotinaDoDia[] => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre) return []
    return itensDaRotinaDoDia(lerTarefas(cofre).tarefas, dataComTracos(new Date()))
  })

  // A fila de tarefas: relida do cofre a cada pedido (o Markdown é a única fonte da verdade).
  ipcMain.handle(
    'ler-fila',
    async (_evento, puladas: unknown, acompanhando: unknown): Promise<FilaDeFoco> => {
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre) {
        return {
          cofreAcessivel: false,
          cofre: null,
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
      await prepararARotinaDeHoje(cofre)
      atualizarModeloAntigoDosLembretes(cofre)
      const lista = Array.isArray(puladas) ? puladas.filter((p) => typeof p === 'string') : []
      const antes = ehTarefa(acompanhando) ? acompanhando : null
      const atendimento = atendimentoDaConfiguracao(lerConfiguracoes(cofre))
      return montarFilaDeFoco(cofre, lista, undefined, antes, atendimento)
    }
  )

  // "Restaurar a tarefa": recria a nota apagada, só com os campos (o texto das anotações não volta).
  ipcMain.handle('restaurar-tarefa', (_evento, tarefa: unknown): ResultadoSimples => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre || !ehTarefa(tarefa)) return { ok: false, erro: 'Pedido inválido.' }
    return restaurarTarefa(cofre, tarefa)
  })

  // Concluir e Desfazer mudam só o campo `status` da nota. Antes de gravar, garante o backup do dia.
  ipcMain.handle(
    'mudar-status',
    async (_evento, arquivo: unknown, status: unknown, silencioso: unknown) =>
      mudarStatus(arquivo, status, silencioso === true)
  )

  // A lista de projetos ativos, para o campo Projeto da captura e da edição.
  ipcMain.handle('listar-projetos', async (): Promise<Projeto[]> => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    return cofre ? lerProjetosAtivos(cofre) : []
  })

  // A tela de Projetos: todos os projetos, com as tarefas de cada um.
  ipcMain.handle('projetos-com-tarefas', async (): Promise<ProjetoComTarefas[]> => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    return cofre ? lerProjetosComTarefas(cofre) : []
  })

  // Criar, renomear, arquivar e restaurar projeto. Antes de gravar, garante o backup do dia.
  ipcMain.handle('criar-projeto', async (_evento, nome: unknown): Promise<ResultadoSimples> => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
    await executarBackup(false)
    return criarProjeto(cofre, nome)
  })
  ipcMain.handle(
    'renomear-projeto',
    async (_evento, antigo: unknown, novo: unknown): Promise<ResultadoSimples> => {
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
      await executarBackup(false)
      return renomearProjeto(cofre, antigo, novo)
    }
  )
  ipcMain.handle(
    'status-do-projeto',
    async (_evento, nome: unknown, status: unknown): Promise<ResultadoSimples> => {
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
      await executarBackup(false)
      return mudarStatusDoProjeto(cofre, nome, status)
    }
  )

  // Editar: título (renomeia a nota), prioridade e prazo. Antes de gravar, garante o backup do dia.
  ipcMain.handle('editar-tarefa', async (_evento, pedido: unknown): Promise<ResultadoDaEdicao> => {
    const p = pedido as Partial<PedidoDeEdicao> | null
    const prioridades: Array<Prioridade | null> = ['alta', 'media', 'baixa', null]
    if (
      !p ||
      typeof p.arquivo !== 'string' ||
      typeof p.titulo !== 'string' ||
      p.titulo.length > TAMANHO_MAXIMO_DO_TITULO * 3 ||
      !prioridades.includes(p.prioridade ?? null) ||
      (p.prazo !== null && p.prazo !== undefined && !dataValida(p.prazo)) ||
      (p.estimativa !== null && p.estimativa !== undefined && !estimativaValida(p.estimativa)) ||
      (p.projeto !== null && p.projeto !== undefined && !nomeDeProjetoValido(p.projeto))
    ) {
      return { ok: false, erro: 'Pedido de edição inválido.' }
    }
    const chamado = p.chamado === undefined ? undefined : conferirChamado(p.chamado)
    if (chamado && !chamado.ok) return chamado
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
    await executarBackup(false)
    return editarTarefa(cofre, p.arquivo, {
      titulo: p.titulo,
      prioridade: p.prioridade ?? null,
      prazo: p.prazo ?? null,
      estimativa: p.estimativa ?? null,
      projeto: p.projeto,
      chamado: chamado?.chamado
    })
  })

  // "Deixar para amanhã" (ate = 'amanha') e o Desfazer (ate = a data anterior ou null).
  ipcMain.handle(
    'adiar-tarefa',
    async (_evento, arquivo: unknown, ate: unknown): Promise<ResultadoDoAdiamento> => {
      if (typeof arquivo !== 'string' || !(ate === null || ate === 'amanha' || dataValida(ate))) {
        return { ok: false, erro: 'Pedido inválido.' }
      }
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
      await executarBackup(false)
      const data = ate === 'amanha' ? dataDoPrazo('amanha', new Date()) : ate
      return definirAdiamento(cofre, arquivo, data)
    }
  )

  // "Abrir no Obsidian": o Windows entrega o endereço obsidian:// ao Obsidian (testado no protótipo).
  ipcMain.handle(
    'abrir-no-obsidian',
    async (_evento, arquivo: unknown): Promise<ResultadoSimples> => {
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      const caminho = cofre ? caminhoDaNota(cofre, arquivo) : null
      if (!caminho) return { ok: false, erro: 'Esta tarefa não está mais no cofre.' }
      try {
        await shell.openExternal(`obsidian://open?path=${encodeURIComponent(caminho)}`)
        return { ok: true }
      } catch {
        return { ok: false, erro: 'Não consegui abrir o Obsidian.' }
      }
    }
  )

  // Captura: cria a nota da tarefa. Antes da primeira gravação do dia garante que existe backup.
  ipcMain.handle(
    'capturar-tarefa',
    async (_evento, pedido: unknown): Promise<ResultadoDaCaptura> => {
      const p = pedido as Partial<PedidoDeCaptura> | null
      // A tela é "de fora": conferimos cada campo antes de gravar qualquer coisa.
      if (
        !p ||
        typeof p.titulo !== 'string' ||
        p.titulo.length > TAMANHO_MAXIMO_DO_TITULO * 3 ||
        (p.prioridade !== null && p.prioridade !== 'alta') ||
        (p.prazo !== null && p.prazo !== 'hoje' && p.prazo !== 'amanha') ||
        (p.estimativa !== null && p.estimativa !== undefined && !estimativaValida(p.estimativa)) ||
        (p.projeto !== null && p.projeto !== undefined && !nomeDeProjetoValido(p.projeto))
      ) {
        return { ok: false, erro: 'Pedido de captura inválido.' }
      }
      const chamado = p.chamado === undefined ? undefined : conferirChamado(p.chamado, true)
      if (chamado && !chamado.ok) return chamado
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }

      await executarBackup(false)

      try {
        const agora = new Date()
        const prazo = p.prazo === null ? null : dataDoPrazo(p.prazo, agora)
        const tarefa = criarTarefa(
          cofre,
          {
            titulo: p.titulo,
            prioridade: p.prioridade,
            prazo,
            estimativa: p.estimativa ?? null,
            projeto: p.projeto ?? null,
            chamado: chamado?.chamado
          },
          agora
        )
        return { ok: true, tarefa }
      } catch (erro) {
        return { ok: false, erro: erro instanceof Error ? erro.message : 'Não consegui capturar.' }
      }
    }
  )

  // Atividades de um chamado: ler as que ele tem e criar novas (uma nota por atividade).
  ipcMain.handle(
    'ler-atividades',
    async (_evento, arquivo: unknown): Promise<AtividadesDoChamado | null> => {
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre || typeof arquivo !== 'string') return null
      return lerAtividadesDoChamado(cofre, arquivo)
    }
  )
  ipcMain.handle(
    'criar-atividades',
    async (_evento, arquivo: unknown, lista: unknown): Promise<ResultadoDeAtividades> => {
      if (typeof arquivo !== 'string') return { ok: false, erro: 'Pedido inválido.' }
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
      await executarBackup(false)
      return criarAtividades(cofre, arquivo, lista)
    }
  )
}
