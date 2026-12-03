<!--
  Kanban: janela própria. Três colunas (Pendente, Fazendo, Concluída de hoje) e, embaixo, a faixa
  "Arquivadas" com as tarefas Bloqueada e Aguardando. Arrastar um cartão para outra coluna troca o
  status da tarefa; durante o arraste, a faixa vira dois alvos (Bloqueada e Aguardando). Arrastar não
  inicia o relógio de foco. Relê o cofre a cada 3 s e ao voltar para a janela, então o que você muda no
  Orbi ou no Obsidian aparece sozinho.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { CartaoDoKanban, Kanban, StatusTarefa } from '../../../shared/tipos'

  let kanban = $state<Kanban | null>(null)
  let arquivadasAbertas = $state(false)
  // O cartão que está sendo arrastado (e de que status ele saiu) e o alvo sob o mouse.
  let arrastando = $state<{ arquivo: string; de: StatusTarefa } | null>(null)
  let alvo = $state<StatusTarefa | null>(null)
  let erro = $state<string | null>(null)
  let gravando = false

  async function recarregar(): Promise<void> {
    // Não relê no meio de um arraste ou de uma gravação: o cartão sumiria debaixo do mouse.
    if (arrastando !== null || gravando) return
    kanban = await window.api.lerKanban()
  }

  onMount(() => {
    void recarregar()
    const relogio = setInterval(() => void recarregar(), 3000)
    const aoVoltar = (): void => void recarregar()
    window.addEventListener('focus', aoVoltar)
    return () => {
      clearInterval(relogio)
      window.removeEventListener('focus', aoVoltar)
    }
  })

  const colunas = $derived<
    Array<{ nome: string; status: StatusTarefa; cartoes: CartaoDoKanban[] }>
  >(
    kanban
      ? [
          { nome: 'Pendente', status: 'pendente', cartoes: kanban.pendente },
          { nome: 'Fazendo', status: 'fazendo', cartoes: kanban.fazendo },
          { nome: 'Concluída', status: 'concluida', cartoes: kanban.concluida }
        ]
      : []
  )

  function contar(n: number, singular: string, plural: string): string {
    return `${n} ${n === 1 ? singular : plural}`
  }
  const resumoDasArquivadas = $derived(
    kanban
      ? `${contar(kanban.bloqueada.length, 'bloqueada', 'bloqueadas')} · ${kanban.aguardando.length} aguardando`
      : ''
  )

  function comecarArraste(evento: DragEvent, c: CartaoDoKanban, de: StatusTarefa): void {
    evento.dataTransfer?.setData('text/plain', c.arquivo)
    if (evento.dataTransfer) evento.dataTransfer.effectAllowed = 'move'
    arrastando = { arquivo: c.arquivo, de }
    erro = null
  }

  function terminarArraste(): void {
    arrastando = null
    alvo = null
  }

  function passarSobre(evento: DragEvent, status: StatusTarefa): void {
    if (arrastando === null || arrastando.de === status) return
    evento.preventDefault() // sem isto o navegador não deixa soltar aqui
    alvo = status
  }

  async function soltar(evento: DragEvent, status: StatusTarefa): Promise<void> {
    evento.preventDefault()
    const pedido = arrastando
    terminarArraste()
    if (pedido === null || pedido.de === status || gravando) return
    gravando = true
    // `silencioso`: arrastar para Concluída não toca o sino do Orbi.
    const r = await window.api.mudarStatus(pedido.arquivo, status, true)
    gravando = false
    if (!r.ok) erro = r.erro
    await recarregar()
  }
</script>

