<!--
  O aviso da atualização automática. Na tela de foco (`compacto`) só aparece quando a versão nova já
  foi baixada, numa linha só. Nas Configurações (`compacto` desligado) mostra sempre a versão atual.
  O botão reinicia o Orbi para instalar; só funciona com o relógio parado.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import {
    descreverAtualizacao,
    podeInstalarAgora,
    type SituacaoDaAtualizacao
  } from '../../../shared/atualizacao'
  import type { EstadoDoRelogio } from '../../../shared/relogio'

  interface Props {
    compacto?: boolean
  }
  let { compacto = false }: Props = $props()

  let situacao = $state<SituacaoDaAtualizacao | null>(null)
  let relogio = $state<EstadoDoRelogio | null>(null)
  let erro = $state<string | null>(null)
  let instalando = $state(false)

  const pronta = $derived(situacao?.estado.tipo === 'pronta')
  const livre = $derived(podeInstalarAgora(relogio))
  const texto = $derived(situacao ? descreverAtualizacao(situacao.estado) : null)

  onMount(() => {
    void window.api.lerAtualizacao().then((s) => (situacao = s))
    void window.api.lerRelogio().then((r) => (relogio = r))
    const pararAtualizacao = window.api.aoMudarAAtualizacao((s) => (situacao = s))
    const pararRelogio = window.api.aoMudarORelogio((r) => (relogio = r))
    return () => {
      pararAtualizacao()
      pararRelogio()
    }
  })

  async function instalar(): Promise<void> {
    erro = null
    instalando = true
    const r = await window.api.instalarAtualizacao()
    // Deu certo: o Orbi fecha e abre de novo. Se não, mostra o motivo.
    if (!r.ok) {
      erro = r.erro
      instalando = false
    }
  }
</script>

{#if compacto}
  {#if pronta && texto}
    <div class="aviso" role="status">
      <span class="o-body">{texto}</span>
      <button class="o-setting__link" disabled={!livre || instalando} onclick={instalar}>
        Reiniciar e atualizar
      </button>
      {#if !livre}
        <span class="o-body dica">Disponível quando o relógio estiver parado.</span>
      {/if}
      {#if erro}
        <span class="o-body erro" role="alert">{erro}</span>
      {/if}
    </div>
  {/if}
{:else if situacao}
  <div class="o-setting">
    <span>Versão</span>
    <span class="o-setting__value">{situacao.versaoAtual}</span>
  </div>
  {#if texto}
    <div class="o-setting">
      <span>{texto}</span>
      {#if pronta}
        <button class="o-setting__link" disabled={!livre || instalando} onclick={instalar}>
          Reiniciar e atualizar
        </button>
      {/if}
    </div>
  {:else}
    <p class="o-body dica">O Orbi procura uma versão nova toda vez que abre.</p>
  {/if}
  {#if pronta && !livre}
    <p class="o-body dica">Disponível quando o relógio estiver parado. Ou ao fechar o Orbi.</p>
  {/if}
  {#if erro}
    <p class="o-body erro" role="alert">{erro}</p>
  {/if}
{/if}

<style>
  .aviso {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-4);
    border-top: var(--border-width) solid var(--color-line);
  }
  .dica {
    color: var(--color-text-muted);
  }
  .erro {
    color: var(--color-alert);
  }
  button:disabled {
    color: var(--color-text-disabled);
    cursor: default;
  }
</style>
