<!--
  Popup de edição da tarefa em foco (Ctrl+E, ou clicar no título). Título, prioridade, prazo, estimativa e projeto;
  "Deixar para amanhã" e "Abrir no Obsidian". Enter salva, Esc fecha.
  Mudar o título renomeia a nota; o status e as anotações ficam como estão.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { Prioridade, Projeto, Tarefa } from '../../../shared/tipos'
  import {
    atendimentoDaConfiguracao,
    ATENDIMENTO_PADRAO,
    descreverAtendimento,
    descreverVencimento,
    lerDataEHora,
    vencimentoDoSla
  } from '../../../shared/sla'

  interface Props {
    tarefa: Tarefa
    aoSalvar: (tarefa: Tarefa) => void
    aoAdiar: (anterior: string | null) => void
    /** Abre a tela de atividades (só para chamados). */
    aoAbrirAtividades?: () => void
    aoFechar: () => void
  }
  let { tarefa, aoSalvar, aoAdiar, aoAbrirAtividades, aoFechar }: Props = $props()

  // A edição começa com os valores atuais da tarefa.
  // svelte-ignore state_referenced_locally
  let titulo = $state(tarefa.titulo)
  // svelte-ignore state_referenced_locally
  let prioridade = $state<Prioridade | null>(tarefa.prioridade)
  // svelte-ignore state_referenced_locally
  let prazo = $state(tarefa.prazo ?? '')
  // svelte-ignore state_referenced_locally
  let estimativa = $state(tarefa.estimativa === null ? '' : String(tarefa.estimativa))
  // svelte-ignore state_referenced_locally
  let projeto = $state(tarefa.projeto ?? '')
  // Campos do chamado (só aparecem quando a nota é um chamado).
  // svelte-ignore state_referenced_locally
  let idDoChamado = $state(tarefa.chamado?.id ?? '')
  // svelte-ignore state_referenced_locally
  let cliente = $state(tarefa.chamado?.cliente ?? '')
  // svelte-ignore state_referenced_locally
  let abertoEm = $state(tarefa.chamado?.abertoEm ?? '')
  // svelte-ignore state_referenced_locally
  let slaHoras = $state(tarefa.chamado?.slaHoras == null ? '' : String(tarefa.chamado.slaHoras))
  let atendimento = $state(ATENDIMENTO_PADRAO)
  const vencimento = $derived.by(() => {
    const aberto = lerDataEHora(abertoEm)
    const horas = Number(String(slaHoras ?? '').replace(',', '.'))
    if (aberto === null || String(slaHoras ?? '').trim() === '' || !(horas > 0)) return null
    return `Vence: ${descreverVencimento(vencimentoDoSla(aberto, horas, atendimento))} (${descreverAtendimento(atendimento)})`
  })
  let projetos = $state<Projeto[]>([])
  // Um projeto que a tarefa já tem mas que não está na lista (texto livre, ou arquivado) continua escolhível.
  const nomesDosProjetos = $derived(
    tarefa.projeto && !projetos.some((p) => p.nome === tarefa.projeto)
      ? [tarefa.projeto, ...projetos.map((p) => p.nome)]
      : projetos.map((p) => p.nome)
  )
  let erro = $state<string | null>(null)
  let ocupado = $state(false)
  let campo: HTMLInputElement

  onMount(() => {
    campo.focus()
    campo.select()
    void window.api.listarProjetos().then((lista) => (projetos = lista))
    if (tarefa.chamado) {
      void window.api.lerConfiguracoes().then((c) => (atendimento = atendimentoDaConfiguracao(c)))
    }
  })

  const opcoes: Array<{ valor: Prioridade | null; rotulo: string }> = [
    { valor: null, rotulo: 'Sem' },
    { valor: 'baixa', rotulo: 'Baixa' },
    { valor: 'media', rotulo: 'Média' },
    { valor: 'alta', rotulo: 'Alta' }
  ]

  async function salvar(): Promise<void> {
    if (ocupado) return
    if (titulo.trim() === '') {
      erro = 'O título não pode ficar vazio.'
      campo.focus()
      return
    }
    ocupado = true
    erro = null
    const horas = String(slaHoras ?? '').trim()
    const resultado = await window.api.editarTarefa({
      arquivo: tarefa.arquivo,
      titulo,
      prioridade,
      prazo: prazo === '' ? null : prazo,
      estimativa: String(estimativa ?? '').trim() === '' ? null : Number(estimativa),
      // Só manda o projeto se mudou; assim o link que está na nota não é regravado à toa.
      projeto: projeto === (tarefa.projeto ?? '') ? undefined : projeto === '' ? null : projeto,
      chamado: tarefa.chamado
        ? {
            id: idDoChamado.trim() === '' ? null : idDoChamado,
            cliente: cliente.trim() === '' ? null : cliente,
            abertoEm: abertoEm === '' ? null : abertoEm,
            slaHoras: horas === '' ? null : Number(horas.replace(',', '.'))
          }
        : undefined
    })
    if (resultado.ok) {
      aoSalvar(resultado.tarefa)
    } else {
      erro = resultado.erro
      ocupado = false
    }
  }

  async function deixarParaAmanha(): Promise<void> {
    if (ocupado) return
    ocupado = true
    erro = null
    const resultado = await window.api.adiarTarefa(tarefa.arquivo, 'amanha')
    if (resultado.ok) {
      aoAdiar(resultado.anterior)
    } else {
      erro = resultado.erro
      ocupado = false
    }
  }

  async function abrirNoObsidian(): Promise<void> {
    const resultado = await window.api.abrirNoObsidian(tarefa.arquivo)
    erro = resultado.ok ? null : resultado.erro
  }

  function aoTeclar(evento: KeyboardEvent): void {
    // Enter só salva quando se está digitando no título; em um botão ele faz o clique normal.
    if (evento.key === 'Enter' && evento.target === campo) {
      evento.preventDefault()
      void salvar()
    } else if (evento.key === 'Escape') {
      evento.preventDefault()
      aoFechar()
    }
  }
