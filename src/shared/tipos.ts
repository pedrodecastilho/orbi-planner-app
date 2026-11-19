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
}

/** Resposta de um pedido de backup: o último backup que existe e, se deu errado, o motivo. */
export interface ResultadoDoBackup {
  ultimo: InfoDoBackup | null
  /** Mensagem pronta para mostrar; null se deu certo. */
  erro: string | null
}
