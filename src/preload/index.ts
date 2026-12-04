// Ponte (preload): a lista curta de funções que a tela pode pedir ao processo principal.
// A tela não acessa o disco nem o Windows diretamente; só chama o que está aqui.

import { contextBridge, ipcRenderer } from 'electron'
import type { AcaoDoRelogio, EstadoDoRelogio, Pendente } from '../shared/relogio'
import type { LembreteAtivo, RespostaAoLembrete } from '../shared/lembretes'
import type { ComandoDaBandeja } from '../shared/bandeja'
import type { Configuracoes, ResultadoDaConfiguracao } from '../shared/configuracoes'
import type { DetalheDoDia, ListaDoHistorico, ResultadoDaSemana } from '../shared/historico'
import type { AvisoDoFimDoDia } from '../shared/resumo'
import type { SituacaoDaAtualizacao } from '../shared/atualizacao'
import type { ResultadoDoEncerramento, ResultadoDoResumo } from '../shared/resumo'
import type {
  AtividadesDoChamado,
  EstadoInicial,
  FilaDeFoco,
  Kanban,
  NovaAtividade,
  PedidoDeCaptura,
  ItemDaRotinaDoDia,
  PedidoDeEdicao,
  Projeto,
  ProjetoComTarefas,
  ResultadoDaEdicao,
  ResultadoDoAdiamento,
  ResultadoSimples,
  StatusDoProjeto,
  ResultadoDaCaptura,
  ResultadoDeAtividades,
  ResultadoDaPreparacao,
  ResultadoDeStatus,
  ResultadoDoBackup,
  StatusTarefa,
  Tarefa
} from '../shared/tipos'

