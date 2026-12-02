<!--
  Uma pergunta rápida com duas respostas ("Interromper o foco?", "Finalizar lanche?"). Aparece como
  popup por cima da tela; Esc ou clicar fora cancela.
-->
<script lang="ts">
  import { onMount } from 'svelte'

  interface Props {
    pergunta: string
    /** Uma frase com o que acontece se confirmar (opcional). */
    detalhe?: string
    rotuloDeConfirmar: string
    rotuloDeCancelar: string
    aoConfirmar: () => void
    aoCancelar: () => void
  }
  let {
    pergunta,
    detalhe = '',
    rotuloDeConfirmar,
    rotuloDeCancelar,
    aoConfirmar,
    aoCancelar
  }: Props = $props()

  let botaoConfirmar = $state<HTMLButtonElement>()
  onMount(() => botaoConfirmar?.focus())

  function aoTeclar(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      evento.preventDefault()
      aoCancelar()
    }
  }
</script>

<div class="fundo" role="presentation" onclick={aoCancelar}></div>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="o-popup popup"
  role="alertdialog"
  aria-modal="true"
  aria-labelledby="confirmar-pergunta"
  tabindex="-1"
  onkeydown={aoTeclar}
>
  <p class="o-title pergunta" id="confirmar-pergunta">{pergunta}</p>
  {#if detalhe}
    <p class="o-body">{detalhe}</p>
  {/if}
  <div class="acoes">
    <button type="button" class="o-button o-button--secondary" onclick={aoCancelar}>
      {rotuloDeCancelar}
    </button>
    <button
      type="button"
      class="o-button o-button--primary"
      bind:this={botaoConfirmar}
      onclick={aoConfirmar}
    >
      {rotuloDeConfirmar}
    </button>
  </div>
</div>

<style>
  /* O painel atrás esmaece (nível 2 do design system: só o popup fica "em cima"). */
  .fundo {
    position: fixed;
    inset: 0;
    background: var(--color-bg);
    opacity: 0.72;
  }
  .popup {
    position: fixed;
    top: var(--space-8);
  }
  .pergunta {
    margin: 0;
  }
  .acoes {
    display: flex;
    gap: var(--space-2);
  }
  .acoes :global(.o-button) {
    flex: 1;
  }
</style>
