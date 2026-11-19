<!-- Primeiro uso: uma pergunta só, a pasta do cofre. -->
<script lang="ts">
  import type { ResultadoDaPreparacao, SugestaoDeCofre } from '../../../shared/tipos'

  interface Props {
    sugestao: SugestaoDeCofre | null
    aoPreparar: (resultado: ResultadoDaPreparacao) => void
  }
  let { sugestao, aoPreparar }: Props = $props()

  // A pasta que vai ser usada: começa na sugestão e muda se a pessoa escolher outra.
  let caminho = $state<string | null>(sugestao?.caminho ?? null)
  let origem = $state<SugestaoDeCofre['origem'] | 'escolhida' | null>(sugestao?.origem ?? null)
  let trabalhando = $state(false)
  let erro = $state<string | null>(null)

  const rotulo = $derived(
    origem === 'obsidian'
      ? 'Cofre encontrado'
      : origem === 'teste'
        ? 'Pasta de teste'
        : origem === 'escolhida'
          ? 'Pasta escolhida'
          : ''
  )

  async function escolherOutra(): Promise<void> {
    const pasta = await window.api.escolherPasta()
    if (pasta) {
      caminho = pasta
      origem = 'escolhida'
      erro = null
    }
  }

  async function usar(): Promise<void> {
    if (!caminho) return
    trabalhando = true
    erro = null
    try {
      aoPreparar(await window.api.prepararCofre(caminho))
    } catch {
      erro = 'Não consegui criar a pasta Orbi aqui. Escolha outra pasta.'
      trabalhando = false
    }
  }
</script>

<main class="tela">
  <div class="miolo">
    <p class="o-context">Orbi</p>
    <h1 class="o-title">Onde o Orbi guarda seus dados?</h1>
    <p class="o-body">
      Tudo fica em arquivos Markdown, numa pasta Orbi dentro do seu cofre do Obsidian. Nada sai
      deste computador.
    </p>

    {#if caminho}
      <div class="campo">
        <span class="o-chip o-chip--pause">{rotulo}</span>
        <span class="caminho">{caminho}</span>
      </div>
    {/if}

    {#if erro}
      <p class="o-body erro" role="alert">{erro}</p>
    {/if}
  </div>

  <div class="botoes">
    {#if caminho}
      <button class="o-button o-button--primary" onclick={usar} disabled={trabalhando}>
        {trabalhando ? 'Criando…' : 'Usar este cofre'}
      </button>
      <button class="o-button o-button--secondary" onclick={escolherOutra} disabled={trabalhando}>
        Escolher outra pasta
      </button>
    {:else}
      <button class="o-button o-button--primary" onclick={escolherOutra}>Escolher pasta</button>
    {/if}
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
  .campo {
    background: var(--color-surface);
    border-radius: var(--radius-md);
    padding: var(--space-3) var(--space-4);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
  }
  .caminho {
    font-weight: 500;
    word-break: break-all;
    user-select: text;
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
