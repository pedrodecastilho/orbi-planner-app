<!-- Decide qual tela mostrar: primeiro uso, "Tudo pronto" ou a tela de foco. -->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { EstadoInicial, ResultadoDaPreparacao } from '../../shared/tipos'
  import PrimeiroUso from './telas/PrimeiroUso.svelte'
  import TudoPronto from './telas/TudoPronto.svelte'
  import Foco from './telas/Foco.svelte'
  import BarraDaJanela from './telas/BarraDaJanela.svelte'
  import { tocarSom } from './som'

  type Tela = 'carregando' | 'primeiro-uso' | 'tudo-pronto' | 'foco'

  let tela = $state<Tela>('carregando')
  let estado = $state<EstadoInicial | null>(null)
  let preparacao = $state<ResultadoDaPreparacao | null>(null)
  // Na barra compacta (56 px) não há barra de título: a própria barra compacta tem a alça de arrastar.
  let compacto = $state(false)

  onMount(() => {
    // O processo principal pede os sons do Pomodoro; tocam em qualquer tela.
    const pararSom = window.api.aoTocarSom((nome, volume, familia) =>
      tocarSom(nome, volume, familia)
    )
    void window.api.lerCompacto().then((c) => (compacto = c))
    const pararCompacto = window.api.aoMudarOCompacto((c) => (compacto = c))
    void window.api.estadoInicial().then((inicial) => {
      estado = inicial
      tela = inicial.cofre ? 'foco' : 'primeiro-uso'
    })
    return () => {
      pararSom()
      pararCompacto()
    }
  })

  // Chamado pela tela "Não encontrei o cofre": volta à pergunta da pasta.
  async function escolherOutraPasta(): Promise<void> {
    const atual = await window.api.estadoInicial()
    estado = { cofre: null, sugestao: atual.sugestao }
    tela = 'primeiro-uso'
  }

  function aoPreparar(resultado: ResultadoDaPreparacao): void {
    preparacao = resultado
    tela = 'tudo-pronto'
  }
</script>

<div class="janela" class:compacta={compacto}>
  {#if !compacto}
    <BarraDaJanela />
  {/if}
  <div class="corpo">
    {#if tela === 'primeiro-uso' && estado}
      <PrimeiroUso sugestao={estado.sugestao} {aoPreparar} />
    {:else if tela === 'tudo-pronto' && preparacao}
      <TudoPronto {preparacao} aoComecar={() => (tela = 'foco')} />
    {:else if tela === 'foco'}
      <Foco aoEscolherOutraPasta={escolherOutraPasta} />
    {/if}
  </div>
</div>

<style>
  /* Janela cheia: altura fixa (barra de título + tela). Enquanto a janela cresce ou encolhe, o
     conteúdo não é redesenhado a cada passo: a janela só revela ou esconde. */
  .janela {
    height: calc(var(--size-window-height) + 32px);
    display: flex;
    flex-direction: column;
    position: relative;
  }
  .janela.compacta {
    height: 100%;
  }
  .corpo {
    flex: 1;
    min-height: 0;
  }
  /* O contorno de 1 px (design system) sem mexer no tamanho do conteúdo. */
  .janela::after {
    content: '';
    position: absolute;
    inset: 0;
    border: var(--border-width) solid var(--color-line);
    border-radius: var(--radius-md);
    pointer-events: none;
  }
</style>
