<!--
  Tela de foco. Por enquanto só o estado vazio; a fila de tarefas chega na fatia 2.
  A linha de backup no rodapé é provisória: na fatia 7 ela passa para a tela de Configurações.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { InfoDoBackup, ResultadoDoBackup } from '../../../shared/tipos'
  import { descreverBackup } from '../backup'

  let ultimo = $state<InfoDoBackup | null>(null)
  let erro = $state<string | null>(null)
  let fazendo = $state(true)

  function aplicar(resultado: ResultadoDoBackup): void {
    ultimo = resultado.ultimo
    erro = resultado.erro
    fazendo = false
  }

  // Ao abrir: faz o backup do dia se ainda não houve.
  onMount(async () => aplicar(await window.api.backupDoDia()))

  async function fazerAgora(): Promise<void> {
    fazendo = true
    aplicar(await window.api.fazerBackup())
  }

  const situacao = $derived(
    fazendo ? 'Fazendo backup…' : erro ? erro : descreverBackup(ultimo, new Date())
  )
</script>

<main class="tela">
  <div class="o-panel miolo">
    <p class="o-title">Nada em foco ainda.</p>
    <p class="o-body">Capture uma tarefa para começar.</p>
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