<main class="kanban">
  <header class="topo">
    <h1>Kanban</h1>
    <span>Concluídas: só as de hoje</span>
  </header>

  {#if erro}
    <p class="erro" role="alert">{erro}</p>
  {/if}

  {#if kanban === null}
    <p class="o-body">Carregando…</p>
  {:else if !kanban.cofreAcessivel}
    <p class="o-body">Não encontrei o cofre. Abra o Orbi e confira a pasta.</p>
  {:else}
    <div class="colunas">
      {#each colunas as coluna (coluna.nome)}
        <section
          class="coluna"
          class:alvo={alvo === coluna.status}
          aria-label={coluna.nome}
          ondragover={(e) => passarSobre(e, coluna.status)}
          ondragleave={() => alvo === coluna.status && (alvo = null)}
          ondrop={(e) => soltar(e, coluna.status)}
        >
          <h2 class="cabeca">
            <span>{coluna.nome}</span>
            <span class="contagem">{coluna.cartoes.length}</span>
          </h2>
          <ul class="lista">
            {#each coluna.cartoes as c (c.arquivo)}
              {@render cartao(c, coluna.status)}
            {/each}
          </ul>
        </section>
      {/each}
    </div>

    <!-- O painel fica aberto durante o arraste: tirar o cartão do lugar no começo cancelaria o arraste. -->
    {#if arquivadasAbertas}
      <div class="painel">
        {#each [{ nome: 'Bloqueada', status: 'bloqueada' as const, cartoes: kanban.bloqueada }, { nome: 'Aguardando', status: 'aguardando' as const, cartoes: kanban.aguardando }] as grupo (grupo.nome)}
          <div>
            <h3>{grupo.nome} · {grupo.cartoes.length}</h3>
            <ul class="lista">
              {#each grupo.cartoes as c (c.arquivo)}
                {@render cartao(c, grupo.status)}
              {:else}
                <li class="vazio">Nenhuma.</li>
              {/each}
            </ul>
          </div>
        {/each}
      </div>
    {/if}

    {#if arrastando !== null}
      <div class="alvos">
        {#each [{ nome: 'Bloqueada', status: 'bloqueada' as const }, { nome: 'Aguardando', status: 'aguardando' as const }] as destino (destino.status)}
          <div
            class="destino"
            class:alvo={alvo === destino.status}
            role="group"
            aria-label="Soltar para arquivar como {destino.nome}"
            ondragover={(e) => passarSobre(e, destino.status)}
            ondragleave={() => alvo === destino.status && (alvo = null)}
            ondrop={(e) => soltar(e, destino.status)}
          >
            {destino.nome}
            <small>soltar aqui arquiva</small>
          </div>
        {/each}
      </div>
    {:else}
      <button
        class="arquivadas"
        class:aberta={arquivadasAbertas}
        aria-expanded={arquivadasAbertas}
        onclick={() => (arquivadasAbertas = !arquivadasAbertas)}
      >
        <span>Arquivadas</span>
        <span class="resumo">{resumoDasArquivadas}</span>
        <span aria-hidden="true">{arquivadasAbertas ? '▾' : '▴'}</span>
      </button>
    {/if}
  {/if}
</main>

{#snippet cartao(c: CartaoDoKanban, status: StatusTarefa)}
  <li
    class="cartao"
    class:feita={status === 'concluida'}
    class:erguido={arrastando?.arquivo === c.arquivo}
    draggable="true"
    ondragstart={(e) => comecarArraste(e, c, status)}
    ondragend={terminarArraste}
  >
    <span class="titulo">{c.titulo}</span>
    {#if c.projeto || c.hora}
      <span class="meta">
        {#if c.projeto}<span class="o-chip">{c.projeto}</span>{/if}
        {#if c.hora}<span>{c.hora}</span>{/if}
      </span>
    {/if}
  </li>
{/snippet}

<style>
  .kanban {
    height: 100%;
    box-sizing: border-box;
    padding: var(--space-4);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .topo {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .topo h1 {
    margin: 0;
    font-size: 20px;
    line-height: 28px;
    font-weight: 600;
  }
  .topo span {
    font-size: 12px;
    line-height: 16px;
    color: var(--color-text-muted);
  }
  .erro {
    margin: 0;
    font-size: 12px;
    line-height: 16px;
    color: var(--color-alert);
  }
  .colunas {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-3);
  }
  .coluna {
    box-sizing: border-box;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    background: var(--color-surface);
    border: var(--border-width) solid transparent;
    border-radius: var(--radius-md);
    padding: var(--space-3);
  }
  .coluna.alvo {
    background: var(--color-accent-soft);
    border: 1px dashed var(--color-accent);
  }
  .cabeca {
    margin: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 14px;
    line-height: 20px;
    font-weight: 600;
  }
  .contagem {
    font-size: 12px;
    line-height: 16px;
    font-weight: 500;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
  .lista {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-height: 0;
    overflow-y: auto;
  }
  .cartao {
    box-sizing: border-box;
    background: var(--color-bg);
    border: var(--border-width) solid var(--color-line);
    border-radius: var(--radius-sm);
    padding: var(--space-2) var(--space-3);
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    cursor: grab;
  }
  .cartao.erguido {
    border: 1px dashed var(--color-line);
    background: transparent;
    color: var(--color-text-muted);
  }
  .cartao.feita .titulo {
    color: var(--color-text-muted);
  }
  .meta {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: 12px;
    line-height: 16px;
    color: var(--color-text-muted);
  }
  .vazio {
    font-size: 12px;
    line-height: 16px;
    color: var(--color-text-muted);
  }
  .painel {
    max-height: 40%;
    box-sizing: border-box;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-4);
    padding: var(--space-3);
    background: var(--color-surface);
    border-radius: var(--radius-md);
    overflow-y: auto;
  }
  .painel h3 {
    margin: 0 0 var(--space-2);
    font-size: 12px;
    line-height: 16px;
    font-weight: 500;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--color-text-muted);
  }
  .arquivadas {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    min-height: var(--size-field);
    padding: 0 var(--space-3);
    background: var(--color-bg);
    border: var(--border-width) solid var(--color-line);
    border-radius: var(--radius-md);
    font: inherit;
    color: var(--color-text);
    text-align: left;
    cursor: pointer;
  }
  .arquivadas.aberta {
    background: var(--color-surface);
  }
  .arquivadas:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus-ring);
    outline-offset: 2px;
  }
  .resumo {
    margin-left: auto;
    font-size: 12px;
    line-height: 16px;
    color: var(--color-text-muted);
  }
  .alvos {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-3);
  }
  .destino {
    box-sizing: border-box;
    min-height: 64px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-1);
    border: 1px dashed var(--color-line);
    border-radius: var(--radius-md);
    font-weight: 500;
    text-align: center;
  }
  .destino small {
    font-size: 12px;
    line-height: 16px;
    font-weight: 400;
    color: var(--color-text-muted);
  }
  .destino.alvo {
    border-color: var(--color-accent);
    background: var(--color-accent-soft);
    color: var(--color-accent-text);
  }
</style>
