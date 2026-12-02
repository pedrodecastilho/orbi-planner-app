<!--
  As faixas de cima da tela de foco: falhas (salvar, backup, configuração), lembretes, fim do dia
  e o aviso temporário (toast) que flutua por cima, sem empurrar a tela.
-->
<script lang="ts">
  import type { Tarefa } from '../../../shared/tipos'
  import type { LembreteAtivo, RespostaAoLembrete } from '../../../shared/lembretes'
  import type { AvisoDoFimDoDia } from '../../../shared/resumo'

  interface Props {
    falhaAoSalvar: { tarefa: Tarefa; mensagem: string } | null
    /** Falha do backup do cofre (texto do erro) ou null. */
    erro: string | null
    camposInvalidos: string[]
    lembretes: LembreteAtivo[]
    fimDoDia: AvisoDoFimDoDia | null
    aviso: { texto: string; desfazer?: () => Promise<void> | void } | null
    ocupado: boolean
    aoTentarSalvarDeNovo: () => void
    aoDescartarFalha: () => void
    aoTentarOBackupDeNovo: () => void
    aoAbrirConfiguracoes: () => void
    aoResponderAoLembrete: (id: string, resposta: RespostaAoLembrete) => void
    aoResponderAoFimDoDia: (resposta: 'encerrar' | 'depois') => void
    aoDesfazer: () => void
  }
  let {
    falhaAoSalvar,
    erro,
    camposInvalidos,
    lembretes,
    fimDoDia,
    aviso,
    ocupado,
    aoTentarSalvarDeNovo,
    aoDescartarFalha,
    aoTentarOBackupDeNovo,
    aoAbrirConfiguracoes,
    aoResponderAoLembrete,
    aoResponderAoFimDoDia,
    aoDesfazer
  }: Props = $props()
</script>

{#if falhaAoSalvar}
  <div class="o-banner faixa lembrete" role="alert">
    <span class="o-dot" aria-hidden="true"></span>
    <span class="hora">
      Não consegui salvar "{falhaAoSalvar.tarefa.titulo}". Guardei a mudança.
    </span>
    <div class="o-banner__actions">
      <button class="link" onclick={aoTentarSalvarDeNovo} disabled={ocupado}>
        Tentar de novo
      </button>
      <button class="link" onclick={aoDescartarFalha}>Descartar</button>
    </div>
  </div>
{/if}
{#if erro}
  <div class="o-banner faixa lembrete" role="alert">
    <span class="o-dot" aria-hidden="true"></span>
    <span class="hora">O backup do cofre falhou.</span>
    <div class="o-banner__actions">
      <button class="link" onclick={aoTentarOBackupDeNovo}>Tentar de novo</button>
    </div>
  </div>
{/if}
{#if camposInvalidos.length > 0}
  <div class="o-banner faixa lembrete" role="alert">
    <span class="o-dot" aria-hidden="true"></span>
    <span class="hora">
      Valor inválido em Configuracoes.md ({camposInvalidos.join(', ')}). Usando o padrão.
    </span>
    <div class="o-banner__actions">
      <button class="link" onclick={aoAbrirConfiguracoes}>Configurações</button>
    </div>
  </div>
{/if}
{#if lembretes.length > 0}
  {@const lembrete = lembretes[0]}
  <div class="o-banner faixa lembrete" role="alert">
    <span
      class="o-chip"
      class:o-chip--hydrate={lembrete.categoria === 'agua'}
      class:o-chip--pause={lembrete.categoria !== 'agua'}
    >
      {lembrete.titulo}
    </span>
    <span class="hora">
      São {lembrete.hora}.{lembretes.length > 1 ? ` (+${lembretes.length - 1})` : ''}
    </span>
    <div class="o-banner__actions">
      <button class="link" onclick={() => aoResponderAoLembrete(lembrete.id, 'feito')}>
        Feito
      </button>
      {#if lembrete.podeAdiar}
        <button class="link" onclick={() => aoResponderAoLembrete(lembrete.id, 'adiar')}>
          Adiar 10 min
        </button>
      {/if}
    </div>
  </div>
{/if}
{#if fimDoDia}
  <div class="o-banner faixa lembrete" role="alert">
    <span class="o-chip o-chip--pause">Fim do dia</span>
    <span class="hora">Quer encerrar o dia?</span>
    <div class="o-banner__actions">
      <button class="link" onclick={() => aoResponderAoFimDoDia('encerrar')}>Encerrar</button>
      {#if fimDoDia.podeAdiar}
        <button class="link" onclick={() => aoResponderAoFimDoDia('depois')}>Mais tarde</button>
      {/if}
    </div>
  </div>
{/if}
{#if aviso}
  <div class="o-banner toast" role="status">
    <span>{aviso.texto}</span>
    {#if aviso.desfazer}
      <div class="o-banner__actions">
        <button class="link" onclick={aoDesfazer}>Desfazer</button>
      </div>
    {/if}
  </div>
{/if}

<style>
  .faixa {
    margin: var(--space-4) var(--space-4) 0;
    width: auto;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }
  /* Aviso temporário (Concluída, Capturada...): flutua por cima do rodapé e não empurra a tela. */
  .toast {
    position: absolute;
    left: var(--space-4);
    right: var(--space-4);
    bottom: var(--space-4);
    z-index: 10;
    box-sizing: border-box;
    width: auto;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    font-size: 14px;
    line-height: 20px;
    background: var(--color-surface-raised);
    border: var(--border-width) solid var(--color-line);
    box-shadow: var(--shadow-float);
    animation: entrar-aviso var(--duration-enter) var(--ease-out);
  }
  @keyframes entrar-aviso {
    from {
      opacity: 0;
      transform: translateY(var(--distance-move));
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  .lembrete {
    flex-wrap: wrap;
  }
  .lembrete .hora {
    flex: 1;
  }
  .link {
    background: none;
    border: none;
    padding: var(--space-1);
    font: inherit;
    font-size: 12px;
    line-height: 16px;
    color: var(--color-accent-text);
    text-decoration: underline;
    cursor: pointer;
  }
  .link:disabled {
    color: var(--color-text-disabled);
    cursor: default;
  }
  .link:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus-ring);
    outline-offset: 2px;
  }
  @media (prefers-reduced-motion: reduce) {
    .toast {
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
</style>
