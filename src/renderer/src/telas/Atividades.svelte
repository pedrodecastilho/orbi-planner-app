<!--
  Atividades de um chamado: divide a resolução em tarefas pequenas, cada uma com seus pomodoros.
  A ordem da lista é a ordem na fila. "Criar" grava uma nota por atividade (Orbi/Tarefas) ligada ao
  chamado. Enquanto o chamado tem atividades abertas, só elas entram na fila. Esc ou "Voltar" fecha.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { AtividadesDoChamado, Tarefa } from '../../../shared/tipos'
  import {
    ATENDIMENTO_PADRAO,
    atendimentoDaConfiguracao,
    descreverDuracao,
    lerDataEHora,
    minutosDeAtendimentoEntre,
    vencimentoDoSla
  } from '../../../shared/sla'
  import { minutosDeFoco } from '../tarefa'

  interface Props {
    /** O chamado (a nota em Chamados/). */
    chamado: Tarefa
    /** Volta para o foco; `criadas` é quantas atividades foram criadas (0 se saiu sem criar). */
    aoVoltar: (criadas: number) => void
  }
  let { chamado, aoVoltar }: Props = $props()

  interface Linha {
    chave: number
    titulo: string
    pomodoros: string
  }
  let proximaChave = 0
  const novaLinha = (): Linha => ({ chave: proximaChave++, titulo: '', pomodoros: '1' })

  let existentes = $state<Tarefa[]>([])
  let linhas = $state<Linha[]>([novaLinha()])
  let erro = $state<string | null>(null)
  let ocupado = $state(false)
  let focoMin = $state(25)
  let pausaMin = $state(5)
  let atendimento = $state(ATENDIMENTO_PADRAO)
  // O relógio do aviso: só muda quando a tela abre (não precisa andar).
  const agora = new Date()

  onMount(() => {
    void window.api.lerAtividades(chamado.arquivo).then((r: AtividadesDoChamado | null) => {
      if (r) existentes = r.atividades
    })
    void window.api.lerConfiguracoes().then((c) => {
      focoMin = c.focoMin
      pausaMin = c.pausaMin
      atendimento = atendimentoDaConfiguracao(c)
    })
  })

  const dados = $derived(chamado.chamado)
  const resumoDoChamado = $derived(
    [dados?.id, dados?.cliente, dados?.slaHoras != null ? `SLA de ${dados.slaHoras} h` : null]
      .filter(Boolean)
      .join(' · ')
  )

  /** As linhas que têm título (as vazias são ignoradas). */
  const preenchidas = $derived(linhas.filter((l) => l.titulo.trim() !== ''))
  const numero = (l: Linha): number => Number(String(l.pomodoros ?? '').replace(',', '.'))
  // O que falta fazer: as atividades novas e os pomodoros que as abertas ainda pedem.
  const pomodorosPendentes = $derived(
    preenchidas.reduce((soma, l) => soma + (Number.isFinite(numero(l)) ? numero(l) : 0), 0) +
      existentes
        .filter((a) => a.status !== 'concluida')
        .reduce((soma, a) => soma + Math.max((a.estimativa ?? 0) - a.pomodoros, 0), 0)
  )
  const minutosNecessarios = $derived(minutosDeFoco(pomodorosPendentes, focoMin, pausaMin))
  // Quanto atendimento resta até o vencimento do SLA (null se o chamado não tem SLA).
  const minutosRestantes = $derived.by(() => {
    if (dados?.abertoEm == null || dados.slaHoras == null) return null
    const aberto = lerDataEHora(dados.abertoEm)
    if (aberto === null) return null
    const vence = vencimentoDoSla(aberto, dados.slaHoras, atendimento)
    return Math.max(minutosDeAtendimentoEntre(agora, vence, atendimento), 0)
  })
  const cabe = $derived(minutosRestantes === null || minutosNecessarios <= minutosRestantes)

  function adicionar(): void {
    linhas = [...linhas, novaLinha()]
  }
  function remover(chave: number): void {
    linhas = linhas.length === 1 ? [novaLinha()] : linhas.filter((l) => l.chave !== chave)
  }

  async function criar(): Promise<void> {
    if (ocupado) return
    if (preenchidas.length === 0) {
      erro = 'Escreva ao menos uma atividade.'
      return
    }
    ocupado = true
    erro = null
    const r = await window.api.criarAtividades(
      chamado.arquivo,
      preenchidas.map((l) => ({ titulo: l.titulo, pomodoros: numero(l) }))
    )
    if (r.ok) {
      aoVoltar(r.criadas)
    } else {
      erro = r.erro
      ocupado = false
    }
  }

  function aoTeclar(evento: KeyboardEvent): void {
    if (evento.key !== 'Escape') return
    evento.preventDefault()
    aoVoltar(0)
  }
