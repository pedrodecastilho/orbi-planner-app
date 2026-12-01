<!--
  A barra de título própria (a janela não usa a moldura do Windows): o nome, uma área para arrastar
  a janela e os botões Recolher (a janela vira a barra compacta) e Fechar (que esconde na bandeja; o relógio continua).
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import { horaDoFim } from '../../../shared/reuniao'

  // Até quando o modo reunião vale (ou null). Some sozinho quando o tempo acaba.
  let reuniaoAte = $state<number | null>(null)
  let acabar: ReturnType<typeof setTimeout> | undefined

  function guardar(ate: number | null): void {
    clearTimeout(acabar)
    reuniaoAte = ate
    if (ate !== null) acabar = setTimeout(() => (reuniaoAte = null), Math.max(0, ate - Date.now()))
  }

  onMount(() => {
    void window.api.lerReuniaoAte().then(guardar)
    const parar = window.api.aoMudarAReuniao(guardar)
    return () => {
      parar()
      clearTimeout(acabar)
    }
  })
</script>

<header class="barra-da-janela">
  <span class="nome">
    Orbi{reuniaoAte !== null ? ` · modo reunião até ${horaDoFim(reuniaoAte)}` : ''}
  </span>
  <span class="controles">
    <button
      class="o-icon-button"
      aria-label="Recolher"
      title="Recolher para a barra (Ctrl+M)"
      onclick={() => void window.api.recolherJanela()}
    >
      <svg
        class="o-icon-sm"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path vector-effect="non-scaling-stroke" d="M5 12h14" />
      </svg>
    </button>
    <button
      class="o-icon-button"
      aria-label="Esconder na bandeja"
      title="Esconder na bandeja (o relógio continua)"
      onclick={() => void window.api.esconderJanela()}
    >
      <svg
        class="o-icon-sm"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path vector-effect="non-scaling-stroke" d="M18 6 6 18M6 6l12 12" />
      </svg>
    </button>
  </span>
</header>

<style>
  .barra-da-janela {
    height: 32px;
    flex: none;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-left: var(--space-3);
    font-size: 12px;
    line-height: 16px;
    color: var(--color-text-muted);
    /* A barra toda arrasta a janela; só os botões respondem ao clique. */
    -webkit-app-region: drag;
  }
  .controles {
    display: flex;
    -webkit-app-region: no-drag;
  }
</style>
