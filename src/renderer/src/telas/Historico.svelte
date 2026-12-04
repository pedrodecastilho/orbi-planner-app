<!--
  Histórico: os dias anteriores, lidos do Diário (Orbi/Diario/). Só leitura. Clique no dia para ver as
  tarefas concluídas e o tempo por tarefa e por projeto. Esc ou "Voltar" fecha.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import {
    DIAS_POR_PAGINA,
    descreverDia,
    type DetalheDoDia,
    type DiaDoHistorico
  } from '../../../shared/historico'
  import { descreverFoco } from '../../../shared/resumo'

  interface Props {
    aoVoltar: () => void
  }
  let { aoVoltar }: Props = $props()

  let dias = $state<DiaDoHistorico[] | null>(null)
  let temMais = $state(false)
  let quantos = DIAS_POR_PAGINA
  let aberto = $state<string | null>(null)
  let detalhes = $state<Record<string, DetalheDoDia | null>>({})
  let erro = $state<string | null>(null)
  let carregando = $state(false)
  // O resumo da semana: gerado a pedido; depois de gerado, dá para abrir no Obsidian.
  let gerando = $state(false)
  let semanaGerada = $state<string | null>(null)

  async function gerarSemana(): Promise<void> {
    if (gerando) return
    gerando = true
    erro = null
    semanaGerada = null
    const r = await window.api.gerarResumoDaSemana()
    if (r.ok) semanaGerada = r.semana
    else erro = r.erro
    gerando = false
  }

  async function abrirSemana(): Promise<void> {
    if (semanaGerada === null) return
    const r = await window.api.abrirSemanaNoObsidian(semanaGerada)
    erro = r.ok ? null : r.erro
  }

  async function carregar(): Promise<void> {
    carregando = true
    const r = await window.api.listarHistorico(quantos)
    dias = r.dias
    temMais = r.temMais
    carregando = false
  }

  onMount(() => void carregar())

  async function verMais(): Promise<void> {
    quantos += DIAS_POR_PAGINA
    await carregar()
  }

  async function alternar(dia: string): Promise<void> {
    if (aberto === dia) {
      aberto = null
      return
    }
    aberto = dia
    erro = null
    // O detalhe é lido de novo a cada abertura: o diário pode ter mudado no Obsidian.
    detalhes[dia] = await window.api.detalheDoDia(dia)
  }

  async function abrirNoObsidian(dia: string): Promise<void> {
    const r = await window.api.abrirDiarioNoObsidian(dia)
    erro = r.ok ? null : r.erro
  }

  function plural(n: number, um: string, varios: string): string {
    return `${n} ${n === 1 ? um : varios}`
  }

  function resumoDaLinha(d: DiaDoHistorico): string {
    const partes = [plural(d.pomodoros, 'pomodoro', 'pomodoros')]
    if (d.focoMinutos > 0) partes.push(`${descreverFoco(d.focoMinutos)} de foco`)
    if (d.concluidas !== null) partes.push(plural(d.concluidas, 'concluída', 'concluídas'))
    return partes.join(' · ')
  }

  function temposDoDia(d: DiaDoHistorico): string {
    const partes: string[] = []
    if (d.pausaMinutos > 0) partes.push(`pausas ${descreverFoco(d.pausaMinutos)}`)
    if (d.lancheMinutos > 0) partes.push(`lanche ${descreverFoco(d.lancheMinutos)}`)
    if (d.almocoMinutos > 0) partes.push(`almoço ${descreverFoco(d.almocoMinutos)}`)
    return partes.join(' · ')
  }

  function aoTeclar(evento: KeyboardEvent): void {
    if (evento.key !== 'Escape') return
    evento.preventDefault()
    aoVoltar()
  }
</script>

<svelte:window onkeydown={aoTeclar} />

