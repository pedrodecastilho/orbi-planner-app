<!--
  O painel de foco: a tarefa de agora com o anel, os botões por estado, "Depois:" e os estados
  vazios (fila acabou, nada em foco ainda). Quem decide o que fazer é a tela de foco (Foco.svelte).
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { FilaDeFoco } from '../../../shared/tipos'
  import { atendimentoDaConfiguracao, ATENDIMENTO_PADRAO, situacaoDoSla } from '../../../shared/sla'
  import type { EstadoDoRelogio } from '../../../shared/relogio'
  import { progresso as calcularProgresso, restanteAgora } from '../../../shared/relogio'
  import { contextoDoFocoPausado, formatarTempo, legendaDoAnel } from '../relogio'
  import {
    descreverEstimativa,
    descreverHoraDaRotina,
    descreverPrazo,
    linhaDeContexto
  } from '../tarefa'
  import type { FaseDaTroca } from '../troca'
  import Anel from './Anel.svelte'

  interface Props {
    fila: FilaDeFoco | null
    relogio: EstadoDoRelogio | null
    /** "agora" em ms, atualizado a cada instante pela tela de foco. */
    agoraMs: number
    segurado: boolean
    troca: FaseDaTroca
    anelFechado: boolean
    ocupado: boolean
    /** O botão Concluir (a tela de foco põe o teclado nele quando entra uma tarefa nova). */
    botaoConcluir?: HTMLButtonElement
    aoEditar: () => void
    aoAlternarRelogio: () => void
    aoConcluir: () => void
    aoPular: () => void
    aoVoltar: () => void
    aoCapturar: () => void
    aoEncerrarODia: () => void
  }
  let {
    fila,
    relogio,
    agoraMs,
    segurado,
    troca,
    anelFechado,
    ocupado,
    botaoConcluir = $bindable(),
    aoEditar,
    aoAlternarRelogio,
    aoConcluir,
    aoPular,
    aoVoltar,
    aoCapturar,
    aoEncerrarODia
  }: Props = $props()

  // O horário de atendimento (das Configurações) para contar o SLA do chamado.
  let atendimento = $state(ATENDIMENTO_PADRAO)
  onMount(() => {
    void window.api.lerConfiguracoes().then((c) => (atendimento = atendimentoDaConfiguracao(c)))
  })
  // O SLA é do chamado: a atividade mostra o do chamado dela.
  const dadosDoSla = $derived(fila?.atual?.chamado ?? fila?.atividade?.chamado ?? null)
  const sla = $derived(
    dadosDoSla
      ? situacaoDoSla(dadosDoSla.abertoEm, dadosDoSla.slaHoras, atendimento, new Date(agoraMs))
      : null
  )

  const hora = $derived(
    fila?.atual?.rotina ? descreverHoraDaRotina(fila.atual.rotina.hora, new Date(agoraMs)) : null
  )
  const estimativa = $derived(fila?.atual ? descreverEstimativa(fila.atual) : null)
  const prazo = $derived(fila?.atual ? descreverPrazo(fila.atual.prazo, new Date()) : null)
</script>

