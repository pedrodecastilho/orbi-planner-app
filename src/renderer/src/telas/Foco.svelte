<!--
  Tela de foco: a tarefa de agora (a primeira da fila) e, embaixo, a próxima.
  Captura (Ctrl+N), conclui (Ctrl+Enter), pula (Ctrl+→), volta (Ctrl+←) e edita (Ctrl+E ou clique no título),
  com aviso de 6 s e Desfazer onde cabe (pular e voltar não avisam: a animação basta).
  O backup e as demais opções ficam na tela de Configurações (Ctrl+,).
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { FilaDeFoco, ResultadoDoBackup, StatusTarefa, Tarefa } from '../../../shared/tipos'
  import Captura from './Captura.svelte'
  import Editar from './Editar.svelte'
  import TarefaRemovida from './TarefaRemovida.svelte'
  import CofreInacessivel from './CofreInacessivel.svelte'
  import Resumo from './Resumo.svelte'
  import Configuracoes from './Configuracoes.svelte'
  import Projetos from './Projetos.svelte'
  import Atividades from './Atividades.svelte'
  import Historico from './Historico.svelte'
  import Compacta from './Compacta.svelte'
  import Confirmar from './Confirmar.svelte'
  import type { ComandoDaBandeja } from '../../../shared/bandeja'
  import type { EstadoDoRelogio, Pendente } from '../../../shared/relogio'
  import type { AvisoDoFimDoDia } from '../../../shared/resumo'
  import type { Configuracoes as DadosDaConfiguracao } from '../../../shared/configuracoes'
  import type { Bloco as NomeDoBloco } from '../../../shared/relogio'
  import type { LembreteAtivo, RespostaAoLembrete } from '../../../shared/lembretes'
  import {
    blocoNaoIniciado,
    progresso as calcularProgresso,
    restanteAgora
  } from '../../../shared/relogio'
  import {
    AVISO_DE_REINICIO,
    AVISO_DE_SONO,
    deveAbrirNaRotina,
    nomeDoBloco,
    refeicaoDoBloco,
    estaNaPausa,
    estaNoBloco,
    estaSegurado,
    formatarTempo
  } from '../relogio'
  import Bloco from './Bloco.svelte'
  import Pausa from './Pausa.svelte'
  import Faixas from './Faixas.svelte'
  import PainelDeFoco from './PainelDeFoco.svelte'
  import Rodape from './Rodape.svelte'
  import Atualizacao from './Atualizacao.svelte'
  import { puladasAoVoltar, temposDaTroca, type FaseDaTroca } from '../troca'

  interface Props {
    aoEscolherOutraPasta: () => void
  }
  let { aoEscolherOutraPasta }: Props = $props()

  let fila = $state<FilaDeFoco | null>(null)

  // A tarefa que estava em foco na última leitura. Serve para notar o que mudou FORA do Orbi
  // (no Obsidian, por exemplo) enquanto a janela estava em segundo plano.
  let acompanhada = $state<Tarefa | null>(null)
  // Tarefa em foco que foi apagada fora do Orbi: a tela cheia pede uma decisão.
  let removida = $state<Tarefa | null>(null)

  // Tarefas puladas, na ordem em que foram puladas. Ficam só na memória: ao fechar o Orbi, a
  // ordem volta ao normal. (Pular não grava nada no arquivo.)
  let puladas = $state<string[]>([])

  // Relê as tarefas do cofre. O Obsidian pode ter mudado os arquivos desde a última vez.
  // `externo` = a leitura é para descobrir mudanças feitas fora do Orbi (ao voltar para a janela).
  // Depois das ações do próprio Orbi não se compara nada, senão ele estranharia o que ele mesmo fez.
  async function atualizarFila(externo = false): Promise<void> {
    const antes = externo ? acompanhada : null
    const nova = await window.api.lerFila([...puladas], antes ? $state.snapshot(antes) : null)
    fila = nova
    acompanhada = nova.atual
    avisarDaMudanca(nova, antes)
  }

  function avisarDaMudanca(nova: FilaDeFoco, antes: Tarefa | null): void {
    const mudanca = nova.mudanca
    if (!mudanca || !antes) return
    if (mudanca.tipo === 'removida') {
      removida = antes
      return
    }
    const titulo = mudanca.tarefa?.titulo ?? antes.titulo
    const textos = {
      renomeada: `A tarefa foi renomeada no Obsidian: ${titulo}.`,
      concluida: `Tarefa concluída no Obsidian: ${titulo}.`,
      alterada: `A tarefa foi alterada no Obsidian: ${titulo}.`
    }
    mostrarAviso({ texto: textos[mudanca.tipo] }, 10)
  }

  function seguirDaRemovida(): void {
    removida = null
    void atualizarFila()
  }

  // Devolve a mensagem de erro, ou null se deu certo.
  async function restaurarRemovida(): Promise<string | null> {
    if (!removida) return null
    const resultado = await window.api.restaurarTarefa($state.snapshot(removida))
    if (!resultado.ok) return resultado.erro
    removida = null
    await atualizarFila()
    return null
  }

  // ---- Lembretes de horário fixo (almoço, lanche): esperam Feito ou Adiar ----
  let lembretes = $state<LembreteAtivo[]>([])

  function responderAoLembrete(id: string, resposta: RespostaAoLembrete): void {
    void window.api.responderAoLembrete(id, resposta).then((ativos) => (lembretes = ativos))
  }

  // ---- Lembrete do fim do dia: "Quer encerrar o dia?" ----
  let fimDoDia = $state<AvisoDoFimDoDia | null>(null)

  function responderAoFimDoDia(resposta: 'encerrar' | 'depois'): void {
    void window.api.responderAoFimDoDia(resposta).then((aviso) => (fimDoDia = aviso))
    if (resposta === 'encerrar') resumindo = true
  }

  // ---- Aviso na faixa de cima: "Concluída: ..." com Desfazer (6 s) ou informativo (10 s) ----
  interface Aviso {
    texto: string
    desfazer?: () => Promise<void> | void
  }
  let aviso = $state<Aviso | null>(null)
  let temporizador: ReturnType<typeof setTimeout> | undefined

  function mostrarAviso(novo: Aviso, segundos: number): void {
    aviso = novo
    clearTimeout(temporizador)
    temporizador = setTimeout(() => (aviso = null), segundos * 1000)
  }

  async function desfazer(): Promise<void> {
    const acao = aviso?.desfazer
    aviso = null
    clearTimeout(temporizador)
    await acao?.()
  }

  // ---- Captura rápida ----
  let capturando = $state(false)

  function abrirCaptura(): void {
    capturando = true
  }

  function aoCapturar(tarefa: Tarefa): void {
    capturando = false
    mostrarAviso({ texto: `Capturada: ${tarefa.titulo}.` }, 10)
    void atualizarFila()
  }

  // ---- Editar a tarefa em foco ----
  let editando = $state(false)

  // Com um popup aberto, os atalhos e botões do painel ficam desligados.
  // Fim do dia: tela cheia com o resumo.
  let resumindo = $state(false)
  let configurando = $state(false)
  let vendoProjetos = $state(false)
  let vendoHistorico = $state(false)
  // O chamado cujas atividades estão na tela (dividir a resolução em atividades).
  let atividadesDe = $state<Tarefa | null>(null)
  // Pergunta rápida por cima da tela ("Interromper o foco?", "Finalizar lanche?").
  interface Pergunta {
    pergunta: string
    detalhe?: string
    rotuloDeConfirmar: string
    rotuloDeCancelar: string
    aoConfirmar: () => void
    /** O que fazer se cancelar (inclusive com Esc ou clicando fora). */
    aoCancelar?: () => void
  }
  let perguntando = $state<Pergunta | null>(null)

  const popupAberto = $derived(
    capturando ||
      editando ||
      removida !== null ||
      resumindo ||
      configurando ||
      vendoProjetos ||
      vendoHistorico ||
      atividadesDe !== null ||
      perguntando !== null
  )

  function fecharOResumo(): void {
    resumindo = false
    void atualizarFila()
  }

  function abrirEdicao(): void {
    if (fila?.atual) editando = true
  }

  function aoEditar(): void {
    editando = false
    mostrarAviso({ texto: 'Tarefa atualizada.' }, 6)
    void atualizarFila()
  }

  function aoAdiar(tarefa: Tarefa, anterior: string | null): void {
    editando = false
    mostrarAviso(
      {
        texto: `Deixada para amanhã: ${tarefa.titulo}.`,
        desfazer: async () => {
          await window.api.adiarTarefa(tarefa.arquivo, anterior)
          await atualizarFila()
        }
      },
      6
    )
    void atualizarFila()
  }

  // ---- A troca de tarefa (concluir ou pular): o anel fecha, a tarefa sai, a próxima entra ----
  let troca = $state<FaseDaTroca>('repouso')
  // Ao concluir, o anel fecha por inteiro antes de a tarefa sair.
  let anelFechado = $state(false)

  const esperar = (ms: number): Promise<void> => new Promise((fim) => setTimeout(fim, ms))
  const tempos = (): ReturnType<typeof temposDaTroca> =>
    temposDaTroca(window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  async function sairDaTarefa(fecharOAnel: boolean): Promise<void> {
    const t = tempos()
    if (fecharOAnel) {
      anelFechado = true
      if (t.anel > 0) {
        troca = 'fechando'
        await esperar(t.anel)
      }
    }
    troca = 'saindo'
    await esperar(t.saida)
  }

  async function entrarNaProxima(): Promise<void> {
    // O relógio zera junto com a entrada: a próxima tarefa chega parada em 25:00.
    relogio = await window.api.agirNoRelogio('zerar')
    troca = 'entrando'
    anelFechado = false
    await esperar(tempos().entrada)
    troca = 'repouso'
  }

  // ---- Concluir e Pular ----
  let ocupado = $state(false)

  async function concluir(): Promise<void> {
    const tarefa = fila?.atual
    if (!tarefa || ocupado || popupAberto || estaNoBloco(relogio)) return
    ocupado = true
    try {
      const resultado = await window.api.mudarStatus(tarefa.arquivo, 'concluida')
      if (resultado.ok) {
        avisarDaConclusao(tarefa, resultado.statusAnterior)
        await sairDaTarefa(true)
        await atualizarFila()
        await entrarNaProxima()
      } else {
        // Não gravou: a mudança fica guardada na faixa, com "Tentar de novo".
        falhaAoSalvar = { tarefa: $state.snapshot(tarefa), mensagem: resultado.erro }
        await atualizarFila()
      }
    } finally {
      troca = 'repouso'
      anelFechado = false
      ocupado = false
    }
  }

  function avisarDaConclusao(tarefa: Tarefa, anterior: StatusTarefa): void {
    mostrarAviso(
      {
        texto: `Concluída: ${tarefa.titulo}.`,
        desfazer: async () => {
          await window.api.mudarStatus(tarefa.arquivo, anterior)
          await atualizarFila()
        }
      },
      6
    )
  }

  // ---- Avisos que ficam até resolver (falha ao salvar, backup, configuração inválida) ----
  let falhaAoSalvar = $state<{ tarefa: Tarefa; mensagem: string } | null>(null)
  let camposInvalidos = $state<string[]>([])

  async function tentarSalvarDeNovo(): Promise<void> {
    const falha = falhaAoSalvar
    if (!falha || ocupado) return
    ocupado = true
    const resultado = await window.api.mudarStatus(falha.tarefa.arquivo, 'concluida')
    if (resultado.ok) {
      falhaAoSalvar = null
      avisarDaConclusao(falha.tarefa, resultado.statusAnterior)
    } else {
      falhaAoSalvar = { ...falha, mensagem: resultado.erro }
    }
    await atualizarFila()
    ocupado = false
  }

  function conferirAConfiguracao(): void {
    void window.api.camposInvalidos().then((c) => (camposInvalidos = c))
  }

  function tentarOBackupDeNovo(): void {
    void window.api.fazerBackup().then(aplicar)
  }

  // Passa para outra tarefa sem mexer nos arquivos: só muda a ordem na memória (`puladas`).
  // Sem aviso: a animação da troca já mostra que outra tarefa tomou o foco.
  async function trocarDeTarefa(novas: string[]): Promise<void> {
    ocupado = true
    puladas = novas
    try {
      await sairDaTarefa(false)
      await atualizarFila()
      await entrarNaProxima()
    } finally {
      troca = 'repouso'
      ocupado = false
    }
  }

  function podeTrocar(): boolean {
    return !(!fila?.atual || ocupado || popupAberto || estaNoBloco(relogio) || fila.naFila < 2)
  }

  // Seta para a direita: a tarefa de agora vai para o fim da fila.
  async function pular(): Promise<void> {
    const tarefa = fila?.atual
    if (!tarefa || !podeTrocar()) return
    await trocarDeTarefa([
      ...puladas.filter((arquivo) => arquivo !== tarefa.arquivo),
      tarefa.arquivo
    ])
  }

  // Seta para a esquerda: o contrário. Volta à última tarefa pulada; se nenhuma foi pulada, a
  // última da fila passa para a frente (a fila é circular).
  async function voltar(): Promise<void> {
    if (!fila || !podeTrocar()) return
    await trocarDeTarefa(puladasAoVoltar(fila.ordem, puladas))
  }

  // ---- Relógio do Pomodoro (o relógio vive no processo principal; aqui só mostramos e pedimos) ----
  let relogio = $state<EstadoDoRelogio | null>(null)
  let agoraMs = $state(Date.now()) // atualizado a cada instante, para o anel e o tempo andarem
  const segurado = $derived(estaSegurado(relogio))

  function alternarRelogio(): void {
    if (!fila?.atual || popupAberto) return
    void window.api.agirNoRelogio('alternar').then((e) => (relogio = e))
  }

  // ---- Blocos do dia (rotina, lanche, almoço): você escolhe e inicia ----
  let menuDeBlocos = $state(false)
  let duracoes = $state<Pick<DadosDaConfiguracao, 'rotinaMin' | 'lancheMin' | 'almocoMin'> | null>(
    null
  )

  function alternarMenuDeBlocos(): void {
    menuDeBlocos = !menuDeBlocos
    if (menuDeBlocos) void window.api.lerConfiguracoes().then((c) => (duracoes = c))
  }

  // Escolher um bloco só abre a tela dele, parado: o relógio conta quando você tocar em "Iniciar".
  // Com um pomodoro contando, antes pergunta se pode interromper (ele volta pausado, de onde parou).
  function iniciarBloco(bloco: NomeDoBloco): void {
    menuDeBlocos = false
    const abrir = (): void => void window.api.agirNoRelogio(bloco).then((e) => (relogio = e))
    if (relogio?.fase === 'foco' && relogio.correndo) {
      perguntando = {
        pergunta: 'Interromper o foco?',
        detalhe: 'O pomodoro fica pausado e continua de onde parou quando você voltar.',
        rotuloDeConfirmar: 'Interromper',
        rotuloDeCancelar: 'Continuar no foco',
        aoConfirmar: () => {
          perguntando = null
          abrir()
        }
      }
    } else abrir()
  }

  function alternarRelogioDoBloco(): void {
    void window.api.agirNoRelogio('alternar').then((e) => (relogio = e))
  }

  function concluirARotina(): void {
    void window.api.agirNoRelogio('concluir-rotina').then((e) => (relogio = e))
  }

  function voltarAoFocoDoRelogio(): void {
    void window.api.agirNoRelogio('voltar').then((e) => (relogio = e))
  }

  // Sair de um lanche ou almoço que já começou pergunta antes: confirmar conclui o bloco e volta ao
  // pomodoro. Antes de iniciar (ou na rotina) volta direto.
  function sairDoBloco(): void {
    if (!relogio || !estaNoBloco(relogio)) return
    const refeicao = refeicaoDoBloco(relogio)
    if (!refeicao || blocoNaoIniciado(relogio)) {
      menuDeBlocos = false
      voltarAoFocoDoRelogio()
      return
    }
    menuDeBlocos = false
    perguntando = {
      pergunta: `Finalizar ${refeicao}?`,
      detalhe: 'O relógio volta ao pomodoro, pausado, de onde parou.',
      rotuloDeConfirmar: 'Finalizar',
      rotuloDeCancelar: 'Continuar',
      aoConfirmar: () => {
        perguntando = null
        voltarAoFocoDoRelogio()
      }
    }
  }

  function ehCampoDeTexto(alvo: EventTarget | null): boolean {
    return (
      alvo instanceof HTMLInputElement ||
      alvo instanceof HTMLTextAreaElement ||
      alvo instanceof HTMLSelectElement
    )
  }

  // O Espaço pausa e retoma o relógio. Como o foco do teclado fica em "Concluir", seguramos o
  // clique do botão (que o Espaço também faria) quando o Espaço foi usado para o relógio.
  let espacoTratado = false

  function aoSoltarTecla(evento: KeyboardEvent): void {
    if (evento.code === 'Space' && espacoTratado) {
      evento.preventDefault()
      espacoTratado = false
    }
  }

  function aoTeclar(evento: KeyboardEvent): void {
    if (evento.key === 'Escape' && menuDeBlocos) {
      menuDeBlocos = false
      return
    }
    if (popupAberto) return
    if (evento.code === 'Space' && !evento.ctrlKey && !evento.altKey && !evento.metaKey) {
      if (ehCampoDeTexto(evento.target)) return
      const noFoco = relogio?.fase === 'parado' || relogio?.fase === 'foco'
      if (noFoco && fila?.atual) {
        evento.preventDefault()
        if (!evento.repeat) {
          espacoTratado = true
          alternarRelogio()
        }
      }
      return
    }
    if (evento.ctrlKey && evento.key.toLowerCase() === 'm') {
      evento.preventDefault()
      alternarCompacto()
    } else if (evento.ctrlKey && evento.key === ',') {
      evento.preventDefault()
      configurando = true
    } else if (evento.ctrlKey && evento.key.toLowerCase() === 'n') {
      evento.preventDefault()
      abrirCaptura()
    } else if (evento.ctrlKey && evento.key.toLowerCase() === 'e') {
      evento.preventDefault()
      abrirEdicao()
    } else if (evento.ctrlKey && evento.key === 'Enter') {
      evento.preventDefault()
      void concluir()
    } else if (evento.ctrlKey && evento.key === 'ArrowRight') {
      evento.preventDefault()
      void pular()
    } else if (evento.ctrlKey && evento.key === 'ArrowLeft') {
      evento.preventDefault()
      void voltar()
    }
  }

  // ---- Barra compacta e menu da bandeja ----
  // A janela recolhe (Ctrl+M, botão Recolher, ou 1 s depois de perder o foco, se estiver ligado nas
  // Configurações): vira a barra de 56 px e depois encolhe para a mínima, só o anel. Quem muda o
  // tamanho é o processo principal.
  let compacto = $state(false)
  // Recolhida, a janela mostra só o anel (mínima); o mouse por cima abre a barra.
  let minima = $state(false)
  let recolherAoSair = $state(true)
  let esperandoParaRecolher: ReturnType<typeof setTimeout> | undefined

  function alternarCompacto(): void {
    void window.api.definirCompacto(!compacto)
  }

  function aoPerderOFoco(): void {
    clearTimeout(esperandoParaRecolher)
    if (!recolherAoSair) return
    esperandoParaRecolher = setTimeout(() => {
      // Não encolhe com um popup aberto, uma ação em andamento ou uma tela que pede decisão.
      const bloqueado = popupAberto || ocupado || !fila?.cofreAcessivel || removida !== null
      if (!document.hasFocus() && !bloqueado) void window.api.definirCompacto(true)
    }, 1000)
  }

  function aoGanharOFoco(): void {
    clearTimeout(esperandoParaRecolher)
  }

  function aoReceberComando(comando: ComandoDaBandeja): void {
    if (comando === 'concluir') void concluir()
    else if (comando === 'capturar') abrirCaptura()
    else if (comando === 'resumo') resumindo = true
    else configurando = true
  }

  // O que a barra compacta mostra.
  const textoDaBarra = $derived(
    relogio && estaNaPausa(relogio)
      ? 'Pausa'
      : relogio && estaNoBloco(relogio)
        ? nomeDoBloco(relogio)
        : (fila?.atual?.titulo ?? 'Nada em foco')
  )

  // Relê "recolher ao sair" quando você volta das Configurações (e ao abrir).
  $effect(() => {
    if (!configurando) {
      conferirAConfiguracao()
      void window.api.lerConfiguracoes().then((c) => (recolherAoSair = c.recolherAoPerderOFoco))
    }
  })

  // ---- Backup do dia (a tela de Configurações mostra o último e faz um novo) ----
  let erro = $state<string | null>(null)

  function aplicar(resultado: ResultadoDoBackup): void {
    erro = resultado.erro
  }

  function aoVoltarAoFoco(): void {
    // Com uma ação em andamento ou um popup aberto, não comparamos nada.
    if (ocupado || popupAberto) return
    void atualizarFila(true)
    conferirAConfiguracao()
  }

  // Ao abrir: lê a fila e faz o backup do dia se ainda não houve. Sempre que a janela volta
  // a ser a ativa (depois de você editar algo no Obsidian), a fila é lida de novo.
  // Na primeira abertura do dia, com itens da rotina por fazer, abre na tela da Rotina (parada, com
  // "Iniciar"). A fila é lida antes: é ela que prepara os itens de hoje a partir do Rotina.md.
  async function abrirNaRotinaDaManha(): Promise<void> {
    const primeira = await window.api.primeiraAberturaDoDia()
    if (!primeira) return
    await atualizarFila()
    const [itens, atual] = await Promise.all([window.api.lerRotinaDoDia(), window.api.lerRelogio()])
    if (deveAbrirNaRotina(primeira, itens, atual))
      relogio = await window.api.agirNoRelogio('rotina')
  }

  // ---- Tarefa que ficou em andamento de um dia anterior ----
  // Depois da rotina da manhã, o Orbi avisa e pergunta se quer continuar o relógio de onde parou.
  // Nunca restaura sozinho.
  let pendente = $state<Pendente | null>(null)
  let abertura = $state<'carregando' | 'pronta'>('carregando')
  let perguntouDoPendente = false

  async function prepararOPendente(): Promise<void> {
    await abrirNaRotinaDaManha()
    pendente = await window.api.lerPendente()
    abertura = 'pronta'
  }

  async function perguntarDoPendente(p: Pendente): Promise<void> {
    perguntouDoPendente = true
    await atualizarFila()
    const ordem = fila?.ordem ?? []
    if (!ordem.includes(p.tarefa.arquivo)) {
      // Concluída, apagada ou adiada fora do Orbi: não há o que continuar.
      pendente = null
      void window.api.descartarPendente()
      mostrarAviso(
        { texto: `A tarefa "${p.tarefa.titulo}" ficou pendente, mas já não está na fila.` },
        10
      )
      return
    }
    const descartar = (): void => {
      pendente = null
      void window.api.descartarPendente()
    }
    perguntando = {
      pergunta: 'Tarefa pendente de ontem',
      detalhe: `"${p.tarefa.titulo}" ficou em andamento, com ${formatarTempo(p.foco.restanteMs)} no relógio. Quer continuar de onde parou?`,
      rotuloDeConfirmar: 'Continuar',
      rotuloDeCancelar: 'Agora não',
      aoConfirmar: async () => {
        perguntando = null
        pendente = null
        // A tarefa vai para a frente da fila (as outras ficam depois dela) e o relógio volta pausado.
        puladas = (fila?.ordem ?? []).filter((arquivo) => arquivo !== p.tarefa.arquivo)
        await atualizarFila()
        relogio = await window.api.continuarPendente()
      },
      aoCancelar: descartar
    }
  }

  // Pergunta quando a abertura terminou e o relógio não está mais na rotina (nem em outro bloco).
  $effect(() => {
    if (!pendente || abertura !== 'pronta' || perguntouDoPendente) return
    if (!relogio || estaNoBloco(relogio) || popupAberto || !fila?.cofreAcessivel) return
    void perguntarDoPendente(pendente)
  })

  onMount(() => {
    void atualizarFila()
    void prepararOPendente()
    conferirAConfiguracao()
    void window.api.backupDoDia().then(aplicar)
    void window.api.lerRelogio().then((e) => {
      relogio = e
      if (e.pausadoPor === 'reinicio') mostrarAviso({ texto: AVISO_DE_REINICIO }, 10)
    })
    void window.api.lerLembretesAtivos().then((ativos) => (lembretes = ativos))
    const pararLembretes = window.api.aoMudarOsLembretes((ativos) => (lembretes = ativos))
    void window.api.lerFimDoDiaAtivo().then((a) => (fimDoDia = a))
    void window.api.lerCompacto().then((c) => (compacto = c))
    const pararCompacto = window.api.aoMudarOCompacto((c) => (compacto = c))
    void window.api.lerMinima().then((m) => (minima = m))
    const pararMinima = window.api.aoMudarAMinima((m) => (minima = m))
    const pararComandos = window.api.aoReceberComando(aoReceberComando)
    window.addEventListener('blur', aoPerderOFoco)
    window.addEventListener('focus', aoGanharOFoco)
    const pararFimDoDia = window.api.aoMudarOFimDoDia((a) => (fimDoDia = a))
    const parar = window.api.aoMudarORelogio((e) => (relogio = e))
    const pararSono = window.api.aoDormirORelogio(() => mostrarAviso({ texto: AVISO_DE_SONO }, 10))
    const intervalo = setInterval(() => (agoraMs = Date.now()), 250)
    window.addEventListener('focus', aoVoltarAoFoco)
    return () => {
      parar()
      pararLembretes()
      pararFimDoDia()
      pararCompacto()
      pararMinima()
      pararComandos()
      window.removeEventListener('blur', aoPerderOFoco)
      window.removeEventListener('focus', aoGanharOFoco)
      clearTimeout(esperandoParaRecolher)
      pararSono()
      clearInterval(intervalo)
      window.removeEventListener('focus', aoVoltarAoFoco)
      clearTimeout(temporizador)
    }
  })

  // O processo principal precisa saber qual tarefa está em foco: é nela que o pomodoro é somado.
  const arquivoEmFoco = $derived(fila?.atual?.arquivo ?? null)
  const tituloEmFoco = $derived(fila?.atual?.titulo ?? null)
  $effect(() => {
    void window.api.informarTarefaEmFoco(
      arquivoEmFoco && tituloEmFoco ? { arquivo: arquivoEmFoco, titulo: tituloEmFoco } : null
    )
  })

  // Ao aparecer uma tarefa nova em foco, o teclado já fica em "Concluir".
  let botaoConcluir = $state<HTMLButtonElement>()
  const chaveDaTarefa = $derived(fila?.atual?.arquivo ?? null)
  $effect(() => {
    if (chaveDaTarefa && !popupAberto) botaoConcluir?.focus()
  })
</script>

<svelte:window onkeydown={aoTeclar} onkeyup={aoSoltarTecla} />

{#if compacto}
  <Compacta
    texto={textoDaBarra}
    tempo={formatarTempo(relogio ? restanteAgora(relogio, agoraMs) : 0)}
    progresso={relogio ? calcularProgresso(relogio, agoraMs) : 0}
    pausa={relogio ? estaNaPausa(relogio) : false}
    bloco={relogio?.bloco === 'rotina' ? 'rotina' : relogio?.bloco ? 'refeicao' : null}
    {segurado}
    temAviso={lembretes.length > 0 || fimDoDia !== null}
    podeConcluir={!!fila?.atual && !(relogio && (estaNaPausa(relogio) || estaNoBloco(relogio)))}
    aoConcluir={() => void concluir()}
    {minima}
    aoExpandir={() => void window.api.definirCompacto(false)}
    aoMostrarABarra={() => void window.api.mostrarABarra()}
  />
{:else if fila && !fila.cofreAcessivel}
  <CofreInacessivel
    caminho={fila.cofre}
    aoTentarDeNovo={() => atualizarFila()}
    {aoEscolherOutraPasta}
  />
{:else if removida}
  <TarefaRemovida tarefa={removida} aoSeguir={seguirDaRemovida} aoRestaurar={restaurarRemovida} />
{:else if resumindo}
  <Resumo aoVoltar={fecharOResumo} />
{:else if atividadesDe}
  <Atividades
    chamado={atividadesDe}
    aoVoltar={(criadas) => {
      atividadesDe = null
      if (criadas > 0) {
        mostrarAviso(
          { texto: `${criadas} ${criadas === 1 ? 'atividade criada' : 'atividades criadas'}.` },
          6
        )
      }
      void atualizarFila()
    }}
  />
{:else if vendoHistorico}
  <Historico aoVoltar={() => (vendoHistorico = false)} />
{:else if vendoProjetos}
  <Projetos
    aoVoltar={() => {
      vendoProjetos = false
      void atualizarFila()
    }}
  />
{:else if configurando}
  <Configuracoes
    cofre={fila?.cofre ?? null}
    aoVoltar={() => (configurando = false)}
    aoTrocarPasta={aoEscolherOutraPasta}
  />
{:else}
  <!-- `inert`: com o popup aberto, nada do painel atrás recebe foco nem é lido pelo leitor de tela. -->
  <main class="tela" inert={popupAberto}>
    <Faixas
      {falhaAoSalvar}
      {erro}
      {camposInvalidos}
      {lembretes}
      {fimDoDia}
      {aviso}
      {ocupado}
      aoTentarSalvarDeNovo={tentarSalvarDeNovo}
      aoDescartarFalha={() => (falhaAoSalvar = null)}
      aoTentarOBackupDeNovo={tentarOBackupDeNovo}
      aoAbrirConfiguracoes={() => (configurando = true)}
      aoResponderAoLembrete={responderAoLembrete}
      aoResponderAoFimDoDia={responderAoFimDoDia}
      aoDesfazer={desfazer}
    />
    {#if relogio && estaNoBloco(relogio)}
      <Bloco
        {relogio}
        agora={agoraMs}
        depois={fila?.atual?.titulo ?? null}
        aoVoltar={voltarAoFocoDoRelogio}
        aoConcluirARotina={concluirARotina}
        aoFinalizar={sairDoBloco}
        aoPausar={alternarRelogioDoBloco}
        aoMudarItem={() => void atualizarFila()}
      />
    {:else if relogio && estaNaPausa(relogio)}
      <Pausa
        {relogio}
        agora={agoraMs}
        depois={fila?.atual?.titulo ?? null}
        aoVoltar={voltarAoFocoDoRelogio}
      />
    {:else}
      <PainelDeFoco
        {fila}
        {relogio}
        {agoraMs}
        {segurado}
        {troca}
        {anelFechado}
        {ocupado}
        bind:botaoConcluir
        aoEditar={abrirEdicao}
        aoAlternarRelogio={alternarRelogio}
        aoConcluir={concluir}
        aoPular={pular}
        aoVoltar={voltar}
        aoCapturar={abrirCaptura}
        aoEncerrarODia={() => (resumindo = true)}
      />
    {/if}

    <Atualizacao compacto />

    <Rodape
      {menuDeBlocos}
      {duracoes}
      {relogio}
      {ocupado}
      aoAlternarMenu={alternarMenuDeBlocos}
      aoIniciarBloco={iniciarBloco}
      aoVoltarAoPomodoro={sairDoBloco}
      aoCapturar={abrirCaptura}
      aoEncerrarODia={() => (resumindo = true)}
      aoAbrirProjetos={() => (vendoProjetos = true)}
      aoAbrirKanban={() => void window.api.abrirKanban()}
      aoAbrirHistorico={() => (vendoHistorico = true)}
      aoAbrirConfiguracoes={() => (configurando = true)}
    />
  </main>

  {#if perguntando}
    {@const p = perguntando}
    <Confirmar
      pergunta={p.pergunta}
      detalhe={p.detalhe}
      rotuloDeConfirmar={p.rotuloDeConfirmar}
      rotuloDeCancelar={p.rotuloDeCancelar}
      aoConfirmar={p.aoConfirmar}
      aoCancelar={() => {
        perguntando = null
        p.aoCancelar?.()
      }}
    />
  {/if}

  {#if capturando}
    <Captura aoSalvar={aoCapturar} aoFechar={() => (capturando = false)} />
  {/if}

  {#if editando && fila?.atual}
    {@const emEdicao = fila.atual}
    <Editar
      tarefa={emEdicao}
      aoSalvar={aoEditar}
      aoAdiar={(anterior) => aoAdiar(emEdicao, anterior)}
      aoAbrirAtividades={() => {
        editando = false
        atividadesDe = emEdicao
      }}
      aoFechar={() => (editando = false)}
    />
  {/if}
{/if}

<style>
  .tela {
    height: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    /* O aviso (toast) flutua sobre a janela, ancorado nesta caixa. */
    position: relative;
  }
</style>