</script>

<div class="fundo" role="presentation" onclick={aoFechar}></div>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="o-popup popup"
  role="dialog"
  aria-modal="true"
  aria-label="Editar tarefa"
  tabindex="-1"
  onkeydown={aoTeclar}
>
  <div class="o-field campo">
    <label class="o-field__hint" for="editar-titulo">Título</label>
    <input
      id="editar-titulo"
      bind:this={campo}
      bind:value={titulo}
      class="o-field__input entrada"
      class:is-error={erro !== null}
      type="text"
      maxlength="100"
      autocomplete="off"
      aria-invalid={erro !== null}
      aria-describedby="editar-erro"
    />
    <span id="editar-erro" class="o-field__hint" class:is-error={erro !== null} role="status">
      {erro ?? ''}
    </span>
  </div>

  <div class="o-field campo">
    <span class="o-field__hint" id="editar-prioridade">Prioridade</span>
    <div class="o-segmented" role="radiogroup" aria-labelledby="editar-prioridade">
      {#each opcoes as opcao (opcao.rotulo)}
        <button
          type="button"
          role="radio"
          aria-checked={prioridade === opcao.valor}
          onclick={() => (prioridade = opcao.valor)}
        >
          {opcao.rotulo}
        </button>
      {/each}
    </div>
  </div>

  <div class="o-field campo">
    <label class="o-field__hint" for="editar-prazo">Prazo</label>
    <div class="linha">
      <input id="editar-prazo" bind:value={prazo} class="o-field__input entrada" type="date" />
      {#if prazo !== ''}
        <button type="button" class="link" onclick={() => (prazo = '')}>Limpar</button>
      {/if}
    </div>
  </div>

  <div class="o-field campo">
    <label class="o-field__hint" for="editar-estimativa">Estimativa (pomodoros)</label>
    <input
      id="editar-estimativa"
      bind:value={estimativa}
      class="o-field__input entrada"
      type="number"
      min="1"
      max="99"
      step="1"
      placeholder="Sem estimativa"
    />
  </div>

  {#if nomesDosProjetos.length > 0}
    <div class="o-field campo">
      <label class="o-field__hint" for="editar-projeto">Projeto</label>
      <select id="editar-projeto" bind:value={projeto} class="o-field__input entrada">
        <option value="">Sem projeto</option>
        {#each nomesDosProjetos as nome (nome)}
          <option value={nome}>{nome}</option>
        {/each}
      </select>
    </div>
  {/if}

  {#if tarefa.chamado}
    <div class="o-field campo">
      <label class="o-field__hint" for="editar-chamado">Chamado (ID)</label>
      <input
        id="editar-chamado"
        bind:value={idDoChamado}
        class="o-field__input entrada"
        type="text"
        maxlength="60"
        autocomplete="off"
      />
    </div>
    <div class="o-field campo">
      <label class="o-field__hint" for="editar-cliente">Cliente</label>
      <input
        id="editar-cliente"
        bind:value={cliente}
        class="o-field__input entrada"
        type="text"
        maxlength="100"
        autocomplete="off"
      />
    </div>
    <div class="o-field campo">
      <label class="o-field__hint" for="editar-aberto">Aberto em</label>
      <input
        id="editar-aberto"
        bind:value={abertoEm}
        class="o-field__input entrada"
        type="datetime-local"
      />
    </div>
    <div class="o-field campo">
      <label class="o-field__hint" for="editar-sla">SLA (horas para resolver)</label>
      <input
        id="editar-sla"
        bind:value={slaHoras}
        class="o-field__input entrada"
        type="number"
        min="0.5"
        max="999"
        step="0.5"
        placeholder="Sem SLA"
      />
      {#if vencimento}
        <span class="o-field__hint">{vencimento}</span>
      {/if}
    </div>
  {/if}

  <div class="links">
    <button type="button" class="link" onclick={deixarParaAmanha} disabled={ocupado}>
      Deixar para amanhã
    </button>
    <button type="button" class="link" onclick={abrirNoObsidian}>Abrir no Obsidian</button>
    {#if tarefa.chamado && aoAbrirAtividades}
      <button type="button" class="link" onclick={aoAbrirAtividades} disabled={ocupado}>
        Atividades
      </button>
    {/if}
  </div>

  <div class="acoes">
    <button type="button" class="o-button o-button--secondary" onclick={aoFechar}>Cancelar</button>
    <button type="button" class="o-button o-button--primary" onclick={salvar} disabled={ocupado}>
      {ocupado ? 'Salvando…' : 'Salvar'}
    </button>
  </div>
</div>

<style>
  /* O painel atrás esmaece (nível 2 do design system: só o popup fica "em cima"). */
  .fundo {
    position: fixed;
    inset: 0;
    background: var(--color-bg);
    opacity: 0.72;
  }
  .popup {
    position: fixed;
    top: var(--space-6);
    gap: var(--space-3);
    /* Com os campos do chamado a janela é curta: o popup rola em vez de cortar. */
    max-height: calc(100vh - var(--space-6) - var(--space-4));
    overflow-y: auto;
  }
  .campo {
    width: 100%;
  }
  .entrada {
    width: 100%;
    font: inherit;
    color: var(--color-text);
    outline: none;
  }
  .entrada:focus {
    background: var(--color-bg);
    border-color: var(--color-focus-ring);
    box-shadow: 0 0 0 1px var(--color-focus-ring);
  }
  .linha {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }
  .links {
    display: flex;
    gap: var(--space-4);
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
  .acoes {
    display: flex;
    gap: var(--space-2);
  }
  .acoes :global(.o-button) {
    flex: 1;
    min-width: 0;
    padding: 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    .popup {
      animation: entrar var(--duration-enter) var(--ease-out);
    }
    .fundo {
      animation: esmaecer var(--duration-enter) var(--ease-out);
    }
  }
  @keyframes entrar {
    from {
      opacity: 0;
      transform: translateY(calc(-1 * var(--distance-move)));
    }
  }
  @keyframes esmaecer {
    from {
      opacity: 0;
    }
  }
</style>
