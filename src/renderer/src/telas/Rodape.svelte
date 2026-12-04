<!--
  O rodapé da tela de foco, só com ícones (nome e dica em cada um): Blocos (com o menu que flutua por cima), Capturar, Encerrar o dia,
  Projetos, Kanban e Configurações.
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
    /** Desiste do bloco e volta ao pomodoro (a tela de foco pergunta antes se ele já começou). */
    aoVoltarAoPomodoro: () => void
    aoCapturar: () => void
    aoEncerrarODia: () => void
    aoAbrirProjetos: () => void
    aoAbrirKanban: () => void
    aoAbrirHistorico: () => void
    aoAbrirConfiguracoes: () => void
  }
  let {
    menuDeBlocos,
    duracoes,
    relogio,
    ocupado,
    aoAlternarMenu,
    aoIniciarBloco,
    aoVoltarAoPomodoro,
    aoCapturar,
    aoEncerrarODia,
    aoAbrirProjetos,
    aoAbrirKanban,
    aoAbrirHistorico,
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
      {#if estaNoBloco(relogio)}
        <button class="item voltar" role="menuitem" disabled={ocupado} onclick={aoVoltarAoPomodoro}>
          <span class="ponto" aria-hidden="true"></span>
          <span>Voltar ao pomodoro</span>
        </button>
      {/if}
    </div>
  {/if}
  <div class="links">
    <button
      class="o-icon-button"
      aria-label="Blocos"
      title="Blocos do dia"
      onclick={aoAlternarMenu}
      aria-expanded={menuDeBlocos}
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
        <rect vector-effect="non-scaling-stroke" width="7" height="7" x="3" y="3" rx="1" />
        <rect vector-effect="non-scaling-stroke" width="7" height="7" x="3" y="14" rx="1" />
        <path vector-effect="non-scaling-stroke" d="M14 4h7" />
        <path vector-effect="non-scaling-stroke" d="M14 9h7" />
        <path vector-effect="non-scaling-stroke" d="M14 15h7" />
        <path vector-effect="non-scaling-stroke" d="M14 20h7" />
      </svg>
    </button>
    <button
      class="o-icon-button"
      aria-label="Capturar"
      title="Capturar tarefa (Ctrl+N)"
      onclick={aoCapturar}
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
        <path vector-effect="non-scaling-stroke" d="M5 12h14" />
        <path vector-effect="non-scaling-stroke" d="M12 5v14" />
      </svg>
    </button>
    <button
      class="o-icon-button"
      aria-label="Encerrar o dia"
      title="Encerrar o dia"
      onclick={aoEncerrarODia}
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
        <path vector-effect="non-scaling-stroke" d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      </svg>
    </button>
    <button class="o-icon-button" aria-label="Projetos" title="Projetos" onclick={aoAbrirProjetos}>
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
        <path
          vector-effect="non-scaling-stroke"
          d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"
        />
      </svg>
    </button>
    <button class="o-icon-button" aria-label="Kanban" title="Kanban" onclick={aoAbrirKanban}>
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
        <rect vector-effect="non-scaling-stroke" width="18" height="18" x="3" y="3" rx="2" />
        <path vector-effect="non-scaling-stroke" d="M9 3v18" />
        <path vector-effect="non-scaling-stroke" d="M15 3v18" />
      </svg>
    </button>
    <button
      class="o-icon-button"
      aria-label="Histórico"
      title="Histórico"
      onclick={aoAbrirHistorico}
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
        <path
          vector-effect="non-scaling-stroke"
          d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"
        />
        <path vector-effect="non-scaling-stroke" d="M3 3v5h5" />
        <path vector-effect="non-scaling-stroke" d="M12 7v5l4 2" />
      </svg>
    </button>
    <button
      class="o-icon-button"
      aria-label="Configurações"
      title="Configurações (Ctrl+,)"
      onclick={aoAbrirConfiguracoes}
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
        <path
          vector-effect="non-scaling-stroke"
          d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"
        />
        <circle vector-effect="non-scaling-stroke" cx="12" cy="12" r="3" />
      </svg>
    </button>
  </div>
</footer>

<style>
  .links {
    display: flex;
    gap: var(--space-6);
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
  .menu-de-blocos .voltar .ponto {
    background: var(--color-accent);
  }
  .menu-de-blocos .duracao {
    margin-left: auto;
    color: var(--color-text-muted);
  }
  .leitura {
    font-size: 12px;
    line-height: 16px;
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
