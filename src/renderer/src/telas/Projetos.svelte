<!--
  Projetos: cada projeto é uma nota em Orbi/Projetos/. Aqui você cria, renomeia, arquiva e restaura,
  e vê as tarefas por fazer de cada um (clique no nome). Esc ou "Voltar" fecha.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { ProjetoComTarefas } from '../../../shared/tipos'

  interface Props {
    aoVoltar: () => void
  }
  let { aoVoltar }: Props = $props()

  let projetos = $state<ProjetoComTarefas[] | null>(null)
  let erro = $state<string | null>(null)
  let ocupado = $state(false)
  let novoNome = $state('')
  // O projeto aberto (mostrando as tarefas) e o que está sendo renomeado.
  let aberto = $state<string | null>(null)
  let renomeando = $state<string | null>(null)
  let nomeNovo = $state('')

  const ativos = $derived((projetos ?? []).filter((p) => p.status === 'ativo'))
  const arquivados = $derived((projetos ?? []).filter((p) => p.status === 'arquivado'))

  async function recarregar(): Promise<void> {
    projetos = await window.api.projetosComTarefas()
  }

  onMount(() => void recarregar())

  // Roda uma ação de gravação: mostra o erro (se houver) e relê a lista.
  async function agir(
    acao: () => Promise<{ ok: true } | { ok: false; erro: string }>
  ): Promise<boolean> {
    if (ocupado) return false
    ocupado = true
    erro = null
    const r = await acao()
    if (!r.ok) erro = r.erro
    await recarregar()
    ocupado = false
    return r.ok
  }

  async function criar(): Promise<void> {
    const nome = novoNome.trim()
    if (nome === '') {
      erro = 'Escreva o nome do projeto.'
      return
    }
    if (await agir(() => window.api.criarProjeto(nome))) novoNome = ''
  }

  function comecarARenomear(nome: string): void {
    renomeando = nome
    nomeNovo = nome
    erro = null
  }

  async function renomear(): Promise<void> {
    const antigo = renomeando
    if (antigo === null) return
    const nome = nomeNovo.trim()
    if (await agir(() => window.api.renomearProjeto(antigo, nome))) {
      if (aberto === antigo) aberto = nome
      renomeando = null
    }
  }

  function aoTeclar(evento: KeyboardEvent): void {
    if (evento.key !== 'Escape') return
    evento.preventDefault()
    if (renomeando !== null) renomeando = null
    else aoVoltar()
  }

  function descreverContagem(p: ProjetoComTarefas): string {
    const por = p.pendentes.length
    const partes = [`${por} ${por === 1 ? 'pendente' : 'pendentes'}`]
    if (p.concluidas > 0) {
      partes.push(`${p.concluidas} ${p.concluidas === 1 ? 'concluída' : 'concluídas'}`)
    }
    return partes.join(' · ')
  }
</script>

<svelte:window onkeydown={aoTeclar} />

