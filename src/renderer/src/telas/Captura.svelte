<!--
  Popup da captura rápida (Ctrl+N). Só o título é obrigatório; prioridade e prazo são
  etiquetas de um clique. Enter salva, Esc fecha.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { PedidoDeCaptura, Projeto, Tarefa } from '../../../shared/tipos'

  interface Props {
    aoSalvar: (tarefa: Tarefa) => void
    aoFechar: () => void
  }
  let { aoSalvar, aoFechar }: Props = $props()

  let titulo = $state('')
  let prioridadeAlta = $state(false)
  let prazo = $state<PedidoDeCaptura['prazo']>(null)
  // Estimativa em pomodoros: campo vazio = sem estimativa.
  let estimativa = $state('')
  // Projeto: lista dos ativos; vazio = sem projeto. O campo só aparece se existir algum projeto.
  let projetos = $state<Projeto[]>([])
  let projeto = $state('')
  // Chamado AMS: liga os campos do chamado. O SLA (em horas para resolver) é obrigatório.
  let ehChamado = $state(false)
  let idDoChamado = $state('')
  let cliente = $state('')
  let slaHoras = $state('')
  let abertoEm = $state(agoraParaCampo())
  let erro = $state<string | null>(null)
  let salvando = $state(false)
  let campo: HTMLInputElement

  /** "2026-12-03T16:30": o formato do campo de data e hora, na hora local. */
  function agoraParaCampo(): string {
    const d = new Date()
    const p = (n: number): string => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
  }

  onMount(() => {
    campo.focus()
    void window.api.listarProjetos().then((lista) => (projetos = lista))
  })

  // Clicar de novo na etiqueta já escolhida desliga.
  function alternarPrazo(escolhido: 'hoje' | 'amanha'): void {
    prazo = prazo === escolhido ? null : escolhido
  }

  async function salvar(): Promise<void> {
    if (salvando) return
    if (titulo.trim() === '') {
      erro = 'Escreva algo para capturar.'
      campo.focus()
      return
    }
    if (ehChamado && String(slaHoras ?? '').trim() === '') {
      erro = 'Informe o SLA em horas.'
      return
    }
    salvando = true
    erro = null
    const resultado = await window.api.capturarTarefa({
      titulo,
      prioridade: prioridadeAlta ? 'alta' : null,
      prazo,
      estimativa: String(estimativa ?? '').trim() === '' ? null : Number(estimativa),
      projeto: projeto === '' ? null : projeto,
      chamado: ehChamado
        ? {
            id: idDoChamado.trim() === '' ? null : idDoChamado,
            cliente: cliente.trim() === '' ? null : cliente,
            abertoEm: abertoEm === '' ? null : abertoEm,
            slaHoras: Number(String(slaHoras).replace(',', '.'))
          }
        : undefined
    })
    if (resultado.ok) {
      aoSalvar(resultado.tarefa)
    } else {
      erro = resultado.erro
      salvando = false
      campo.focus()
    }
  }

  function aoTeclar(evento: KeyboardEvent): void {
    // Enter só salva quando se está digitando no campo; em um botão ele faz o clique normal.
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
  aria-label="Capturar tarefa"
  tabindex="-1"
  onkeydown={aoTeclar}
>
  <div class="o-field campo">
    <input
      bind:this={campo}
      bind:value={titulo}
      class="o-field__input entrada"
      class:is-error={erro !== null}
      type="text"
      placeholder="O que precisa ser feito?"
      maxlength="100"
      autocomplete="off"
      aria-invalid={erro !== null}
      aria-describedby="captura-dica"
    />
    <span id="captura-dica" class="o-field__hint" class:is-error={erro !== null} role="status">
      {erro ?? 'Enter salva. Esc fecha.'}
    </span>
  </div>

  <div class="o-chips etiquetas" role="group" aria-label="Detalhes opcionais">
    <button
      type="button"
      class="o-chip etiqueta"
      class:o-chip--focus={prioridadeAlta}
      aria-pressed={prioridadeAlta}
      onclick={() => (prioridadeAlta = !prioridadeAlta)}
    >
      Prioridade alta
    </button>
    <button
      type="button"
      class="o-chip etiqueta"
      class:o-chip--focus={prazo === 'hoje'}
      aria-pressed={prazo === 'hoje'}
      onclick={() => alternarPrazo('hoje')}
    >
      Prazo: hoje
    </button>
    <button
      type="button"
      class="o-chip etiqueta"
      class:o-chip--focus={prazo === 'amanha'}
      aria-pressed={prazo === 'amanha'}
      onclick={() => alternarPrazo('amanha')}
    >
      Prazo: amanhã
    </button>
    <button
      type="button"
      class="o-chip etiqueta"
      class:o-chip--focus={ehChamado}
      aria-pressed={ehChamado}
      onclick={() => (ehChamado = !ehChamado)}
    >
      Chamado AMS
    </button>
  </div>

  {#if ehChamado}
    <div class="o-field campo">
      <label class="o-field__hint" for="captura-chamado">Chamado (ID)</label>
      <input
        id="captura-chamado"
        bind:value={idDoChamado}
        class="o-field__input entrada"
        type="text"
        maxlength="60"
        placeholder="INC-4821"
        autocomplete="off"
      />
    </div>
    <div class="o-field campo">
      <label class="o-field__hint" for="captura-cliente">Cliente</label>
      <input
        id="captura-cliente"
        bind:value={cliente}
        class="o-field__input entrada"
        type="text"
        maxlength="100"
        placeholder="ACME"
        autocomplete="off"
      />
    </div>
    <div class="o-field campo">
      <label class="o-field__hint" for="captura-sla">SLA (horas para resolver)</label>
      <input
        id="captura-sla"
        bind:value={slaHoras}
        class="o-field__input entrada"
        type="number"
        min="0.5"
        max="999"
        step="0.5"
        placeholder="4"
      />
    </div>
    <div class="o-field campo">
      <label class="o-field__hint" for="captura-aberto">Aberto em</label>
      <input
        id="captura-aberto"
        bind:value={abertoEm}
        class="o-field__input entrada"
        type="datetime-local"
      />
    </div>
  {/if}

  <div class="o-field campo">
    <label class="o-field__hint" for="captura-estimativa">Estimativa (pomodoros)</label>
    <input
      id="captura-estimativa"
      bind:value={estimativa}
      class="o-field__input entrada"
      type="number"
      min="1"
      max="99"
      step="1"
      placeholder="Opcional"
    />
  </div>

  {#if projetos.length > 0}
    <div class="o-field campo">
      <label class="o-field__hint" for="captura-projeto">Projeto</label>
      <select id="captura-projeto" bind:value={projeto} class="o-field__input entrada">
        <option value="">Sem projeto</option>
        {#each projetos as p (p.nome)}
          <option value={p.nome}>{p.nome}</option>
        {/each}
      </select>
    </div>
  {/if}

  <div class="acoes">
    <button type="button" class="o-button o-button--secondary" onclick={aoFechar}>Cancelar</button>
    <button type="button" class="o-button o-button--primary" onclick={salvar} disabled={salvando}>
      {salvando ? 'Salvando…' : 'Capturar'}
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
    top: var(--space-8);
    /* Com os campos do chamado a janela é curta: o popup rola em vez de cortar. */
    max-height: calc(100vh - var(--space-8) - var(--space-4));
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
  .etiquetas {
    justify-content: flex-start;
  }
  .etiqueta {
    border: 0;
    font: inherit;
    font-size: 12px;
    line-height: 16px;
    cursor: pointer;
  }
  .etiqueta:focus-visible {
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
