<!--
  Fim do dia: mostra o resumo de hoje e, com "Encerrar o dia", grava o Diário (Orbi/Diario/).
  Ver o resumo não grava nada; encerrar de novo reescreve só o bloco que o Orbi escreve.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { EstadoDoRelogio } from '../../../shared/relogio'
  import Confirmar from './Confirmar.svelte'
  import {
    descreverFoco,
    frasesDoResumo,
    frasesDosLembretes,
    type ResultadoDoEncerramento,
    type ResumoDoDia
  } from '../../../shared/resumo'

  interface Props {
    aoVoltar: () => void
  }
  let { aoVoltar }: Props = $props()

  let resumo = $state<ResumoDoDia | null>(null)
  let erro = $state<string | null>(null)
  let ocupado = $state(false)
  // Preenchido depois de encerrar: o arquivo do Diário.
  let gravadoEm = $state<string | null>(null)

  // Encerrar o dia com um pomodoro contando pergunta antes se pode interromper o foco.
  let relogio = $state<EstadoDoRelogio | null>(null)
  let perguntando = $state(false)

  function pedirOEncerramento(): void {
    if (relogio?.fase === 'foco' && relogio.correndo) perguntando = true
    else void encerrar()
  }

  onMount(() => {
    void window.api.lerRelogio().then((e) => (relogio = e))
    void window.api.resumoDoDia().then((r) => {
      if (r.ok) resumo = r.resumo
      else erro = r.erro
    })
  })

  async function encerrar(): Promise<void> {
    ocupado = true
    erro = null
    const r: ResultadoDoEncerramento = await window.api.encerrarODia()
    if (r.ok) {
      resumo = r.resumo
      gravadoEm = r.arquivo
    } else {
      erro = r.erro
    }
    ocupado = false
  }

  const lembretes = $derived(resumo ? frasesDosLembretes(resumo.lembretes) : '')
</script>

<main class="tela">
  <div class="miolo">
    <p class="o-context">{gravadoEm ? 'Dia encerrado' : 'Fim do dia'}</p>
    {#if resumo}
      <h1 class="o-title">{frasesDoResumo(resumo)}</h1>
      <ul class="lista" aria-label="Tempos do dia">
        <li>
          <span class="nome">Foco</span><span class="hora">
            {descreverFoco(resumo.focoMinutos)}
          </span>
        </li>
        <li>
          <span class="nome">Pausa</span><span class="hora">
            {descreverFoco(resumo.pausaMinutos)}
          </span>
        </li>
        <li>
          <span class="nome">Lanche</span><span class="hora">
            {descreverFoco(resumo.lancheMinutos)}
          </span>
        </li>
        <li>
          <span class="nome">Almoço</span><span class="hora">
            {descreverFoco(resumo.almocoMinutos)}
          </span>
        </li>
      </ul>
      {#if lembretes !== ''}
        <p class="o-body">Lembretes feitos: {lembretes}.</p>
      {/if}
      {#if resumo.backupFalhou}
        <p class="o-body">O backup de hoje falhou e ainda não foi refeito.</p>
      {/if}
      {#if resumo.tempoPorTarefa.length > 0}
        <p class="o-context">Tempo por tarefa</p>
        <ul class="lista" aria-label="Tempo por tarefa">
          {#each resumo.tempoPorTarefa as t (t.titulo)}
            <li>
              <span class="nome">{t.titulo}</span><span class="hora">
                {descreverFoco(t.minutos)}
              </span>
            </li>
          {/each}
        </ul>
      {/if}
      {#if resumo.tempoPorProjeto.length > 0}
        <p class="o-context">Tempo por projeto</p>
        <ul class="lista" aria-label="Tempo por projeto">
          {#each resumo.tempoPorProjeto as p (p.projeto ?? '')}
            <li>
              <span class="nome">{p.projeto ?? 'Sem projeto'}</span><span class="hora">
                {descreverFoco(p.minutos)}
              </span>
            </li>
          {/each}
        </ul>
      {/if}
      {#if resumo.concluidas.length > 0}
        <ul class="lista">
          {#each resumo.concluidas as t (t.arquivo)}
            <li><span class="nome">{t.titulo}</span><span class="hora">{t.hora}</span></li>
          {/each}
        </ul>
      {/if}
      {#if gravadoEm}
        <p class="o-body">Gravei o resumo no Diário: {gravadoEm}.</p>
      {/if}
    {:else if !erro}
      <p class="o-body">Calculando…</p>
    {/if}
    {#if erro}
      <p class="o-body erro" role="alert">{erro}</p>
    {/if}
  </div>

  <div class="botoes">
    {#if !gravadoEm}
      <button
        class="o-button o-button--primary"
        onclick={pedirOEncerramento}
        disabled={ocupado || !resumo}
      >
        Encerrar o dia
      </button>
    {/if}
    <button
      class="o-button"
      class:o-button--secondary={!gravadoEm}
      class:o-button--primary={gravadoEm}
      onclick={aoVoltar}
      disabled={ocupado}
    >
      {gravadoEm ? 'Voltar' : 'Voltar sem encerrar'}
    </button>
  </div>
</main>

{#if perguntando}
  <Confirmar
    pergunta="Interromper o foco?"
    detalhe="O tempo que falta fica guardado: amanhã o Orbi pergunta se você quer continuar de onde parou."
    rotuloDeConfirmar="Interromper e encerrar"
    rotuloDeCancelar="Voltar"
    aoConfirmar={() => {
      perguntando = false
      void encerrar()
    }}
    aoCancelar={() => (perguntando = false)}
  />
{/if}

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
    overflow-y: auto;
  }
  .lista {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .lista li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    min-height: var(--size-field);
    align-items: center;
    border-bottom: var(--border-width) solid var(--color-line);
  }
  .nome {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hora {
    font-size: 12px;
    line-height: 16px;
    color: var(--color-text-muted);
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
