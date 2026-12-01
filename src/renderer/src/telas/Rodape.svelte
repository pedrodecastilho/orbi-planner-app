<!--
  O rodapé da tela de foco: Blocos (com o menu que flutua por cima), Capturar, Encerrar o dia
  e Configurações.
-->
<script lang="ts">
  import type { Configuracoes as DadosDaConfiguracao } from '../../../shared/configuracoes'
  import type { Bloco as NomeDoBloco, EstadoDoRelogio } from '../../../shared/relogio'
  import { duracaoPorExtenso, estaNoBloco } from '../relogio'

  interface Props {
    menuDeBlocos: boolean
    duracoes: Pick<DadosDaConfiguracao, 'rotinaMin' | 'lancheMin' | 'almocoMin'> | null
    relogio: EstadoDoRelogio | null
    ocupado: boolean
    aoAlternarMenu: () => void
    aoIniciarBloco: (bloco: NomeDoBloco) => void
    aoCapturar: () => void
    aoEncerrarODia: () => void
    aoAbrirConfiguracoes: () => void
  }
  let {
    menuDeBlocos,
    duracoes,
    relogio,
    ocupado,
    aoAlternarMenu,
    aoIniciarBloco,
    aoCapturar,
    aoEncerrarODia,
    aoAbrirConfiguracoes
  }: Props = $props()
</script>

<footer class="rodape">
  {#if menuDeBlocos}
    <div class="menu-de-blocos" role="menu" aria-label="Blocos do dia">
      {#each [{ id: 'rotina', nome: 'Rotina da manhã', min: duracoes?.rotinaMin }, { id: 'lanche', nome: 'Lanche', min: duracoes?.lancheMin }, { id: 'almoco', nome: 'Almoço', min: duracoes?.almocoMin }] as item (item.id)}
        <button
          class="item {item.id === 'rotina' ? 'rotina' : 'refeicao'}"
          role="menuitem"
          disabled={ocupado || estaNoBloco(relogio)}
          onclick={() => aoIniciarBloco(item.id as NomeDoBloco)}
        >
          <span class="ponto" aria-hidden="true"></span>
          <span>{item.nome}</span>
          <span class="duracao">{item.min ? duracaoPorExtenso(item.min) : ''}</span>
        </button>
      {/each}
      {#if relogio?.fase === 'foco' && relogio.correndo}
        <p class="o-body leitura">O pomodoro em andamento não será contado.</p>
      {/if}
    </div>
  {/if}
  <div class="links">
    <button class="link" onclick={aoAlternarMenu} aria-expanded={menuDeBlocos}> Blocos </button>
    <button class="link" onclick={aoCapturar} title="Ctrl+N">Capturar</button>
    <button class="link" onclick={aoEncerrarODia}>Encerrar o dia</button>
    <button class="link" onclick={aoAbrirConfiguracoes} title="Ctrl+,"> Configurações </button>
  </div>
</footer>

<style>
  .links {
    display: flex;
    gap: var(--space-3);
    white-space: nowrap;
  }
  .rodape {
    position: relative;
  }
  /* O menu de blocos flutua sobre a tela, logo acima do rodapé. */
  .menu-de-blocos {
    position: absolute;
    left: var(--space-4);
    right: var(--space-4);
    bottom: 100%;
    z-index: 10;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-2);
    background: var(--color-surface-raised);
    border: var(--border-width) solid var(--color-line);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-float);
  }
  .menu-de-blocos .item {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    background: none;
    border: none;
    border-radius: var(--radius-sm);
    font: inherit;
    font-size: 14px;
    line-height: 20px;
    color: var(--color-text);
    text-align: left;
    cursor: pointer;
  }
  .menu-de-blocos .item:hover:not(:disabled) {
    background: var(--color-surface);
  }
  .menu-de-blocos .item:disabled {
    color: var(--color-text-disabled);
    cursor: default;
  }
  .menu-de-blocos .item:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus-ring);
    outline-offset: 2px;
  }
  .menu-de-blocos .ponto {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
  .menu-de-blocos .rotina .ponto {
    background: var(--color-routine);
  }
  .menu-de-blocos .refeicao .ponto {
    background: var(--color-meal);
  }
  .menu-de-blocos .duracao {
    margin-left: auto;
    color: var(--color-text-muted);
  }
  .leitura {
    font-size: 12px;
    line-height: 16px;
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
  .rodape {
    padding: var(--space-2) var(--space-4) var(--space-3);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    text-align: center;
  }
  .rodape .o-body {
    font-size: 12px;
    line-height: 16px;
  }
</style>
