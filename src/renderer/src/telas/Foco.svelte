<!--
  Tela de foco: a tarefa de agora (a primeira da fila) e, embaixo, a próxima.
  Nesta etapa a tela só MOSTRA; concluir, pular e capturar chegam nas próximas.
  A linha de backup no rodapé é provisória: na fatia 7 ela passa para a tela de Configurações.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { FilaDeFoco, InfoDoBackup, ResultadoDoBackup } from '../../../shared/tipos'
  import { descreverBackup } from '../backup'
  import { descreverPrazo, linhaDeContexto } from '../tarefa'

  let fila = $state<FilaDeFoco | null>(null)

  // Relê as tarefas do cofre. O Obsidian pode ter mudado os arquivos desde a última vez.
  async function atualizarFila(): Promise<void> {
    fila = await window.api.lerFila()
  }

  let ultimo = $state<InfoDoBackup | null>(null)
  let erro = $state<string | null>(null)
  let fazendo = $state(true)

  function aplicar(resultado: ResultadoDoBackup): void {
    ultimo = resultado.ultimo
    erro = resultado.erro
    fazendo = false
  }

  // Ao abrir: lê a fila e faz o backup do dia se ainda não houve. Sempre que a janela volta
  // a ser a ativa (depois de você editar algo no Obsidian), a fila é lida de novo.
  onMount(() => {
    void atualizarFila()
    void window.api.backupDoDia().then(aplicar)
    window.addEventListener('focus', atualizarFila)
    return () => window.removeEventListener('focus', atualizarFila)
  })

  async function fazerAgora(): Promise<void> {
    fazendo = true
    aplicar(await window.api.fazerBackup())
  }

  const prazo = $derived(fila?.atual ? descreverPrazo(fila.atual.prazo, new Date()) : null)

  const situacao = $derived(
    fazendo ? 'Fazendo backup…' : erro ? erro : descreverBackup(ultimo, new Date())
  )
</script>

<main class="tela">
  <div class="o-panel miolo">
    {#if fila?.atual}
      <div class="agora">
        <p class="o-context">{linhaDeContexto(fila.atual)}</p>
        <p class="o-task">{fila.atual.titulo}</p>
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
      </div>
      {#if fila.proxima}
        <p class="o-next">Depois: {fila.proxima.titulo}</p>
      {/if}
    {:else if fila && fila.total > 0}
      <p class="o-title">Nada na fila agora.</p>
      <p class="o-body">Todas as tarefas estão concluídas.</p>
    {:else}
      <p class="o-title">Nada em foco ainda.</p>
      <p class="o-body">Capture uma tarefa para começar.</p>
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
    <button class="link" onclick={fazerAgora} disabled={fazendo}>Fazer backup agora</button>
  </footer>
</main>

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