</script>

<svelte:window onkeydown={aoTeclar} />

<main class="tela">
  <div class="miolo">
    <p class="o-context">Atividades</p>
    <h1 class="o-title titulo-do-chamado">{chamado.titulo}</h1>
    {#if resumoDoChamado}
      <p class="o-body detalhe">{resumoDoChamado}</p>
    {/if}

    {#if existentes.length > 0}
      <p class="o-context">Já criadas</p>
      <ul class="lista" aria-label="Atividades já criadas">
        {#each existentes as a, i (a.arquivo)}
          <li>
            <span class="titulo">{i + 1}. {a.titulo}</span>
            <span class="detalhe">
              {a.estimativa ?? 0}
              {a.estimativa === 1 ? 'pomodoro' : 'pomodoros'}{a.status === 'concluida'
                ? ' · concluída'
                : ''}
            </span>
          </li>
        {/each}
      </ul>
      <p class="o-context">Novas</p>
    {/if}

    {#each linhas as l, i (l.chave)}
      <div class="linha">
        <input
          bind:value={l.titulo}
          class="o-field__input entrada"
          type="text"
          maxlength="100"
          autocomplete="off"
          placeholder={i === 0 ? 'Ex.: Análise da situação' : 'Atividade'}
          aria-label="Título da atividade {existentes.length + i + 1}"
        />
        <input
          bind:value={l.pomodoros}
          class="o-field__input entrada curto"
          type="number"
          min="1"
          max="99"
          step="1"
          aria-label="Pomodoros da atividade {existentes.length + i + 1}"
        />
        <span class="detalhe">pom</span>
        <button class="link" onclick={() => remover(l.chave)} aria-label="Tirar a atividade">
          Tirar
        </button>
      </div>
    {/each}

    {#if erro}
      <p class="o-body erro" role="alert">{erro}</p>
    {/if}

    {#if pomodorosPendentes > 0}
      <p class="o-body resumo" class:alerta={!cabe} role="status">
        Total: <b>{pomodorosPendentes} {pomodorosPendentes === 1 ? 'pomodoro' : 'pomodoros'}</b>,
        cerca de <b>{descreverDuracao(minutosNecessarios)}</b> de foco com as pausas.
        {#if minutosRestantes !== null}
          Restam <b>{descreverDuracao(minutosRestantes)}</b> de atendimento até o vencimento:
          {cabe ? 'cabe.' : 'não cabe.'}
        {/if}
      </p>
    {/if}

    <div class="linha">
      <button class="o-button o-button--secondary" onclick={adicionar}>Adicionar</button>
    </div>
  </div>

  <div class="botoes">
    <button class="o-button o-button--secondary" onclick={() => aoVoltar(0)} disabled={ocupado}>
      Voltar
    </button>
    <button
      class="o-button o-button--primary"
      onclick={criar}
      disabled={ocupado || preenchidas.length === 0}
    >
      {preenchidas.length === 1 ? 'Criar 1 atividade' : `Criar ${preenchidas.length} atividades`}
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
    gap: var(--space-3);
    min-height: 0;
    overflow-y: auto;
  }
  .titulo-do-chamado {
    margin: 0;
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
  .entrada.curto {
    flex: none;
    width: 64px;
  }
  .entrada:focus {
    background: var(--color-bg);
    border-color: var(--color-focus-ring);
    box-shadow: 0 0 0 1px var(--color-focus-ring);
  }
  .lista {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .lista li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    min-height: 28px;
    align-items: center;
    border-bottom: var(--border-width) solid var(--color-line);
  }
  .titulo {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .detalhe {
    font-size: 12px;
    line-height: 16px;
    color: var(--color-text-muted);
    margin: 0;
  }
  .resumo.alerta {
    color: var(--color-pause-text);
  }
  .erro {
    color: var(--color-alert);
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
  .link:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus-ring);
    outline-offset: 2px;
  }
  .botoes {
    margin-top: var(--space-6);
    display: flex;
    gap: var(--space-2);
  }
  .botoes :global(.o-button) {
    flex: 1;
  }
</style>