<div class="o-panel miolo">
  {#if fila?.atual}
    <div class="agora" class:saindo={troca === 'saindo'} class:entrando={troca === 'entrando'}>
      <p class="o-context">
        {segurado && relogio?.fase === 'foco'
          ? contextoDoFocoPausado(relogio)
          : linhaDeContexto(fila.atual, fila.rotina, fila.atividade)}
      </p>
      {#if relogio}
        <Anel
          progresso={anelFechado ? 1 : calcularProgresso(relogio, agoraMs)}
          tempo={formatarTempo(restanteAgora(relogio, agoraMs))}
          legenda={legendaDoAnel(relogio)}
          {segurado}
          animar={troca !== 'entrando'}
        />
      {/if}
      <div class="linha-da-tarefa">
        <button
          class="o-icon-button"
          aria-label="Tarefa anterior"
          title="Tarefa anterior (Ctrl+←)"
          onclick={aoVoltar}
          disabled={ocupado || fila.naFila < 2}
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
            <path vector-effect="non-scaling-stroke" d="m15 18-6-6 6-6" />
          </svg>
        </button>
        <button class="o-task titulo" onclick={aoEditar} title="Editar (Ctrl+E)">
          {fila.atual.titulo}
        </button>
        <button
          class="o-icon-button"
          aria-label="Próxima tarefa"
          title="Próxima tarefa (Ctrl+→)"
          onclick={aoPular}
          disabled={ocupado || fila.naFila < 2}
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
            <path vector-effect="non-scaling-stroke" d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </div>
      {#if hora || sla || fila.atividade || prazo || estimativa || fila.atual.prioridade === 'alta'}
        <div class="o-chips">
          {#if hora}
            <span class="o-chip" class:o-chip--pause={hora.atrasado}>{hora.texto}</span>
          {/if}
          {#if sla}
            <span
              class="o-chip"
              class:o-chip--pause={sla.nivel === 'atencao'}
              class:o-chip--overdue={sla.nivel === 'vencido'}
              class:o-chip--focus={sla.nivel === 'normal'}
            >
              {sla.texto}
            </span>
          {/if}
          {#if fila.atividade}
            <span class="o-chip">
              Atividade {fila.atividade.posicao} de {fila.atividade.total}
            </span>
          {/if}
          {#if prazo}
            <span class="o-chip" class:o-chip--overdue={prazo.vencido}>{prazo.texto}</span>
          {/if}
          {#if estimativa}
            <span class="o-chip">{estimativa}</span>
          {/if}
          {#if fila.atual.prioridade === 'alta'}
            <span class="o-chip o-chip--focus">Prioridade alta</span>
          {/if}
        </div>
      {/if}
      <div class="o-actions acoes">
        {#if segurado}
          <button class="o-button o-button--primary" onclick={aoAlternarRelogio} title="Espaço">
            {relogio?.fase === 'parado' ? 'Iniciar foco' : 'Retomar'}
          </button>
          <button
            class="o-button o-button--secondary"
            bind:this={botaoConcluir}
            onclick={aoConcluir}
            disabled={ocupado}
            title="Ctrl+Enter"
          >
            Concluir
          </button>
        {:else}
          <button
            class="o-button o-button--primary"
            bind:this={botaoConcluir}
            onclick={aoConcluir}
            disabled={ocupado}
            title="Ctrl+Enter"
          >
            Concluir
          </button>
          <button
            class="o-button o-button--secondary"
            onclick={aoAlternarRelogio}
            disabled={ocupado}
            title="Espaço"
          >
            Pausar
          </button>
        {/if}
      </div>
    </div>
    {#if fila.proxima}
      <p class="o-next">Depois: {fila.proxima.titulo}</p>
    {/if}
  {:else if fila && fila.total > 0}
    <p class="o-title">Nada na fila agora.</p>
    <p class="o-body">
      {#if fila.adiadas > 0}
        {fila.adiadas === 1
          ? '1 tarefa ficou para amanhã.'
          : `${fila.adiadas} tarefas ficaram para amanhã.`}
      {:else}
        Todas as tarefas estão concluídas.
      {/if}
    </p>
    <button class="o-button o-button--primary" onclick={aoEncerrarODia}> Encerrar o dia </button>
    <button class="o-button o-button--secondary" onclick={aoCapturar}> Capturar tarefa </button>
  {:else}
    <p class="o-title">Nada em foco ainda.</p>
    <p class="o-body">Capture uma tarefa para começar.</p>
    <button class="o-button o-button--primary" onclick={aoCapturar}>Capturar tarefa</button>
  {/if}
  {#if fila && fila.ignoradas > 0}
    <p class="o-body leitura">
      {fila.ignoradas === 1
        ? '1 nota do Orbi não pôde ser lida.'
        : `${fila.ignoradas} notas do Orbi não puderam ser lidas.`}
    </p>
  {/if}
</div>

<style>
  /* A janela tem pouca altura: o painel encolhe e, só se o título for muito longo, rola por dentro. */
  .miolo {
    flex: 1;
    min-height: 0;
    justify-content: center;
    padding-bottom: var(--space-3);
    /* Pouco espaço entre a tarefa, o "Depois:" e o Pular: com título de 3 linhas tudo ainda cabe. */
    gap: var(--space-3);
    overflow-y: auto;
  }
  /* A tarefa de agora fica no meio da janela; "Depois:" desce para o pé. */
  .agora {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
    width: 100%;
    /* Anel um pouco menor aqui (176 -> 168), para a tela cheia caber sem rolar. */
    --size-ring: 168px;
  }
  .acoes {
    margin-top: var(--space-2);
  }
  /* O título é um botão (clicar abre a edição), mas com cara de texto. */
  .titulo {
    background: none;
    border: none;
    padding: 0;
    color: inherit;
    font: inherit;
    text-align: center;
    cursor: pointer;
  }
  .titulo:hover {
    text-decoration: underline;
    text-decoration-color: var(--color-line);
    text-underline-offset: 4px;
  }
  .titulo:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus-ring);
    outline-offset: 2px;
    border-radius: var(--radius-xs);
  }
  /* A tarefa sai subindo (200 ms) e a próxima entra de baixo (300 ms). */
  .agora.saindo {
    opacity: 0;
    transform: translateY(calc(-1 * var(--distance-move)));
    transition:
      opacity var(--duration-exit) var(--ease-in),
      transform var(--duration-exit) var(--ease-in);
  }
  .agora.entrando {
    animation: entrar-tarefa var(--duration-enter) var(--ease-out);
  }
  @keyframes entrar-tarefa {
    from {
      opacity: 0;
      transform: translateY(var(--distance-move));
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  /* Com "reduzir animações": nada se desloca, só a opacidade muda (100 ms). */
  @media (prefers-reduced-motion: reduce) {
    .agora.saindo {
      transform: none;
      transition: opacity var(--duration-instant) var(--ease-in);
    }
    .agora.entrando {
      animation: entrar-tarefa-reduzido var(--duration-instant) var(--ease-out);
    }
  }
  @keyframes entrar-tarefa-reduzido {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
  .leitura {
    font-size: 12px;
    line-height: 16px;
  }
  /* O título da tarefa com as setas de trocar de tarefa nas laterais. */
  .linha-da-tarefa {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-1);
    width: 100%;
  }
</style>