<main class="tela">
  <div class="miolo">
    <p class="o-context">Histórico</p>

    <div class="semana">
      <button
        class="o-button o-button--secondary"
        onclick={() => void gerarSemana()}
        disabled={gerando}
      >
        {gerando ? 'Gerando…' : 'Resumo da semana'}
      </button>
      {#if semanaGerada}
        <span class="contagem" role="status">Resumo da semana {semanaGerada} gravado.</span>
        <button class="link" onclick={() => void abrirSemana()}>Abrir no Obsidian</button>
      {/if}
    </div>

    {#if erro}
      <p class="o-body erro" role="alert">{erro}</p>
    {/if}

    {#if dias === null}
      <p class="o-body">Carregando…</p>
    {:else if dias.length === 0}
      <p class="o-body">
        Nenhum dia no Diário ainda. Os dias aparecem aqui depois do primeiro pomodoro.
      </p>
    {:else}
      <ul class="lista" aria-label="Dias anteriores">
        {#each dias as d (d.dia)}
          <li>
            <button
              class="dia"
              aria-expanded={aberto === d.dia}
              onclick={() => void alternar(d.dia)}
            >
              <span class="titulo">
                {descreverDia(d.dia)}
                {#if d.encerrado === 'automatico'}
                  <span class="marca">encerrado sozinho</span>
                {/if}
              </span>
              <span class="contagem">{resumoDaLinha(d)}</span>
            </button>

            {#if aberto === d.dia}
              {@const det = detalhes[d.dia]}
              <div class="detalhe">
                {#if temposDoDia(d)}
                  <p class="contagem">{temposDoDia(d)}</p>
                {/if}
                {#if det === undefined}
                  <p class="o-body">Carregando…</p>
                {:else if det === null}
                  <p class="o-body vazio">Não consegui ler este diário.</p>
                {:else if !det.temResumo}
                  <p class="o-body vazio">Este dia não foi encerrado: só há os números acima.</p>
                {:else}
                  {#if det.concluidas.length > 0}
                    <p class="o-context">Concluídas</p>
                    <ul class="itens" aria-label="Tarefas concluídas">
                      {#each det.concluidas as t, i (i)}
                        <li>
                          <span class="titulo">{t.titulo}</span>
                          {#if t.hora}<span class="contagem">{t.hora}</span>{/if}
                        </li>
                      {/each}
                    </ul>
                  {/if}
                  {#if det.tempoPorTarefa.length > 0}
                    <p class="o-context">Tempo por tarefa</p>
                    <ul class="itens" aria-label="Tempo por tarefa">
                      {#each det.tempoPorTarefa as l, i (i)}
                        <li>
                          <span class="titulo">{l.nome}</span>
                          <span class="contagem">
                            {l.foco} · {plural(l.sessoes, 'sessão', 'sessões')}
                          </span>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                  {#if det.tempoPorProjeto.length > 0}
                    <p class="o-context">Tempo por projeto</p>
                    <ul class="itens" aria-label="Tempo por projeto">
                      {#each det.tempoPorProjeto as l, i (i)}
                        <li>
                          <span class="titulo">{l.nome}</span>
                          <span class="contagem">
                            {l.foco} · {plural(l.sessoes, 'sessão', 'sessões')}
                          </span>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                  {#if det.concluidas.length === 0 && det.tempoPorTarefa.length === 0 && det.tempoPorProjeto.length === 0}
                    <p class="o-body vazio">O resumo deste dia está vazio.</p>
                  {/if}
                {/if}
                <button class="link" onclick={() => void abrirNoObsidian(d.dia)}>
                  Abrir no Obsidian
                </button>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
      {#if temMais}
        <button
          class="o-button o-button--secondary"
          onclick={() => void verMais()}
          disabled={carregando}
        >
          Ver mais
        </button>
      {/if}
    {/if}
  </div>

  <div class="botoes">
    <button class="o-button o-button--primary" onclick={aoVoltar}>Voltar</button>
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
  .semana {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }
  .lista,
  .itens {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .lista > li {
    border-bottom: var(--border-width) solid var(--color-line);
    padding: var(--space-1) 0;
  }
  .dia {
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    min-height: var(--size-field);
    background: none;
    border: none;
    padding: 0;
    font: inherit;
    color: var(--color-text);
    text-align: left;
    cursor: pointer;
  }
  .dia:focus-visible,
  .link:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus-ring);
    outline-offset: 2px;
  }
  .titulo {
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .marca {
    margin-left: var(--space-2);
    font-size: 12px;
    line-height: 16px;
    color: var(--color-pause-text);
  }
  .contagem {
    font-size: 12px;
    line-height: 16px;
    color: var(--color-text-muted);
    margin: 0;
  }
  .detalhe {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-2) 0 var(--space-2) var(--space-4);
  }
  .itens li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    min-height: 28px;
    align-items: center;
  }
  .vazio {
    color: var(--color-text-muted);
  }
  .erro {
    color: var(--color-alert);
  }
  .link {
    align-self: flex-start;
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
  .botoes {
    margin-top: var(--space-6);
  }
  .botoes :global(.o-button) {
    width: 100%;
  }
</style>