const api = {
  estadoInicial: (): Promise<EstadoInicial> => ipcRenderer.invoke('estado-inicial'),
  escolherPasta: (): Promise<string | null> => ipcRenderer.invoke('escolher-pasta'),
  prepararCofre: (caminho: string): Promise<ResultadoDaPreparacao> =>
    ipcRenderer.invoke('preparar-cofre', caminho),
  lerFila: (puladas: string[], acompanhando: Tarefa | null): Promise<FilaDeFoco> =>
    ipcRenderer.invoke('ler-fila', puladas, acompanhando),
  lerRotinaDoDia: (): Promise<ItemDaRotinaDoDia[]> => ipcRenderer.invoke('rotina-do-dia'),
  restaurarTarefa: (tarefa: Tarefa): Promise<ResultadoSimples> =>
    ipcRenderer.invoke('restaurar-tarefa', tarefa),
  editarTarefa: (pedido: PedidoDeEdicao): Promise<ResultadoDaEdicao> =>
    ipcRenderer.invoke('editar-tarefa', pedido),
  adiarTarefa: (arquivo: string, ate: 'amanha' | string | null): Promise<ResultadoDoAdiamento> =>
    ipcRenderer.invoke('adiar-tarefa', arquivo, ate),
  abrirNoObsidian: (arquivo: string): Promise<ResultadoSimples> =>
    ipcRenderer.invoke('abrir-no-obsidian', arquivo),
  lerRelogio: (): Promise<EstadoDoRelogio> => ipcRenderer.invoke('relogio-estado'),
  agirNoRelogio: (acao: AcaoDoRelogio): Promise<EstadoDoRelogio> =>
    ipcRenderer.invoke('relogio-agir', acao),
  /** A tela é avisada quando o relógio muda de fase. Devolve uma função que desfaz o aviso. */
  aoMudarORelogio: (quandoMudar: (estado: EstadoDoRelogio) => void): (() => void) => {
    const ouvinte = (_evento: unknown, estado: EstadoDoRelogio): void => quandoMudar(estado)
    ipcRenderer.on('relogio-mudou', ouvinte)
    return () => ipcRenderer.removeListener('relogio-mudou', ouvinte)
  },
  /** O computador dormiu durante o foco e o relógio foi pausado. Devolve uma função que desfaz o aviso. */
  aoDormirORelogio: (quandoDormir: () => void): (() => void) => {
    const ouvinte = (): void => quandoDormir()
    ipcRenderer.on('relogio-dormiu', ouvinte)
    return () => ipcRenderer.removeListener('relogio-dormiu', ouvinte)
  },
  lerAtualizacao: (): Promise<SituacaoDaAtualizacao> => ipcRenderer.invoke('atualizacao-ler'),
  /** Reinicia o Orbi para instalar a versão baixada (só com o relógio parado). */
  instalarAtualizacao: (): Promise<ResultadoSimples> => ipcRenderer.invoke('atualizacao-instalar'),
  /** A atualização mudou (achou, baixou). Devolve uma função que desfaz o aviso. */
  aoMudarAAtualizacao: (quandoMudar: (situacao: SituacaoDaAtualizacao) => void): (() => void) => {
    const ouvinte = (_evento: unknown, situacao: SituacaoDaAtualizacao): void =>
      quandoMudar(situacao)
    ipcRenderer.on('atualizacao-mudou', ouvinte)
    return () => ipcRenderer.removeListener('atualizacao-mudou', ouvinte)
  },
  lerLembretesAtivos: (): Promise<LembreteAtivo[]> => ipcRenderer.invoke('lembretes-ativos'),
  responderAoLembrete: (id: string, resposta: RespostaAoLembrete): Promise<LembreteAtivo[]> =>
    ipcRenderer.invoke('lembrete-responder', id, resposta),
  /** Os lembretes de horário fixo que esperam resposta mudaram. Devolve uma função que desfaz o aviso. */
  aoMudarOsLembretes: (quandoMudar: (ativos: LembreteAtivo[]) => void): (() => void) => {
    const ouvinte = (_evento: unknown, ativos: LembreteAtivo[]): void => quandoMudar(ativos)
    ipcRenderer.on('lembretes-mudaram', ouvinte)
    return () => ipcRenderer.removeListener('lembretes-mudaram', ouvinte)
  },
  lerFimDoDiaAtivo: (): Promise<AvisoDoFimDoDia | null> => ipcRenderer.invoke('fim-do-dia-ativo'),
  responderAoFimDoDia: (resposta: 'encerrar' | 'depois'): Promise<AvisoDoFimDoDia | null> =>
    ipcRenderer.invoke('fim-do-dia-responder', resposta),
  /** O lembrete do fim do dia apareceu ou saiu. Devolve uma função que desfaz o aviso. */
  aoMudarOFimDoDia: (quandoMudar: (aviso: AvisoDoFimDoDia | null) => void): (() => void) => {
    const ouvinte = (_evento: unknown, aviso: AvisoDoFimDoDia | null): void => quandoMudar(aviso)
    ipcRenderer.on('fim-do-dia-mudou', ouvinte)
    return () => ipcRenderer.removeListener('fim-do-dia-mudou', ouvinte)
  },
  informarTarefaEmFoco: (tarefa: { arquivo: string; titulo: string } | null): Promise<void> =>
    ipcRenderer.invoke('tarefa-em-foco', tarefa),
  /** O processo principal pede um som (fim do foco, fim da pausa). Devolve uma função que desfaz o aviso. */
  aoTocarSom: (
    quandoTocar: (nome: string, volume: number, familia: string) => void
  ): (() => void) => {
    const ouvinte = (_evento: unknown, nome: string, volume: number, familia: string): void =>
      quandoTocar(nome, volume, familia)
    ipcRenderer.on('tocar-som', ouvinte)
    return () => ipcRenderer.removeListener('tocar-som', ouvinte)
  },
  /** `silencioso`: não toca o sino (usado nos itens da rotina). */
  mudarStatus: (
    arquivo: string,
    status: StatusTarefa,
    silencioso = false
  ): Promise<ResultadoDeStatus> => ipcRenderer.invoke('mudar-status', arquivo, status, silencioso),
  /** Os projetos ativos (notas de Orbi/Projetos/), para o campo Projeto. */
  listarProjetos: (): Promise<Projeto[]> => ipcRenderer.invoke('listar-projetos'),
  /** A janela do Kanban: abrir e ler as colunas. */
  abrirKanban: (): Promise<void> => ipcRenderer.invoke('abrir-kanban'),
  lerKanban: (): Promise<Kanban> => ipcRenderer.invoke('ler-kanban'),
  /** A tela de Projetos: todos os projetos, com as tarefas de cada um. */
  projetosComTarefas: (): Promise<ProjetoComTarefas[]> =>
    ipcRenderer.invoke('projetos-com-tarefas'),
  criarProjeto: (nome: string): Promise<ResultadoSimples> =>
    ipcRenderer.invoke('criar-projeto', nome),
  renomearProjeto: (antigo: string, novo: string): Promise<ResultadoSimples> =>
    ipcRenderer.invoke('renomear-projeto', antigo, novo),
  mudarStatusDoProjeto: (nome: string, status: StatusDoProjeto): Promise<ResultadoSimples> =>
    ipcRenderer.invoke('status-do-projeto', nome, status),
  capturarTarefa: (pedido: PedidoDeCaptura): Promise<ResultadoDaCaptura> =>
    ipcRenderer.invoke('capturar-tarefa', pedido),
  /** As atividades de um chamado (o `arquivo` é "Chamados/x.md") e a criação de novas. */
  lerAtividades: (arquivo: string): Promise<AtividadesDoChamado | null> =>
    ipcRenderer.invoke('ler-atividades', arquivo),
  criarAtividades: (arquivo: string, atividades: NovaAtividade[]): Promise<ResultadoDeAtividades> =>
    ipcRenderer.invoke('criar-atividades', arquivo, atividades),
  /** O histórico de dias (só leitura do Diário): a lista, o detalhe de um dia e abrir o dia no Obsidian. */
  listarHistorico: (quantos: number): Promise<ListaDoHistorico> =>
    ipcRenderer.invoke('historico-listar', quantos),
  detalheDoDia: (dia: string): Promise<DetalheDoDia | null> =>
    ipcRenderer.invoke('historico-dia', dia),
  gerarResumoDaSemana: (): Promise<ResultadoDaSemana> =>
    ipcRenderer.invoke('historico-gerar-semana'),
  abrirSemanaNoObsidian: (semana: string): Promise<ResultadoSimples> =>
    ipcRenderer.invoke('historico-abrir-semana', semana),
  abrirDiarioNoObsidian: (dia: string): Promise<ResultadoSimples> =>
    ipcRenderer.invoke('historico-abrir-no-obsidian', dia),
  backupDoDia: (): Promise<ResultadoDoBackup> => ipcRenderer.invoke('backup-do-dia'),
  fazerBackup: (): Promise<ResultadoDoBackup> => ipcRenderer.invoke('fazer-backup'),
  /** Botões da barra de título própria: recolher para a barra compacta e esconder na bandeja. */
  recolherJanela: (): Promise<void> => ipcRenderer.invoke('janela-recolher'),
  esconderJanela: (): Promise<void> => ipcRenderer.invoke('janela-esconder'),
  /** É a primeira abertura do Orbi no dia? (Responde sim uma vez só.) */
  primeiraAberturaDoDia: (): Promise<boolean> => ipcRenderer.invoke('primeira-abertura-do-dia'),
  /** O foco que ficou em aberto de um dia anterior, ou null. */
  lerPendente: (): Promise<Pendente | null> => ipcRenderer.invoke('pendente-ler'),
  /** Continua o relógio de onde parou (pausado) e apaga o pendente. */
  continuarPendente: (): Promise<EstadoDoRelogio> => ipcRenderer.invoke('pendente-continuar'),
  descartarPendente: (): Promise<void> => ipcRenderer.invoke('pendente-descartar'),
  lerCompacto: (): Promise<boolean> => ipcRenderer.invoke('compacto-ler'),
  /** A janela recolhida está na versão mínima (só o anel)? */
  lerMinima: (): Promise<boolean> => ipcRenderer.invoke('minima-ler'),
  /** O mouse está sobre a mínima: pede a barra (ela volta sozinha quando o mouse sai). */
  mostrarABarra: (): Promise<void> => ipcRenderer.invoke('barra-mostrar'),
  /** A janela recolhida virou a mínima ou a barra. Devolve uma função que desfaz o aviso. */
  aoMudarAMinima: (quandoMudar: (minima: boolean) => void): (() => void) => {
    const ouvinte = (_evento: unknown, minima: boolean): void => quandoMudar(minima)
    ipcRenderer.on('minima-mudou', ouvinte)
    return () => ipcRenderer.removeListener('minima-mudou', ouvinte)
  },
  definirCompacto: (ligado: boolean): Promise<void> =>
    ipcRenderer.invoke('compacto-definir', ligado),
  /** A janela virou barra compacta ou voltou à cheia. Devolve uma função que desfaz o aviso. */
  aoMudarOCompacto: (quandoMudar: (compacto: boolean) => void): (() => void) => {
    const ouvinte = (_evento: unknown, compacto: boolean): void => quandoMudar(compacto)
    ipcRenderer.on('compacto-mudou', ouvinte)
    return () => ipcRenderer.removeListener('compacto-mudou', ouvinte)
  },
  /** Um comando do menu da bandeja. Devolve uma função que desfaz o aviso. */
  aoReceberComando: (quandoChegar: (comando: ComandoDaBandeja) => void): (() => void) => {
    const ouvinte = (_evento: unknown, comando: ComandoDaBandeja): void => quandoChegar(comando)
    ipcRenderer.on('comando-da-bandeja', ouvinte)
    return () => ipcRenderer.removeListener('comando-da-bandeja', ouvinte)
  },
  lerConfiguracoes: (): Promise<Configuracoes> => ipcRenderer.invoke('configuracoes-ler'),
  salvarConfiguracoes: (pedido: Partial<Configuracoes>): Promise<ResultadoDaConfiguracao> =>
    ipcRenderer.invoke('configuracoes-salvar', pedido),
  camposInvalidos: (): Promise<string[]> => ipcRenderer.invoke('configuracoes-invalidas'),
  /** Modo reunião: até quando vale (ms desde 1970) ou null; ligar por 30, 60 ou 120 min (0 desliga). */
  lerReuniaoAte: (): Promise<number | null> => ipcRenderer.invoke('reuniao-ate'),
  definirReuniao: (minutos: number): Promise<number | null> =>
    ipcRenderer.invoke('reuniao-definir', minutos),
  /** O modo reunião mudou (pela tela ou pela bandeja). Devolve uma função que desfaz o aviso. */
  aoMudarAReuniao: (quandoMudar: (ate: number | null) => void): (() => void) => {
    const ouvinte = (_evento: unknown, ate: number | null): void => quandoMudar(ate)
    ipcRenderer.on('reuniao-mudou', ouvinte)
    return () => ipcRenderer.removeListener('reuniao-mudou', ouvinte)
  },
  resumoDoDia: (): Promise<ResultadoDoResumo> => ipcRenderer.invoke('resumo-do-dia'),
  encerrarODia: (): Promise<ResultadoDoEncerramento> => ipcRenderer.invoke('encerrar-o-dia')
}

contextBridge.exposeInMainWorld('api', api)

export type OrbiApi = typeof api
