<!-- Decide qual tela mostrar: primeiro uso, "Tudo pronto" ou a tela de foco. -->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { EstadoInicial, ResultadoDaPreparacao } from '../../shared/tipos'
  import PrimeiroUso from './telas/PrimeiroUso.svelte'
  import TudoPronto from './telas/TudoPronto.svelte'
  import Foco from './telas/Foco.svelte'

  type Tela = 'carregando' | 'primeiro-uso' | 'tudo-pronto' | 'foco'

  let tela = $state<Tela>('carregando')
  let estado = $state<EstadoInicial | null>(null)
  let preparacao = $state<ResultadoDaPreparacao | null>(null)

  onMount(async () => {
    estado = await window.api.estadoInicial()
    tela = estado.cofre ? 'foco' : 'primeiro-uso'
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

{#if tela === 'primeiro-uso' && estado}
  <PrimeiroUso sugestao={estado.sugestao} {aoPreparar} />
{:else if tela === 'tudo-pronto' && preparacao}
  <TudoPronto {preparacao} aoComecar={() => (tela = 'foco')} />
{:else if tela === 'foco'}
  <Foco aoEscolherOutraPasta={escolherOutraPasta} />
{/if}
