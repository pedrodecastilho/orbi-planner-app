// Tipos usados pelos dois lados (processo principal e tela).

/** Uma pasta que o Orbi sugere usar no primeiro uso. */
export interface SugestaoDeCofre {
  caminho: string
  /** 'obsidian' = achada na lista de cofres do Obsidian; 'teste' = pasta de teste do desenvolvimento. */
  origem: 'obsidian' | 'teste'
}

/** Resultado de criar a pasta Orbi dentro do cofre. */
export interface ResultadoDaPreparacao {
  /** Caminho da pasta Orbi (dentro do cofre). */
  pastaOrbi: string
  /** Itens que o Orbi criou agora. */
  criados: string[]
  /** Itens que já existiam e ficaram como estavam. */
  jaExistiam: string[]
}

/** O que a tela precisa saber ao abrir o app. */
export interface EstadoInicial {
  /** Cofre já escolhido antes e que ainda existe; null se for o primeiro uso. */
  cofre: string | null
  /** Sugestão de pasta para a pergunta do primeiro uso (ou null se não achou nenhuma). */
  sugestao: SugestaoDeCofre | null
}

/** Um backup ZIP já feito. */
export interface InfoDoBackup {
  /** Caminho do arquivo ZIP. */
  arquivo: string
  /** Data local, AAAA-MM-DD. */
  data: string
  /** Hora local, HH:MM. */
  hora: string
  /** Tamanho do ZIP em bytes. */
  bytes: number
}

/** Acima deste tamanho o ZIP diário merece um aviso (20 MB). */
export const LIMITE_DO_AVISO_DE_BACKUP = 20 * 1024 * 1024

/** Resposta de um pedido de backup: o último backup que existe e, se deu errado, o motivo. */
export interface ResultadoDoBackup {
  ultimo: InfoDoBackup | null
  /** Mensagem pronta para mostrar; null se deu certo. */
  erro: string | null
}

/** `bloqueada` e `aguardando` tiram a tarefa da fila de foco e das colunas do Kanban (ficam em "Arquivadas"). */
export type StatusTarefa = 'pendente' | 'fazendo' | 'concluida' | 'bloqueada' | 'aguardando'
export type Prioridade = 'alta' | 'media' | 'baixa'

/** Uma tarefa lida de uma nota em Orbi/Tarefas/. */
export interface Tarefa {
  /** Campo `id` do frontmatter; null se a nota foi criada à mão e ainda não tem. */
  id: string | null
  /** Nome do arquivo sem `.md`. */
  titulo: string
  /** Nome do arquivo, com `.md`. */
  arquivo: string
  status: StatusTarefa
  prioridade: Prioridade | null
  /** Data limite, AAAA-MM-DD. */
  prazo: string | null
  /** Nome do projeto, sem os colchetes do link do Obsidian. */
  projeto: string | null
  pomodoros: number
  /** Quantos pomodoros a tarefa deve levar (campo `estimativa`); null se não há estimativa. */
  estimativa: number | null
  /** "Deixada para amanhã": a tarefa fica fora da fila até esta data (AAAA-MM-DD). */
  adiadaAte: string | null
  /** Se a tarefa é um item da Rotina.md do dia: qual item, em que dia valeu e em que posição. */
  rotina: { item: string; data: string | null; ordem: number | null; hora: string | null } | null
  /** Se a nota é um chamado AMS (fica em Orbi/AMS/Chamados/): os dados dele; senão null. */
  chamado: DadosDoChamado | null
  /** Se a nota é uma atividade de um chamado: o título do chamado (o link `chamado`) e a posição. */
  atividade: { chamado: string; ordem: number } | null
}

/** Os campos de um chamado AMS. Faltando algum, fica null (sem `sla_horas` o chamado é tarefa comum). */
export interface DadosDoChamado {
  /** O ID do chamado, como "INC-4821". */
  id: string | null
  cliente: string | null
  /** Quando o chamado foi aberto, AAAA-MM-DDTHH:MM. */
  abertoEm: string | null
  /** O SLA: horas de atendimento para resolver. */
  slaHoras: number | null
}

/** Um item da rotina de hoje, para a lista do bloco da Rotina da manhã. */
export interface ItemDaRotinaDoDia {
  /** A nota do item (para marcar como feito). */
  arquivo: string
  titulo: string
  concluida: boolean
}

