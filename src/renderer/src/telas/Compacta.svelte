<!--
  A barra compacta (360 x 56): anel pequeno, tarefa, tempo e Concluir. Clicar na barra volta à janela
  cheia (ou Ctrl+M). Um ponto indica aviso esperando resposta.
-->
<script lang="ts">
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
    aoExpandir
  }: Props = $props()
</script>

<div class="o-compact">
  <!-- A alça: arrastar por aqui move a janela (o resto da barra é clicável). -->
  <div class="alca" aria-hidden="true"></div>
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

<style>
  .o-compact {
    position: relative;
  }
  /* Faixa do canto esquerdo (onde ficava a margem): arrasta a janela. */
  .alca {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: var(--space-3);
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
