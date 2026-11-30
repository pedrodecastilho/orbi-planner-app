<!--
  A tela de um bloco do dia (rotina, lanche ou almoço): uma contagem por duração que você iniciou.
  Lanche e almoço: só "Voltar ao foco agora". Rotina: "Concluir rotina" e Pausar.
-->
<script lang="ts">
  import type { EstadoDoRelogio } from '../../../shared/relogio'
  import { progresso as calcularProgresso, restanteAgora } from '../../../shared/relogio'
  import {
    formatarTempo,
    fraseDoBloco,
    legendaDoAnel,
    nomeDoBloco,
    rodapeDoBloco
  } from '../relogio'
  import Anel from './Anel.svelte'

  interface Props {
    relogio: EstadoDoRelogio
    /** "agora" em ms, atualizado a cada instante pela tela de foco. */
    agora: number
    /** Título da tarefa que vem depois do bloco (ou null se não há). */
    depois: string | null
    aoVoltar: () => void
    aoPausar: () => void
  }
  let { relogio, agora, depois, aoVoltar, aoPausar }: Props = $props()

  const rotina = $derived(relogio.bloco === 'rotina')
</script>

<div class="o-panel bloco">
  <p class="o-context">{nomeDoBloco(relogio)}</p>
  <Anel
    progresso={calcularProgresso(relogio, agora)}
    tempo={formatarTempo(restanteAgora(relogio, agora))}
    legenda={legendaDoAnel(relogio)}
    bloco={rotina ? 'rotina' : 'refeicao'}
    segurado={!relogio.correndo}
  />
  <p class="o-task">{fraseDoBloco(relogio)}</p>
  <div class="o-actions">
    {#if rotina}
      <button class="o-button o-button--primary" onclick={aoVoltar}>Concluir rotina</button>
      <button class="o-button o-button--secondary" onclick={aoPausar}>
        {relogio.correndo ? 'Pausar' : 'Retomar'}
      </button>
    {:else}
      <button class="o-button o-button--secondary" onclick={aoVoltar}>Voltar ao foco agora</button>
    {/if}
  </div>
  <p class="o-next">
    {rodapeDoBloco(relogio)}{depois ? ` · Depois: ${depois}` : ''}
  </p>
</div>

<style>
  .bloco {
    flex: 1;
    min-height: 0;
    justify-content: center;
    gap: var(--space-3);
    padding-bottom: var(--space-2);
    overflow-y: auto;
  }
  .bloco .o-next {
    margin-top: 0;
  }
</style>