/** O que a tela de foco mostra: a tarefa de agora, a seguinte e quantas há na fila. */
export interface FilaDeFoco {
  /** A pasta do cofre existe e tem a pasta Orbi? Se não, a tela mostra "Não encontrei o cofre". */
  cofreAcessivel: boolean
  /** Caminho do cofre em uso (para mostrar na tela de erro). */
  cofre: string | null
  /** O que mudou, fora do Orbi, na tarefa que estava em foco (null se nada mudou). */
  mudanca: Mudanca | null
  /** Se a tarefa de agora é da rotina: a posição dela entre os itens do dia ("2 de 4"). */
  rotina: { posicao: number; total: number } | null
  /** Se a tarefa de agora é atividade de um chamado: os dados do chamado e a posição ("2 de 5"). */
  atividade: { chamado: DadosDoChamado; posicao: number; total: number } | null
  atual: Tarefa | null
  proxima: Tarefa | null
  /** Quantas tarefas ainda não concluídas. */
  naFila: number
  /** As tarefas da fila, na ordem de agora (já com as puladas no fim): o nome do arquivo de cada uma. */
  ordem: string[]
  /** Quantas ficaram de fora da fila por terem sido deixadas para depois. */
  adiadas: number
  /** Quantas tarefas existem no total (inclusive concluídas). */
  total: number
  /** Notas que o Orbi não conseguiu ler (frontmatter quebrado, por exemplo). */
  ignoradas: number
}

/** O que a tela manda ao capturar uma tarefa. O prazo vai como palavra; quem calcula a data é o lado principal. */
export type StatusDoProjeto = 'ativo' | 'arquivado'

/** Um projeto: a nota Orbi/Projetos/<nome>.md. */
export interface Projeto {
  nome: string
  status: StatusDoProjeto
}

/** Um projeto com o que há nele: tarefas por fazer (na ordem do cofre) e quantas já foram concluídas. */
export interface ProjetoComTarefas extends Projeto {
  pendentes: Array<{ arquivo: string; titulo: string; fazendo: boolean }>
  concluidas: number
}

export interface PedidoDeCaptura {
  titulo: string
  prioridade: 'alta' | null
  prazo: 'hoje' | 'amanha' | null
  /** Estimativa em pomodoros (1 a 99) ou null. */
  estimativa: number | null
  /** Nome de um projeto ativo ou null (sem projeto). */
  projeto?: string | null
  /** Se vier, a nota é criada como chamado AMS (em Orbi/AMS/Chamados/). */
  chamado?: DadosDoChamado
}

/** Um chamado com as atividades que ele já tem (na ordem), para a tela de atividades. */
export interface AtividadesDoChamado {
  chamado: Tarefa
  atividades: Tarefa[]
}

/** Uma atividade nova: título e quantos pomodoros ela deve levar. */
export interface NovaAtividade {
  titulo: string
  pomodoros: number
}

export type ResultadoDeAtividades = { ok: true; criadas: number } | { ok: false; erro: string }

export type ResultadoDaCaptura = { ok: true; tarefa: Tarefa } | { ok: false; erro: string }

/** Resultado de mudar o status de uma tarefa (concluir ou desfazer). */
export type ResultadoDeStatus =
  | {
      ok: true
      statusAnterior: StatusTarefa
      /** Concluir a última atividade conclui o chamado: o título dele. */
      chamadoConcluido?: string
    }
  | { ok: false; erro: string }

/** O que a tela manda ao editar uma tarefa. */
export interface PedidoDeEdicao {
  arquivo: string
  titulo: string
  prioridade: Prioridade | null
  /** AAAA-MM-DD ou null (sem prazo). */
  prazo: string | null
  /** Estimativa em pomodoros (1 a 99) ou null (sem estimativa). */
  estimativa: number | null
  /** Nome do projeto, null para tirar, ou ausente para deixar como está. */
  projeto?: string | null
  /** Os campos do chamado (só vale para notas de chamado); ausente deixa como está. */
  chamado?: DadosDoChamado
}

export type ResultadoDaEdicao = { ok: true; tarefa: Tarefa } | { ok: false; erro: string }

/** Resultado de "Deixar para amanhã": o valor que `adiada_ate` tinha antes serve ao Desfazer. */
export type ResultadoDoAdiamento =
  { ok: true; anterior: string | null } | { ok: false; erro: string }

export type ResultadoSimples = { ok: true } | { ok: false; erro: string }

export type TipoDeMudanca = 'renomeada' | 'concluida' | 'alterada' | 'removida'

/** Algo que aconteceu com a tarefa em foco enquanto o Orbi estava aberto (por exemplo, no Obsidian). */
export interface Mudanca {
  tipo: TipoDeMudanca
  /** A tarefa como está agora; null se ela não existe mais. */
  tarefa: Tarefa | null
}

/** A estimativa em pomodoros é um inteiro de 1 a 99? */
export function estimativaValida(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= 1 && valor <= 99
}

/** Um cartão do Kanban: uma tarefa. `hora` (HH:MM) só nas concluídas, quando o Orbi a registrou. */
export interface CartaoDoKanban {
  arquivo: string
  titulo: string
  projeto: string | null
  hora: string | null
}

/** O que a janela do Kanban mostra. Bloqueada e aguardando não são colunas: ficam na faixa "Arquivadas". */
export interface Kanban {
  cofreAcessivel: boolean
  pendente: CartaoDoKanban[]
  fazendo: CartaoDoKanban[]
  /** Só as concluídas hoje. */
  concluida: CartaoDoKanban[]
  bloqueada: CartaoDoKanban[]
  aguardando: CartaoDoKanban[]
}