<main class="tela">
  <div class="miolo">
    <p class="o-context">Projetos</p>

    <div class="o-field novo">
      <label class="o-field__hint" for="projeto-novo">Novo projeto</label>
      <div class="linha">
        <input
          id="projeto-novo"
          bind:value={novoNome}
          class="o-field__input entrada"
          type="text"
          maxlength="100"
          autocomplete="off"
          placeholder="Nome do projeto"
          onkeydown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void criar()
            }
          }}
        />
        <button class="o-button o-button--primary" onclick={criar} disabled={ocupado}>Criar</button>
      </div>
    </div>

    {#if erro}
      <p class="o-body erro" role="alert">{erro}</p>
    {/if}

    {#if projetos === null}
      <p class="o-body">Carregando…</p>
    {:else if projetos.length === 0}
      <p class="o-body">Nenhum projeto ainda. Crie o primeiro acima.</p>
    {/if}

    {#each [{ titulo: 'Ativos', lista: ativos, arquivado: false }, { titulo: 'Arquivados', lista: arquivados, arquivado: true }] as grupo (grupo.titulo)}
      {#if grupo.lista.length > 0}
        <p class="o-context">{grupo.titulo}</p>
        <ul class="lista" aria-label={grupo.titulo}>
          {#each grupo.lista as p (p.nome)}
            <li>
              {#if renomeando === p.nome}
                <div class="linha renomear">
                  <input
                    bind:value={nomeNovo}
                    class="o-field__input entrada"
                    type="text"
                    maxlength="100"
                    autocomplete="off"
                    aria-label="Novo nome de {p.nome}"
                    onkeydown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void renomear()
                      }
                    }}
                  />
                  <button class="link" onclick={renomear} disabled={ocupado}>Salvar</button>
                  <button class="link" onclick={() => (renomeando = null)}>Cancelar</button>
                </div>
              {:else}
                <div class="projeto">
                  <button
                    class="nome"
                    aria-expanded={aberto === p.nome}
                    onclick={() => (aberto = aberto === p.nome ? null : p.nome)}
                  >
                    <span class="titulo">{p.nome}</span>
                    <span class="contagem">{descreverContagem(p)}</span>
                  </button>
                  <div class="acoes">
                    <button
                      class="link"
                      onclick={() => comecarARenomear(p.nome)}
                      disabled={ocupado}
                    >
                      Renomear
                    </button>
                    <button
                      class="link"
                      onclick={() =>
                        agir(() =>
                          window.api.mudarStatusDoProjeto(
                            p.nome,
                            grupo.arquivado ? 'ativo' : 'arquivado'
                          )
                        )}
                      disabled={ocupado}
                    >
                      {grupo.arquivado ? 'Restaurar' : 'Arquivar'}
                    </button>
                  </div>
                </div>
                {#if aberto === p.nome}
                  {#if p.pendentes.length === 0}
                    <p class="o-body vazio">Nenhuma tarefa por fazer.</p>
                  {:else}
                    <ul class="tarefas" aria-label="Tarefas de {p.nome}">
                      {#each p.pendentes as t (t.arquivo)}
                        <li>
                          <span class="titulo">{t.titulo}</span>
                          {#if t.fazendo}<span class="contagem">fazendo</span>{/if}
                        </li>
                      {/each}
                    </ul>
                  {/if}
                {/if}
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    {/each}
  </div>

  <div class="botoes">
    <button class="o-button o-button--primary" onclick={aoVoltar} disabled={ocupado}>Voltar</button>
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
    gap: var(--space-3);
    min-height: 0;
    overflow-y: auto;
  }
  .linha {
    display: flex;
    gap: var(--space-2);
    align-items: center;
  }
  .entrada {
    flex: 1;
    min-width: 0;
    font: inherit;
    color: var(--color-text);
    outline: none;
  }
  .entrada:focus {
    background: var(--color-bg);
    border-color: var(--color-focus-ring);
    box-shadow: 0 0 0 1px var(--color-focus-ring);
  }
  .lista,
  .tarefas {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .lista > li {
    border-bottom: var(--border-width) solid var(--color-line);
    padding: var(--space-1) 0;
  }
  .projeto {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    min-height: var(--size-field);
  }
  .nome {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    background: none;
    border: none;
    padding: 0;
    font: inherit;
    color: var(--color-text);
    text-align: left;
    cursor: pointer;
  }
  .nome:focus-visible,
  .link:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus-ring);
    outline-offset: 2px;
  }
  .titulo {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .contagem {
    font-size: 12px;
    line-height: 16px;
    color: var(--color-text-muted);
  }
  .acoes {
    display: flex;
    gap: var(--space-3);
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
  .tarefas {
    padding: var(--space-1) 0 var(--space-2) var(--space-4);
  }
  .tarefas li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    min-height: 28px;
    align-items: center;
  }
  .vazio {
    padding-left: var(--space-4);
    color: var(--color-text-muted);
  }
  .erro {
    color: var(--color-alert);
  }
  .botoes {
    margin-top: var(--space-6);
  }
  .botoes :global(.o-button) {
    width: 100%;
  }
</style>
