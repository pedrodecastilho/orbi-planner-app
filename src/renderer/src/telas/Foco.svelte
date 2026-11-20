<!--
  Tela de foco: a tarefa de agora (a primeira da fila) e, embaixo, a próxima.
  Captura (Ctrl+N), conclui (Ctrl+Enter), pula (Ctrl+→) e edita (Ctrl+E ou clique no título),
  com aviso de 6 s e Desfazer onde cabe.
  A linha de backup no rodapé é provisória: na fatia 7 ela passa para a tela de Configurações.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { FilaDeFoco, InfoDoBackup, ResultadoDoBackup, Tarefa } from '../../../shared/tipos'
  import Captura from './Captura.svelte'
  import Editar from './Editar.svelte'
  import TarefaRemovida from './TarefaRemovida.svelte'
  import CofreInacessivel from './CofreInacessivel.svelte'
  import { descreverBackup } from '../backup'
  import { descreverPrazo, linhaDeContexto } from '../tarefa'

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
  const popupAberto = $derived(capturando || editando || removida !== null)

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

  // ---- Concluir e Pular ----
  let ocupado = $state(false)

  async function concluir(): Promise<void> {
    const tarefa = fila?.atual
    if (!tarefa || ocupado || popupAberto) return
    ocupado = true
    const resultado = await window.api.mudarStatus(tarefa.arquivo, 'concluida')
    if (resultado.ok) {
      const anterior = resultado.statusAnterior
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
    } else {
      mostrarAviso({ texto: resultado.erro }, 10)
    }
    await atualizarFila()
    ocupado = false
  }

  async function pular(): Promise<void> {
    const tarefa = fila?.atual
    if (!tarefa || ocupado || popupAberto || (fila?.naFila ?? 0) < 2) return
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
    await atualizarFila()
  }

  function aoTeclar(evento: KeyboardEvent): void {
    if (popupAberto) return
    if (evento.ctrlKey && evento.key.toLowerCase() === 'n') {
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

  // ---- Backup (provisório aqui) ----
  let ultimo = $state<InfoDoBackup | null>(null)
  let erro = $state<string | null>(null)
  let fazendo = $state(true)

  function aplicar(resultado: ResultadoDoBackup): void {
    ultimo = resultado.ultimo
    erro = resultado.erro
    fazendo = false
  }

  function aoVoltarAoFoco(): void {
    // Com uma ação em andamento ou um popup aberto, não comparamos nada.
    if (ocupado || popupAberto) return
    void atualizarFila(true)
  }

  // Ao abrir: lê a fila e faz o backup do dia se ainda não houve. Sempre que a janela volta
  // a ser a ativa (depois de você editar algo no Obsidian), a fila é lida de novo.
  onMount(() => {
    void atualizarFila()
    void window.api.backupDoDia().then(aplicar)
    window.addEventListener('focus', aoVoltarAoFoco)
    return () => {
      window.removeEventListener('focus', aoVoltarAoFoco)
      clearTimeout(temporizador)
    }
  })

  async function fazerAgora(): Promise<void> {
    fazendo = true
    aplicar(await window.api.fazerBackup())
  }

  const prazo = $derived(fila?.atual ? descreverPrazo(fila.atual.prazo, new Date()) : null)

  const situacao = $derived(
    fazendo ? 'Fazendo backup…' : erro ? erro : descreverBackup(ultimo, new Date())
  )

  // Ao aparecer uma tarefa nova em foco, o teclado já fica em "Concluir".
  let botaoConcluir = $state<HTMLButtonElement>()
  const chaveDaTarefa = $derived(fila?.atual?.arquivo ?? null)
  $effect(() => {
    if (chaveDaTarefa && !popupAberto) botaoConcluir?.focus()
  })
</script>

<svelte:window onkeydown={aoTeclar} />

{#if fila && !fila.cofreAcessivel}
  <CofreInacessivel
    caminho={fila.cofre}
    aoTentarDeNovo={() => atualizarFila()}
    {aoEscolherOutraPasta}
  />
{:else if removida}
  <TarefaRemovida tarefa={removida} aoSeguir={seguirDaRemovida} aoRestaurar={restaurarRemovida} />
{:else}
  <!-- `inert`: com o popup aberto, nada do painel atrás recebe foco nem é lido pelo leitor de tela. -->
  <main class="tela" inert={popupAberto}>
    {#if aviso}
      <div class="o-banner faixa" role="status">
        <span>{aviso.texto}</span>
        {#if aviso.desfazer}
          <div class="o-banner__actions">
            <button class="link" onclick={desfazer}>Desfazer</button>
          </div>
        {/if}
      </div>
    {/if}
    <div class="o-panel miolo">
      {#if fila?.atual}
        <div class="agora">
          <p class="o-context">{linhaDeContexto(fila.atual, fila.rotina)}</p>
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
              onclick={pular}
              disabled={ocupado || fila.naFila < 2}
              title="Ctrl+→"
            >
              Pular
            </button>
          </div>
        </div>
        {#if fila.proxima}
          <p class="o-next">Depois: {fila.proxima.titulo}</p>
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
        <button class="o-button o-button--primary" onclick={abrirCaptura}>Capturar tarefa</button>
      {:else}
        <p class="o-title">Nada em foco ainda.</p>
        <p class="o-body">Capture uma tarefa para começar.</p>
        <button class="o-button o-button--primary" onclick={abrirCaptura}>Capturar tarefa</button>
      {/if}
      {#if fila && fila.ignoradas > 0}
        <p class="o-body leitura">
          {fila.ignoradas === 1
            ? '1 nota em Tarefas não pôde ser lida.'
            : `${fila.ignoradas} notas em Tarefas não puderam ser lidas.`}
        </p>
      {/if}
    </div>

    <footer class="rodape">
      <span class="o-body" class:aviso={erro !== null} role="status">{situacao}</span>
      <div class="links">
        <button class="link" onclick={abrirCaptura}>Capturar tarefa (Ctrl+N)</button>
        <button class="link" onclick={fazerAgora} disabled={fazendo}>Fazer backup agora</button>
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
  }
  .miolo {
    flex: 1;
    justify-content: center;
  }
  /* A tarefa de agora fica no meio da janela; "Depois:" desce para o pé. */
  .agora {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-6);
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
  .links {
    display: flex;
    gap: var(--space-4);
  }
  .leitura {
    font-size: 12px;
    line-height: 16px;
  }
  .rodape {
    padding: var(--space-3) var(--space-8) var(--space-6);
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
