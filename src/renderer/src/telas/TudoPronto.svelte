<!-- Confirmação depois de criar a pasta Orbi. Sem passo de configuração. -->
<script lang="ts">
  import type { ResultadoDaPreparacao } from '../../../shared/tipos'

  interface Props {
    preparacao: ResultadoDaPreparacao
    aoComecar: () => void
  }
  let { preparacao, aoComecar }: Props = $props()

  // Se nada foi criado, a pasta Orbi já existia e ficou intacta.
  const jaExistia = $derived(preparacao.criados.length === 0)
  const itens = $derived([
    ...preparacao.criados.map((nome) => ({ nome, nota: 'criado' })),
    ...preparacao.jaExistiam.map((nome) => ({ nome, nota: 'já existia' }))
  ])
</script>

<main class="tela">
  <div class="miolo">
    <p class="o-context">Orbi</p>
    <h1 class="o-title">Tudo pronto.</h1>
    <p class="o-body">
      {#if jaExistia}
        A pasta Orbi já existia neste cofre. Não alterei nenhum arquivo.
      {:else}
        Criei a pasta Orbi no cofre. Você pode editar estes arquivos no Obsidian quando quiser.
      {/if}
    </p>

    <ul class="arquivos">
      {#each itens as item (item.nome)}
        <li><span>{item.nome}</span><span class="nota">{item.nota}</span></li>
      {/each}
    </ul>
  </div>

  <button class="o-button o-button--primary comecar" onclick={aoComecar}>Começar</button>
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
    gap: var(--space-6);
    min-height: 0;
  }
  .arquivos {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .arquivos li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-3);
    height: var(--size-field);
    border-bottom: var(--border-width) solid var(--color-line);
  }
  .nota {
    font-size: 12px;
    line-height: 16px;
    color: var(--color-text-muted);
  }
  .comecar {
    width: 100%;
  }
</style>
