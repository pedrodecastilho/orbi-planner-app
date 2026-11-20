<!--
  As telas da pausa. "Pausa" (descansando, pode encurtar) e "Pausa terminou" (o relógio espera
  você voltar). Só uma ação: voltar ao foco.
-->
<script lang="ts">
  import type { EstadoDoRelogio } from '../../../shared/relogio'
  import { progresso as calcularProgresso, restanteAgora } from '../../../shared/relogio'
  import {
    contextoDaPausa,
    formatarTempo,
    fraseDaPausa,
    legendaDoAnel,
    rodapeDaPausa
  } from '../relogio'
  import Anel from './Anel.svelte'

  interface Props {
    relogio: EstadoDoRelogio
    /** "agora" em ms, atualizado a cada instante pela tela de foco. */
    agora: number
    /** Título da tarefa que vem depois da pausa (ou null se não há). */
    depois: string | null
    aoVoltar: () => void
  }
  let { relogio, agora, depois, aoVoltar }: Props = $props()

  const esperando = $derived(relogio.fase === 'espera-volta')
</script>

<div class="o-panel pausa">
  <p class="o-context">{contextoDaPausa(relogio)}</p>
  <Anel
    progresso={calcularProgresso(relogio, agora)}
    tempo={formatarTempo(restanteAgora(relogio, agora))}
    legenda={legendaDoAnel(relogio)}
    pausa
  />
  <p class="o-task">{fraseDaPausa(relogio)}</p>
  {#if depois}
    <div class="o-chips">
      <span class="o-chip o-chip--pause">Depois: {depois}</span>
    </div>
  {/if}
  <div class="o-actions">
    <button
      class="o-button"
      class:o-button--primary={esperando}
      class:o-button--secondary={!esperando}
      onclick={aoVoltar}
    >
      {esperando ? 'Voltar ao foco' : 'Voltar ao foco agora'}
    </button>
  </div>
  <p class="o-next">{rodapeDaPausa(relogio)}</p>
</div>

<style>
  .pausa {
    flex: 1;
    min-height: 0;
    justify-content: center;
    gap: var(--space-4);
    padding-bottom: var(--space-4);
    overflow-y: auto;
  }
  .pausa .o-next {
    margin-top: 0;
  }
</style>
