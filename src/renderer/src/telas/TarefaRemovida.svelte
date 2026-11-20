<!--
  Tela cheia: a tarefa em foco foi apagada (ou movida) fora do Orbi. O Orbi não segue sem uma
  decisão: restaurar a tarefa ou ir para a próxima. Só os campos podem ser restaurados; o texto
  das anotações não volta (ele pode estar na lixeira do Windows, na do Obsidian ou no backup).
-->
<script lang="ts">
  import type { Tarefa } from '../../../shared/tipos'

  interface Props {
    tarefa: Tarefa
    aoSeguir: () => void
    aoRestaurar: () => Promise<string | null>
  }
  let { tarefa, aoSeguir, aoRestaurar }: Props = $props()

  let erro = $state<string | null>(null)
  let ocupado = $state(false)

  async function restaurar(): Promise<void> {
    ocupado = true
    erro = await aoRestaurar()
    ocupado = false
  }
</script>

<main
  class="tela"
  role="alertdialog"
  aria-labelledby="removida-titulo"
  aria-describedby="removida-corpo"
>
  <div class="miolo">
    <p class="o-context">Orbi</p>
    <h1 class="o-title" id="removida-titulo">Esta tarefa não está mais no cofre.</h1>
    <p class="o-body" id="removida-corpo">
      "{tarefa.titulo}" foi apagada ou movida para fora das pastas do Orbi. Se restaurar, a tarefa
      volta com prioridade, prazo e status, mas sem as anotações.
    </p>
    {#if erro}
      <p class="o-body erro" role="alert">{erro}</p>
    {/if}
  </div>

  <div class="botoes">
    <button class="o-button o-button--primary" onclick={aoSeguir} disabled={ocupado}>
      Seguir para a próxima
    </button>
    <button class="o-button o-button--secondary" onclick={restaurar} disabled={ocupado}>
      Restaurar a tarefa
    </button>
  </div>
</main>

<style>
  .tela {
    height: 100%;
    box-sizing: border-box;
    padding: var(--space-8);
    display: flex;
    flex-direction: column;
  }
  .miolo {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: var(--space-4);
    min-height: 0;
  }
  .erro {
    color: var(--color-alert);
  }
  .botoes {
    margin-top: var(--space-6);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .botoes :global(.o-button) {
    width: 100%;
  }
</style>
