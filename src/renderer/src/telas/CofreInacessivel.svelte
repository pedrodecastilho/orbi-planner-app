<!--
  Tela cheia: o cofre sumiu (pasta apagada, disco desconectado, pasta Orbi removida).
  Sem o cofre o Orbi não tem o que mostrar: tentar de novo ou escolher outra pasta.
-->
<script lang="ts">
  interface Props {
    caminho: string | null
    aoTentarDeNovo: () => Promise<void>
    aoEscolherOutraPasta: () => void
  }
  let { caminho, aoTentarDeNovo, aoEscolherOutraPasta }: Props = $props()

  let tentando = $state(false)

  async function tentar(): Promise<void> {
    tentando = true
    await aoTentarDeNovo()
    tentando = false
  }
</script>

<main class="tela" role="alertdialog" aria-labelledby="cofre-titulo" aria-describedby="cofre-corpo">
  <div class="miolo">
    <p class="o-context">Orbi</p>
    <h1 class="o-title" id="cofre-titulo">Não encontrei o cofre.</h1>
    <p class="o-body" id="cofre-corpo">
      O Orbi procurou a pasta Orbi neste caminho e não achou. Se o disco ou a pasta estiverem
      disponíveis de novo, tente outra vez.
    </p>
    {#if caminho}
      <p class="caminho">{caminho}</p>
    {/if}
  </div>

  <div class="botoes">
    <button class="o-button o-button--primary" onclick={tentar} disabled={tentando}>
      {tentando ? 'Procurando…' : 'Tentar de novo'}
    </button>
    <button class="o-button o-button--secondary" onclick={aoEscolherOutraPasta} disabled={tentando}>
      Escolher outra pasta
    </button>
  </div>
</main>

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
  }
  .caminho {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    background: var(--color-surface);
    border-radius: var(--radius-md);
    font-weight: 500;
    word-break: break-all;
    user-select: text;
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
