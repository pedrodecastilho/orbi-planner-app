<!--
  Tela de foco: a tarefa de agora (a primeira da fila) e, embaixo, a próxima.
  Captura (Ctrl+N), conclui (Ctrl+Enter), pula (Ctrl+→) e edita (Ctrl+E ou clique no título),
  com aviso de 6 s e Desfazer onde cabe.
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
  import Compacta from './Compacta.svelte'
  import type { ComandoDaBandeja } from '../../../shared/bandeja'
  import type { EstadoDoRelogio } from '../../../shared/relogio'
  import type { AvisoDoFimDoDia } from '../../../shared/resumo'
  import type { Configuracoes as DadosDaConfiguracao } from '../../../shared/configuracoes'
  import type { Bloco as NomeDoBloco } from '../../../shared/relogio'
  import type { LembreteAtivo, RespostaAoLembrete } from '../../../shared/lembretes'
  import { progresso as calcularProgresso, restanteAgora } from '../../../shared/relogio'
  import {
    AVISO_DE_REINICIO,
    AVISO_DE_SONO,
    contextoDoFocoPausado,
    duracaoPorExtenso,
    nomeDoBloco,
    estaNaPausa,
    estaNoBloco,
    estaSegurado,
    formatarTempo,
    legendaDoAnel
  } from '../relogio'
  import Anel from './Anel.svelte'
  import Bloco from './Bloco.svelte'
  import Pausa from './Pausa.svelte'
  import { descreverPrazo, linhaDeContexto } from '../tarefa'
  import { temposDaTroca, type FaseDaTroca } from '../troca'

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
  const popupAberto = $derived(
    capturando || editando || removida !== null || resumindo || configurando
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

  async function pular(): Promise<void> {
    const tarefa = fila?.atual
    if (!tarefa || ocupado || popupAberto || estaNoBloco(relogio) || (fila?.naFila ?? 0) < 2) return
    ocupado = true
    const antes = [...puladas]
    puladas = [...puladas.filter((arquivo) => arquivo !== tarefa.arquivo), tarefa.arquivo]
    mostrarAviso(
      {
        texto: `Pulada: ${tarefa.titulo}.`,
        desfazer: async () => {
          puladas = antes
          await atualizarFila()
        }
      },
      6
    )
    try {
      await sairDaTarefa(false)
      await atualizarFila()
      await entrarNaProxima()
    } finally {
      troca = 'repouso'
      ocupado = false
    }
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

  function iniciarBloco(bloco: NomeDoBloco): void {
    menuDeBlocos = false
    void window.api.agirNoRelogio(bloco).then((e) => (relogio = e))
  }

  function alternarRelogioDoBloco(): void {
    void window.api.agirNoRelogio('alternar').then((e) => (relogio = e))
  }

  function voltarAoFocoDoRelogio(): void {
    void window.api.agirNoRelogio('voltar').then((e) => (relogio = e))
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
    }
  }

  // ---- Barra compacta e menu da bandeja ----
  // A janela vira uma barra de 56 px (Ctrl+M, clique na barra, ou 1 s depois de perder o foco, se
  // estiver ligado nas Configurações). Quem muda o tamanho é o processo principal.
  let compacto = $state(false)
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
  onMount(() => {
    void atualizarFila()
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

  const prazo = $derived(fila?.atual ? descreverPrazo(fila.atual.prazo, new Date()) : null)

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
    aoExpandir={() => void window.api.definirCompacto(false)}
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
{:else if configurando}
  <Configuracoes
    cofre={fila?.cofre ?? null}
    aoVoltar={() => (configurando = false)}
    aoTrocarPasta={aoEscolherOutraPasta}
  />
{:else}
  <!-- `inert`: com o popup aberto, nada do painel atrás recebe foco nem é lido pelo leitor de tela. -->
  <main class="tela" inert={popupAberto}>
    {#if falhaAoSalvar}
      <div class="o-banner faixa lembrete" role="alert">
        <span class="o-dot" aria-hidden="true"></span>
        <span class="hora">
          Não consegui salvar "{falhaAoSalvar.tarefa.titulo}". Guardei a mudança.
        </span>
        <div class="o-banner__actions">
          <button class="link" onclick={tentarSalvarDeNovo} disabled={ocupado}>
            Tentar de novo
          </button>
          <button class="link" onclick={() => (falhaAoSalvar = null)}>Descartar</button>
        </div>
      </div>
    {/if}
    {#if erro}
      <div class="o-banner faixa lembrete" role="alert">
        <span class="o-dot" aria-hidden="true"></span>
        <span class="hora">O backup do cofre falhou.</span>
        <div class="o-banner__actions">
          <button class="link" onclick={tentarOBackupDeNovo}>Tentar de novo</button>
        </div>
      </div>
    {/if}
    {#if camposInvalidos.length > 0}
      <div class="o-banner faixa lembrete" role="alert">
        <span class="o-dot" aria-hidden="true"></span>
        <span class="hora">
          Valor inválido em Configuracoes.md ({camposInvalidos.join(', ')}). Usando o padrão.
        </span>
        <div class="o-banner__actions">
          <button class="link" onclick={() => (configurando = true)}>Configurações</button>
        </div>
      </div>
    {/if}
    {#if lembretes.length > 0}
      {@const lembrete = lembretes[0]}
      <div class="o-banner faixa lembrete" role="alert">
        <span
          class="o-chip"
          class:o-chip--hydrate={lembrete.categoria === 'agua'}
          class:o-chip--pause={lembrete.categoria !== 'agua'}
        >
          {lembrete.titulo}
        </span>
        <span class="hora">
          São {lembrete.hora}.{lembretes.length > 1 ? ` (+${lembretes.length - 1})` : ''}
        </span>
        <div class="o-banner__actions">
          <button class="link" onclick={() => responderAoLembrete(lembrete.id, 'feito')}>
            Feito
          </button>
          {#if lembrete.podeAdiar}
            <button class="link" onclick={() => responderAoLembrete(lembrete.id, 'adiar')}>
              Adiar 10 min
            </button>
          {/if}
        </div>
      </div>
    {/if}
    {#if fimDoDia}
      <div class="o-banner faixa lembrete" role="alert">
        <span class="o-chip o-chip--pause">Fim do dia</span>
        <span class="hora">Quer encerrar o dia?</span>
        <div class="o-banner__actions">
          <button class="link" onclick={() => responderAoFimDoDia('encerrar')}>Encerrar</button>
          {#if fimDoDia.podeAdiar}
            <button class="link" onclick={() => responderAoFimDoDia('depois')}>Mais tarde</button>
          {/if}
        </div>
      </div>
    {/if}
    {#if aviso}
      <div class="o-banner toast" role="status">
        <span>{aviso.texto}</span>
        {#if aviso.desfazer}
          <div class="o-banner__actions">
            <button class="link" onclick={desfazer}>Desfazer</button>
          </div>
        {/if}
      </div>
    {/if}
    {#if relogio && estaNoBloco(relogio)}
      <Bloco
        {relogio}
        agora={agoraMs}
        depois={fila?.atual?.titulo ?? null}
        aoVoltar={voltarAoFocoDoRelogio}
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
      <div class="o-panel miolo">
        {#if fila?.atual}
          <div
            class="agora"
            class:saindo={troca === 'saindo'}
            class:entrando={troca === 'entrando'}
          >
            <p class="o-context">
              {segurado && relogio?.fase === 'foco'
                ? contextoDoFocoPausado(relogio)
                : linhaDeContexto(fila.atual, fila.rotina)}
            </p>
            {#if relogio}
              <Anel
                progresso={anelFechado ? 1 : calcularProgresso(relogio, agoraMs)}
                tempo={formatarTempo(restanteAgora(relogio, agoraMs))}
                legenda={legendaDoAnel(relogio)}
                {segurado}
                animar={troca !== 'entrando'}
              />
            {/if}
            <button class="o-task titulo" onclick={abrirEdicao} title="Editar (Ctrl+E)">
              {fila.atual.titulo}
            </button>
            {#if prazo || fila.atual.prioridade === 'alta'}
              <div class="o-chips">
                {#if prazo}
                  <span class="o-chip" class:o-chip--overdue={prazo.vencido}>{prazo.texto}</span>
                {/if}
                {#if fila.atual.prioridade === 'alta'}
                  <span class="o-chip o-chip--focus">Prioridade alta</span>
                {/if}
              </div>
            {/if}
            <div class="o-actions acoes">
              {#if segurado}
                <button class="o-button o-button--primary" onclick={alternarRelogio} title="Espaço">
                  {relogio?.fase === 'parado' ? 'Iniciar foco' : 'Retomar'}
                </button>
                <button
                  class="o-button o-button--secondary"
                  bind:this={botaoConcluir}
                  onclick={concluir}
                  disabled={ocupado}
                  title="Ctrl+Enter"
                >
                  Concluir
                </button>
              {:else}
                <button
                  class="o-button o-button--primary"
                  bind:this={botaoConcluir}
                  onclick={concluir}
                  disabled={ocupado}
                  title="Ctrl+Enter"
                >
                  Concluir
                </button>
                <button
                  class="o-button o-button--secondary"
                  onclick={alternarRelogio}
                  disabled={ocupado}
                  title="Espaço"
                >
                  Pausar
                </button>
              {/if}
            </div>
          </div>
          {#if fila.proxima}
            <p class="o-next">Depois: {fila.proxima.titulo}</p>
          {/if}
          {#if fila.naFila >= 2}
            <button class="link" onclick={pular} disabled={ocupado} title="Ctrl+→">Pular</button>
          {/if}
        {:else if fila && fila.total > 0}
          <p class="o-title">Nada na fila agora.</p>
          <p class="o-body">
            {#if fila.adiadas > 0}
              {fila.adiadas === 1
                ? '1 tarefa ficou para amanhã.'
                : `${fila.adiadas} tarefas ficaram para amanhã.`}
            {:else}
              Todas as tarefas estão concluídas.
            {/if}
          </p>
          <button class="o-button o-button--primary" onclick={() => (resumindo = true)}>
            Encerrar o dia
          </button>
          <button class="o-button o-button--secondary" onclick={abrirCaptura}>
            Capturar tarefa
          </button>
        {:else}
          <p class="o-title">Nada em foco ainda.</p>
          <p class="o-body">Capture uma tarefa para começar.</p>
          <button class="o-button o-button--primary" onclick={abrirCaptura}>Capturar tarefa</button>
        {/if}
        {#if fila && fila.ignoradas > 0}
          <p class="o-body leitura">
            {fila.ignoradas === 1
              ? '1 nota do Orbi não pôde ser lida.'
              : `${fila.ignoradas} notas do Orbi não puderam ser lidas.`}
          </p>
        {/if}
      </div>
    {/if}

    <footer class="rodape">
      {#if menuDeBlocos}
        <div class="menu-de-blocos" role="menu" aria-label="Blocos do dia">
          {#each [{ id: 'rotina', nome: 'Rotina da manhã', min: duracoes?.rotinaMin }, { id: 'lanche', nome: 'Lanche', min: duracoes?.lancheMin }, { id: 'almoco', nome: 'Almoço', min: duracoes?.almocoMin }] as item (item.id)}
            <button
              class="item {item.id === 'rotina' ? 'rotina' : 'refeicao'}"
              role="menuitem"
              disabled={ocupado || estaNoBloco(relogio)}
              onclick={() => iniciarBloco(item.id as NomeDoBloco)}
            >
              <span class="ponto" aria-hidden="true"></span>
              <span>{item.nome}</span>
              <span class="duracao">{item.min ? duracaoPorExtenso(item.min) : ''}</span>
            </button>
          {/each}
          {#if relogio?.fase === 'foco' && relogio.correndo}
            <p class="o-body leitura">O pomodoro em andamento não será contado.</p>
          {/if}
        </div>
      {/if}
      <div class="links">
        <button class="link" onclick={alternarMenuDeBlocos} aria-expanded={menuDeBlocos}>
          Blocos
        </button>
        <button class="link" onclick={abrirCaptura} title="Ctrl+N">Capturar</button>
        <button class="link" onclick={() => (resumindo = true)}>Encerrar o dia</button>
        <button class="link" onclick={() => (configurando = true)} title="Ctrl+,">
          Configurações
        </button>
      </div>
    </footer>
  </main>

  {#if capturando}
    <Captura aoSalvar={aoCapturar} aoFechar={() => (capturando = false)} />
  {/if}

  {#if editando && fila?.atual}
    {@const emEdicao = fila.atual}
    <Editar
      tarefa={emEdicao}
      aoSalvar={aoEditar}
      aoAdiar={(anterior) => aoAdiar(emEdicao, anterior)}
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
  /* A janela tem pouca altura: o painel encolhe e, só se o título for muito longo, rola por dentro. */
  .miolo {
    flex: 1;
    min-height: 0;
    justify-content: center;
    padding-bottom: var(--space-4);
    overflow-y: auto;
  }
  /* A tarefa de agora fica no meio da janela; "Depois:" desce para o pé. */
  .agora {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-4);
    width: 100%;
  }
  .acoes {
    margin-top: var(--space-2);
  }
  /* O título é um botão (clicar abre a edição), mas com cara de texto. */
  .titulo {
    background: none;
    border: none;
    padding: 0;
    color: inherit;
    font: inherit;
    text-align: center;
    cursor: pointer;
  }
  .titulo:hover {
    text-decoration: underline;
    text-decoration-color: var(--color-line);
    text-underline-offset: 4px;
  }
  .titulo:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus-ring);
    outline-offset: 2px;
    border-radius: var(--radius-xs);
  }
  .faixa {
    margin: var(--space-4) var(--space-4) 0;
    width: auto;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }
  /* Aviso temporário (Concluída, Pulada...): flutua por cima do rodapé e não empurra a tela. */
  .toast {
    position: absolute;
    left: var(--space-4);
    right: var(--space-4);
    bottom: var(--space-4);
    z-index: 10;
    box-sizing: border-box;
    width: auto;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    font-size: 14px;
    line-height: 20px;
    background: var(--color-surface-raised);
    border: var(--border-width) solid var(--color-line);
    box-shadow: var(--shadow-float);
    animation: entrar-aviso var(--duration-enter) var(--ease-out);
  }
  @keyframes entrar-aviso {
    from {
      opacity: 0;
      transform: translateY(var(--distance-move));
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  /* A tarefa sai subindo (200 ms) e a próxima entra de baixo (300 ms). */
  .agora.saindo {
    opacity: 0;
    transform: translateY(calc(-1 * var(--distance-move)));
    transition:
      opacity var(--duration-exit) var(--ease-in),
      transform var(--duration-exit) var(--ease-in);
  }
  .agora.entrando {
    animation: entrar-tarefa var(--duration-enter) var(--ease-out);
  }
  @keyframes entrar-tarefa {
    from {
      opacity: 0;
      transform: translateY(var(--distance-move));
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  /* Com "reduzir animações": nada se desloca, só a opacidade muda (100 ms). */
  @media (prefers-reduced-motion: reduce) {
    .agora.saindo {
      transform: none;
      transition: opacity var(--duration-instant) var(--ease-in);
    }
    .agora.entrando {
      animation: entrar-tarefa-reduzido var(--duration-instant) var(--ease-out);
    }
    .toast {
      animation: entrar-tarefa-reduzido var(--duration-instant) var(--ease-out);
    }
  }
  @keyframes entrar-tarefa-reduzido {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
  .links {
    display: flex;
    gap: var(--space-3);
    white-space: nowrap;
  }
  .rodape {
    position: relative;
  }
  /* O menu de blocos flutua sobre a tela, logo acima do rodapé. */
  .menu-de-blocos {
    position: absolute;
    left: var(--space-4);
    right: var(--space-4);
    bottom: 100%;
    z-index: 10;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-2);
    background: var(--color-surface-raised);
    border: var(--border-width) solid var(--color-line);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-float);
  }
  .menu-de-blocos .item {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    background: none;
    border: none;
    border-radius: var(--radius-sm);
    font: inherit;
    font-size: 14px;
    line-height: 20px;
    color: var(--color-text);
    text-align: left;
    cursor: pointer;
  }
  .menu-de-blocos .item:hover:not(:disabled) {
    background: var(--color-surface);
  }
  .menu-de-blocos .item:disabled {
    color: var(--color-text-disabled);
    cursor: default;
  }
  .menu-de-blocos .item:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus-ring);
    outline-offset: 2px;
  }
  .menu-de-blocos .ponto {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
  .menu-de-blocos .rotina .ponto {
    background: var(--color-routine);
  }
  .menu-de-blocos .refeicao .ponto {
    background: var(--color-meal);
  }
  .menu-de-blocos .duracao {
    margin-left: auto;
    color: var(--color-text-muted);
  }
  .lembrete {
    flex-wrap: wrap;
  }
  .lembrete .hora {
    flex: 1;
  }
  .leitura {
    font-size: 12px;
    line-height: 16px;
  }
  .rodape {
    padding: var(--space-2) var(--space-4) var(--space-3);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    text-align: center;
  }
  .rodape .o-body {
    font-size: 12px;
    line-height: 16px;
  }
  .aviso {
    color: var(--color-alert);
  }
  .link {
    background: none;
    border: none;
    padding: var(--space-1);
    font: inherit;
    font-size: 12px;
    line-height: 16px;
    color: var(--color-accent-text);
    text-decoration: underline;
    cursor: pointer;
  }
  .link:disabled {
    color: var(--color-text-disabled);
    cursor: default;
  }
  .link:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus-ring);
    outline-offset: 2px;
  }
</style>
