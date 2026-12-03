<!--
  A tela de um bloco do dia (rotina, lanche ou almoço): uma contagem por duração que você iniciou.
  Antes de iniciar: "Iniciar" e "Voltar ao pomodoro". Depois, lanche e almoço: "Voltar ao foco" (que
  pergunta se quer finalizar); rotina: "Concluir rotina" e Pausar.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import { blocoNaoIniciado, type EstadoDoRelogio } from '../../../shared/relogio'
  import type { ItemDaRotinaDoDia } from '../../../shared/tipos'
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
    /** Desiste de um bloco que não começou e volta ao pomodoro. */
    aoVoltar: () => void
    /** Conclui a rotina (botão ou último item marcado): volta ao pomodoro e toca o sino, uma vez. */
    aoConcluirARotina: () => void
    /** Lanche ou almoço em andamento: a tela de foco pergunta "Finalizar ...?". */
    aoFinalizar: () => void
    /** "Iniciar" (antes de começar), "Pausar" e "Retomar" (rotina). */
    aoPausar: () => void
    /** Um item da rotina foi marcado ou desmarcado (a tela de foco relê a fila). */
    aoMudarItem: () => void
  }
  let {
    relogio,
    agora,
    depois,
    aoVoltar,
    aoConcluirARotina,
    aoFinalizar,
    aoPausar,
    aoMudarItem
  }: Props = $props()

  const naoIniciado = $derived(blocoNaoIniciado(relogio))

  const rotina = $derived(relogio.bloco === 'rotina')

  // Os itens de hoje do Rotina.md. Marcar um item conclui a nota dele (e ele entra no resumo do dia).
  let itens = $state<ItemDaRotinaDoDia[]>([])
  let salvando = $state(false)
  let erro = $state<string | null>(null)

  onMount(() => {
    if (rotina) void window.api.lerRotinaDoDia().then((lista) => (itens = lista))
  })

  async function marcar(item: ItemDaRotinaDoDia): Promise<void> {
    if (salvando) return
    salvando = true
    // Marcar um item é silencioso: o sino toca ao concluir a rotina.
    const resultado = await window.api.mudarStatus(
      item.arquivo,
      item.concluida ? 'pendente' : 'concluida',
      true
    )
    if (resultado.ok) {
      erro = null
      itens = await window.api.lerRotinaDoDia()
      aoMudarItem()
      // O último item marcado conclui a rotina sozinho.
      if (itens.length > 0 && itens.every((i) => i.concluida)) aoConcluirARotina()
    } else {
      erro = resultado.erro
    }
    salvando = false
  }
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
  {#if rotina && itens.length > 0}
    <ul class="itens" aria-label="Itens da rotina">
      {#each itens as item (item.arquivo)}
        <li>
          <label class="item" class:feito={item.concluida}>
            <input
              type="checkbox"
              checked={item.concluida}
              disabled={salvando}
              onchange={() => marcar(item)}
            />
            <span>{item.titulo}</span>
          </label>
        </li>
      {/each}
    </ul>
    {#if erro}
      <p class="o-body leitura" role="alert">{erro}</p>
    {/if}
  {/if}
  <div class="o-actions">
    {#if naoIniciado}
      <button class="o-button o-button--primary" onclick={aoPausar}>Iniciar</button>
      <button class="o-button o-button--secondary" onclick={aoVoltar}>Voltar ao pomodoro</button>
    {:else if rotina}
      <button class="o-button o-button--primary" onclick={aoConcluirARotina}>
        Concluir rotina
      </button>
      <button class="o-button o-button--secondary" onclick={aoPausar}>
        {relogio.correndo ? 'Pausar' : 'Retomar'}
      </button>
    {:else}
      <button class="o-button o-button--secondary" onclick={aoFinalizar}>Voltar ao foco</button>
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
  .itens {
    list-style: none;
    margin: 0;
    padding: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .item {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-1) var(--space-2);
    font-size: 14px;
    line-height: 20px;
    cursor: pointer;
  }
  .item input {
    accent-color: var(--color-routine);
    width: 16px;
    height: 16px;
    margin: 0;
  }
  .item.feito span {
    color: var(--color-text-muted);
    text-decoration: line-through;
  }
  .leitura {
    font-size: 12px;
    line-height: 16px;
  }
  .bloco .o-next {
    margin-top: 0;
  }
</style>
