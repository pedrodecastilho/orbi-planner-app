<!--
  A barra compacta (360 x 56): alça de arrastar, anel pequeno, tarefa, tempo e Concluir. Clicar na barra volta à janela
  cheia (ou Ctrl+M). Um ponto indica aviso esperando resposta.
-->
<script lang="ts">
  import { onDestroy } from 'svelte'
  import Anel from './Anel.svelte'

  interface Props {
    /** O que a barra mostra: o título da tarefa, ou "Pausa". */
    texto: string
    tempo: string
    progresso: number
    pausa: boolean
    /** O anel de um bloco do dia: violeta (rotina) ou rosa (lanche e almoço). */
    bloco?: 'rotina' | 'refeicao' | null
    segurado: boolean
    /** Há um aviso (lembrete, fim do dia) esperando resposta? */
    temAviso: boolean
    /** Pode concluir? (Só quando há uma tarefa em foco e fora da pausa.) */
    podeConcluir: boolean
    aoConcluir: () => void
    aoExpandir: () => void
    /** Versão mínima: só o anel, numa janela de 48 px. */
    minima?: boolean
    /** O mouse parou sobre o anel da mínima: pede a barra. */
    aoMostrarABarra?: () => void
  }
  let {
    texto,
    tempo,
    progresso,
    pausa,
    bloco = null,
    segurado,
    temAviso,
    podeConcluir,
    aoConcluir,
    aoExpandir,
    minima = false,
    aoMostrarABarra = () => {}
  }: Props = $props()

  // O mouse precisa ficar um instante sobre o anel para a barra abrir (passar de raspão não abre).
  const ESPERA_PARA_ABRIR = 150
  let esperandoParaAbrir: ReturnType<typeof setTimeout> | undefined
  function aoEntrarNoAnel(): void {
    clearTimeout(esperandoParaAbrir)
    esperandoParaAbrir = setTimeout(aoMostrarABarra, ESPERA_PARA_ABRIR)
  }
  function aoSairDoAnel(): void {
    clearTimeout(esperandoParaAbrir)
  }
  onDestroy(() => clearTimeout(esperandoParaAbrir))
</script>

{#if minima}
  <!-- A mínima: só o anel. A borda em volta é a faixa de arrastar; o anel abre a barra e, com clique, a janela. -->
  <div class="minima">
    <button
      class="anel-minimo"
      onclick={aoExpandir}
      onmouseenter={aoEntrarNoAnel}
      onmouseleave={aoSairDoAnel}
      title="Abrir (Ctrl+M)"
      aria-label="Abrir o Orbi"
    >
      <Anel {progresso} {tempo} legenda="" {pausa} {bloco} {segurado} compacto />
      {#if temAviso}
        <span class="o-dot ponto" role="img" aria-label="Aviso esperando"></span>
      {/if}
    </button>
  </div>
{:else}
  <div class="o-compact">
    <!-- A alça: arrastar por aqui move a janela (o resto da barra é clicável). -->
    <div class="alca" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
        <circle cx="9" cy="6" r="1.6" />
        <circle cx="15" cy="6" r="1.6" />
        <circle cx="9" cy="12" r="1.6" />
        <circle cx="15" cy="12" r="1.6" />
        <circle cx="9" cy="18" r="1.6" />
        <circle cx="15" cy="18" r="1.6" />
      </svg>
    </div>
    <button class="barra" onclick={aoExpandir} title="Abrir (Ctrl+M)" aria-label="Abrir o Orbi">
      <Anel {progresso} {tempo} legenda="" {pausa} {bloco} {segurado} compacto />
      <span class="o-compact__task">{texto}</span>
      {#if temAviso}
        <span class="o-dot" role="img" aria-label="Aviso esperando"></span>
      {/if}
      <span class="o-compact__time">{tempo}</span>
    </button>
    {#if podeConcluir}
      <button class="o-compact__ok" aria-label="Concluir" title="Concluir" onclick={aoConcluir}>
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
          <path vector-effect="non-scaling-stroke" d="M20 6 9 17l-5-5" />
        </svg>
      </button>
    {/if}
  </div>
{/if}

<style>
  /* A mínima: janela quadrada de 48 px; a faixa de 8 px em volta do anel arrasta a janela. */
  .minima {
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    padding: 8px;
    background: var(--color-bg);
    -webkit-app-region: drag;
  }
  .anel-minimo {
    position: relative;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    -webkit-app-region: no-drag;
  }
  .anel-minimo :global(.o-ring) {
    width: 32px;
    height: 32px;
  }
  .ponto {
    position: absolute;
    top: -2px;
    right: -2px;
  }
  /* Alça visível no canto esquerdo (24 px): arrasta a janela. Ocupa o lugar da margem esquerda. */
  .alca {
    flex: none;
    align-self: stretch;
    width: 24px;
    margin-left: calc(-1 * var(--space-3));
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--color-text-muted);
    cursor: move;
    -webkit-app-region: drag;
  }
  .barra {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    background: none;
    border: 0;
    padding: 0;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .barra :global(.o-ring) {
    width: 28px;
    height: 28px;
    flex: none;
  }
</style>
