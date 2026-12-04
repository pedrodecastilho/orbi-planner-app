<!--
  Configurações: os valores ficam em Orbi/Configuracoes.md (o Orbi grava só a linha que você mexeu).
  Abre com Ctrl+, e fecha com Esc ou "Voltar". Cada campo salva ao sair dele.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import { ATALHO_PADRAO, atalhoDaTecla } from '../../../shared/atalho'
  import type { Configuracoes } from '../../../shared/configuracoes'
  import type { InfoDoBackup } from '../../../shared/tipos'
  import { avisoDeTamanho, descreverBackup } from '../backup'
  import { tocarSom } from '../som'
  import Atualizacao from './Atualizacao.svelte'
  import { aplicarTema } from '../tema'
  import {
    FAMILIAS_DE_SOM,
    MODOS_DO_TEMA,
    PALETAS,
    type FamiliaDeSom,
    type ModoDoTema,
    type Paleta
  } from '../../../shared/configuracoes'
  import { DURACOES_DA_REUNIAO, horaDoFim, rotuloDaDuracao } from '../../../shared/reuniao'

  interface Props {
    cofre: string | null
    aoVoltar: () => void
    aoTrocarPasta: () => void
  }
  let { cofre, aoVoltar, aoTrocarPasta }: Props = $props()

  let config = $state<Configuracoes | null>(null)
  let erro = $state<string | null>(null)

  onMount(() => {
    void window.api.lerConfiguracoes().then((c) => (config = c))
    void window.api.lerReuniaoAte().then((t) => (reuniaoAte = t))
    const pararReuniao = window.api.aoMudarAReuniao((t) => (reuniaoAte = t))
    void window.api.backupDoDia().then((r) => {
      ultimo = r.ultimo
      erroDoBackup = r.erro
      fazendo = false
    })
    return pararReuniao
  })

  // Grava um campo. Se o valor não vale, mostra o motivo e volta ao valor de antes.
  async function salvar(pedido: Partial<Configuracoes>): Promise<void> {
    const r = await window.api.salvarConfiguracoes(pedido)
    if (r.ok) {
      config = r.configuracoes
      erro = null
    } else {
      erro = r.erro
      config = await window.api.lerConfiguracoes()
    }
  }

  function aoMudarNumero(campo: keyof Configuracoes, evento: Event): void {
    const campoDeTexto = evento.currentTarget as HTMLInputElement
    void salvar({ [campo]: campoDeTexto.valueAsNumber }).then(() => {
      if (config) campoDeTexto.value = String(config[campo])
    })
  }

  function aoMudarHora(evento: Event): void {
    void salvar({ fimDoDia: (evento.currentTarget as HTMLInputElement).value })
  }

  /** Horário de atendimento dos chamados AMS (início e fim). */
  function aoMudarHoraDoAtendimento(
    campo: 'atendimentoInicio' | 'atendimentoFim',
    evento: Event
  ): void {
    const campoDeHora = evento.currentTarget as HTMLInputElement
    void salvar({ [campo]: campoDeHora.value }).then(() => {
      // Se o servidor recusou (fim antes do início, hora vazia), o campo volta ao valor guardado.
      if (config) campoDeHora.value = config[campo]
    })
  }

  function aoMudarVolume(evento: Event): void {
    void salvar({ volume: Number((evento.currentTarget as HTMLInputElement).value) })
  }

  // Trocar de família já toca um exemplo, para você ouvir a diferença.
  async function escolherTema(
    pedido: { paleta: Paleta } | { modoDoTema: ModoDoTema }
  ): Promise<void> {
    await salvar(pedido)
    if (config) aplicarTema(config.paleta, config.modoDoTema)
  }

  async function escolherFamilia(familia: FamiliaDeSom): Promise<void> {
    await salvar({ familiaDeSom: familia })
    if (config?.familiaDeSom === familia) tocarSom('lembrete', config.volume / 100, familia)
  }

  // ---- Atalho global de captura ----
  let gravandoAtalho = $state(false)

  // Enquanto espera a combinação, tudo que for apertado é a combinação (nada mais reage a ela).
  $effect(() => {
    if (!gravandoAtalho) return
    const aoApertar = (evento: KeyboardEvent): void => {
      evento.preventDefault()
      evento.stopPropagation()
      if (evento.key === 'Escape') {
        gravandoAtalho = false
        return
      }
      const atalho = atalhoDaTecla(evento)
      if (!atalho) return // só um modificador ou uma tecla sem Ctrl/Alt: continua esperando
      gravandoAtalho = false
      void salvar({ atalhoDeCaptura: atalho })
    }
    window.addEventListener('keydown', aoApertar, true)
    return () => window.removeEventListener('keydown', aoApertar, true)
  })

  // ---- Modo reunião ----
  let reuniaoAte = $state<number | null>(null)

  async function mudarAReuniao(minutos: number): Promise<void> {
    reuniaoAte = await window.api.definirReuniao(minutos)
  }

  // ---- Backup ----
  let ultimo = $state<InfoDoBackup | null>(null)
  let erroDoBackup = $state<string | null>(null)
  let fazendo = $state(true)

  async function fazerBackup(): Promise<void> {
    fazendo = true
    const r = await window.api.fazerBackup()
    ultimo = r.ultimo
    erroDoBackup = r.erro
    fazendo = false
  }

  const situacaoDoBackup = $derived(
    fazendo ? 'Fazendo backup…' : (erroDoBackup ?? descreverBackup(ultimo, new Date()))
  )

  const avisoDoTamanho = $derived(fazendo ? null : avisoDeTamanho(ultimo))

  function aoTeclar(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      evento.preventDefault()
      aoVoltar()
    }
  }
</script>

<svelte:window onkeydown={aoTeclar} />

<main class="tela">
  <header class="topo">
    <button class="link" onclick={aoVoltar} title="Esc">← Voltar</button>
    <h1 class="o-title">Configurações</h1>
  </header>

  {#if config}
    <div class="corpo">
      {#if erro}
        <p class="o-body erro" role="alert">{erro}</p>
      {/if}

      <section>
        <h2 class="o-context">Pomodoro</h2>
        <label class="o-setting">
          <span>Foco (minutos)</span>
          <input
            class="o-number"
            type="number"
            min="1"
            max="240"
            value={config.focoMin}
            onchange={(e) => aoMudarNumero('focoMin', e)}
          />
        </label>
        <label class="o-setting">
          <span>Pausa (minutos)</span>
          <input
            class="o-number"
            type="number"
            min="1"
            max="240"
            value={config.pausaMin}
            onchange={(e) => aoMudarNumero('pausaMin', e)}
          />
        </label>
        <div class="o-setting">
          <span>Pausa longa</span>
          <button
            class="o-toggle"
            role="switch"
            aria-checked={config.pausaLongaLigada}
            aria-label="Fazer uma pausa longa depois da última volta"
            onclick={() => config && salvar({ pausaLongaLigada: !config.pausaLongaLigada })}
          ></button>
        </div>
        <label class="o-setting">
          <span>Pausa longa (minutos)</span>
          <input
            class="o-number"
            type="number"
            min="1"
            max="240"
            value={config.pausaLongaMin}
            onchange={(e) => aoMudarNumero('pausaLongaMin', e)}
          />
        </label>
        <label class="o-setting">
          <span>Voltas até a pausa longa</span>
          <input
            class="o-number"
            type="number"
            min="1"
            max="12"
            value={config.voltasAtePausaLonga}
            onchange={(e) => aoMudarNumero('voltasAtePausaLonga', e)}
          />
        </label>
      </section>

      <section>
        <h2 class="o-context">Blocos do dia</h2>
        <label class="o-setting">
          <span>Rotina da manhã (minutos)</span>
          <input
            class="o-number"
            type="number"
            min="1"
            max="240"
            value={config.rotinaMin}
            onchange={(e) => aoMudarNumero('rotinaMin', e)}
          />
        </label>
        <label class="o-setting">
          <span>Lanche (minutos)</span>
          <input
            class="o-number"
            type="number"
            min="1"
            max="240"
            value={config.lancheMin}
            onchange={(e) => aoMudarNumero('lancheMin', e)}
          />
        </label>
        <label class="o-setting">
          <span>Almoço (minutos)</span>
          <input
            class="o-number"
            type="number"
            min="1"
            max="240"
            value={config.almocoMin}
            onchange={(e) => aoMudarNumero('almocoMin', e)}
          />
        </label>
      </section>

      <section>
        <h2 class="o-context">Fim do dia</h2>
        <label class="o-setting">
          <span>Lembrar de encerrar às</span>
          <input class="o-number" type="time" value={config.fimDoDia} onchange={aoMudarHora} />
        </label>
      </section>

      <section>
        <h2 class="o-context">Atendimento (chamados AMS)</h2>
        <label class="o-setting">
          <span>Início</span>
          <input
            class="o-number"
            type="time"
            value={config.atendimentoInicio}
            onchange={(e) => aoMudarHoraDoAtendimento('atendimentoInicio', e)}
          />
        </label>
        <label class="o-setting">
          <span>Fim</span>
          <input
            class="o-number"
            type="time"
            value={config.atendimentoFim}
            onchange={(e) => aoMudarHoraDoAtendimento('atendimentoFim', e)}
          />
        </label>
        <div class="o-setting">
          <span>Contar sábado e domingo</span>
          <button
            class="o-toggle"
            role="switch"
            aria-checked={config.atendimentoFimDeSemana}
            aria-label="Contar sábado e domingo"
            onclick={() =>
              config && salvar({ atendimentoFimDeSemana: !config.atendimentoFimDeSemana })}
          ></button>
        </div>
        <p class="o-body leitura dica">
          O SLA dos chamados corre só nesse horário. Feriados não são tratados.
        </p>
      </section>

      <section>
        <h2 class="o-context">Aparência</h2>
        <div class="o-setting familia">
          <span id="config-paleta">Paleta</span>
          <div class="o-segmented" role="radiogroup" aria-labelledby="config-paleta">
            {#each PALETAS as paleta (paleta.id)}
              <button
                type="button"
                role="radio"
                aria-checked={config.paleta === paleta.id}
                onclick={() => escolherTema({ paleta: paleta.id })}
              >
                {paleta.nome}
              </button>
            {/each}
          </div>
        </div>
        <div class="o-setting familia">
          <span id="config-modo">Modo</span>
          <div class="o-segmented" role="radiogroup" aria-labelledby="config-modo">
            {#each MODOS_DO_TEMA as modo (modo.id)}
              <button
                type="button"
                role="radio"
                aria-checked={config.modoDoTema === modo.id}
                onclick={() => escolherTema({ modoDoTema: modo.id })}
              >
                {modo.nome}
              </button>
            {/each}
          </div>
        </div>
      </section>

      <section>
        <h2 class="o-context">Sons</h2>
        <label class="o-setting">
          <span>Volume</span>
          <span class="volume">
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={config.volume}
              onchange={aoMudarVolume}
              aria-label="Volume dos sons"
            />
            <span class="o-setting__value">{config.volume}%</span>
          </span>
        </label>
        <div class="o-setting familia">
          <span id="config-familia">Família do som</span>
          <div class="o-segmented" role="radiogroup" aria-labelledby="config-familia">
            {#each FAMILIAS_DE_SOM as familia (familia.id)}
              <button
                role="radio"
                aria-checked={config.familiaDeSom === familia.id}
                onclick={() => escolherFamilia(familia.id)}
              >
                {familia.nome}
              </button>
            {/each}
          </div>
        </div>
        <div class="o-setting">
          <span>Ouvir um som de teste</span>
          <button
            class="o-setting__link"
            onclick={() => tocarSom('lembrete', (config?.volume ?? 0) / 100, config?.familiaDeSom)}
          >
            Ouvir
          </button>
        </div>
        <div class="o-setting">
          <span>Som ao concluir uma tarefa</span>
          <button
            class="o-toggle"
            role="switch"
            aria-checked={config.somConcluir}
            aria-label="Som ao concluir uma tarefa"
            onclick={() => config && salvar({ somConcluir: !config.somConcluir })}
          ></button>
        </div>
        <div class="o-setting">
          <span>Som ao encerrar o dia</span>
          <button
            class="o-toggle"
            role="switch"
            aria-checked={config.somEncerrar}
            aria-label="Som ao encerrar o dia"
            onclick={() => config && salvar({ somEncerrar: !config.somEncerrar })}
          ></button>
        </div>
        <div class="o-setting">
          {#if reuniaoAte !== null}
            <span>Modo reunião até {horaDoFim(reuniaoAte)}</span>
            <button class="o-setting__link" onclick={() => mudarAReuniao(0)}>Desligar</button>
          {:else}
            <span id="config-reuniao">Modo reunião</span>
            <span class="duracoes" role="group" aria-labelledby="config-reuniao">
              {#each DURACOES_DA_REUNIAO as minutos (minutos)}
                <button class="o-setting__link" onclick={() => mudarAReuniao(minutos)}>
                  {rotuloDaDuracao(minutos)}
                </button>
              {/each}
            </span>
          {/if}
        </div>
        <p class="o-body leitura dica">
          No modo reunião não há sons nem avisos do Windows. O relógio continua e os avisos aparecem
          na janela.
        </p>
      </section>

      <section>
        <h2 class="o-context">Captura rápida</h2>
        <div class="o-setting">
          <span>Atalho global</span>
          <button
            class="o-toggle"
            role="switch"
            aria-checked={config.atalhoDeCaptura !== ''}
            aria-label="Atalho global de captura"
            onclick={() =>
              config && salvar({ atalhoDeCaptura: config.atalhoDeCaptura ? '' : ATALHO_PADRAO })}
          ></button>
        </div>
        {#if config.atalhoDeCaptura}
          <div class="o-setting">
            <span>Combinação</span>
            <button class="o-setting__link" onclick={() => (gravandoAtalho = !gravandoAtalho)}>
              {gravandoAtalho
                ? 'Aperte as teclas… (Esc cancela)'
                : `${config.atalhoDeCaptura} · Trocar`}
            </button>
          </div>
        {/if}
        <p class="o-body leitura dica">
          Abre a captura de tarefa de qualquer programa, com o Orbi escondido ou não.
        </p>
      </section>

      <section>
        <h2 class="o-context">Janela</h2>
        <div class="o-setting">
          <span>Sempre por cima</span>
          <button
            class="o-toggle"
            role="switch"
            aria-checked={config.semprePorCima}
            aria-label="Manter a janela por cima das outras"
            onclick={() => config && salvar({ semprePorCima: !config.semprePorCima })}
          ></button>
        </div>
        <div class="o-setting">
          <span id="config-expandir">Expandir para</span>
          <div class="o-segmented" role="radiogroup" aria-labelledby="config-expandir">
            <button
              role="radio"
              aria-checked={config.expandirPara === 'cima'}
              onclick={() => salvar({ expandirPara: 'cima' })}
            >
              Cima
            </button>
            <button
              role="radio"
              aria-checked={config.expandirPara === 'baixo'}
              onclick={() => salvar({ expandirPara: 'baixo' })}
            >
              Baixo
            </button>
          </div>
        </div>
        <div class="o-setting">
          <span>Recolher ao sair da janela</span>
          <button
            class="o-toggle"
            role="switch"
            aria-checked={config.recolherAoPerderOFoco}
            aria-label="Recolher a janela para a barra compacta ao sair dela"
            onclick={() =>
              config && salvar({ recolherAoPerderOFoco: !config.recolherAoPerderOFoco })}
          ></button>
        </div>
        <div class="o-setting">
          <span>Iniciar com o Windows</span>
          <button
            class="o-toggle"
            role="switch"
            aria-checked={config.iniciarComWindows}
            aria-label="Iniciar o Orbi com o Windows"
            onclick={() => config && salvar({ iniciarComWindows: !config.iniciarComWindows })}
          ></button>
        </div>
        <p class="o-setting__value esquerda">
          O X da janela esconde o Orbi na bandeja. Para fechar de vez, use Sair no menu da bandeja.
          Iniciar com o Windows só vale no Orbi instalado.
        </p>
      </section>

      <section>
        <h2 class="o-context">Backup</h2>
        <div class="o-setting">
          <span class="o-setting__value esquerda" class:erro={erroDoBackup !== null} role="status">
            {situacaoDoBackup}
          </span>
          <button class="o-setting__link" onclick={fazerBackup} disabled={fazendo}>
            Fazer agora
          </button>
        </div>
        {#if avisoDoTamanho}
          <p class="o-body" role="status">{avisoDoTamanho}</p>
        {/if}
      </section>

      <section>
        <h2 class="o-context">Atualização</h2>
        <Atualizacao />
      </section>

      <section>
        <h2 class="o-context">Cofre</h2>
        <div class="o-setting">
          <span class="o-setting__value esquerda">{cofre ?? ''}</span>
          <button class="o-setting__link" onclick={aoTrocarPasta}>Trocar</button>
        </div>
      </section>
    </div>
  {:else}
    <p class="o-body">Carregando…</p>
  {/if}
</main>

<style>
  /* Quatro famílias não cabem ao lado do nome: o nome fica em cima e a escolha ocupa a largura toda. */
  .duracoes {
    display: flex;
    gap: var(--space-3);
  }
  .dica {
    width: 296px;
    max-width: 100%;
    text-align: left;
    margin: var(--space-2) 0 0;
  }
  .familia {
    flex-direction: column;
    align-items: stretch;
    height: auto;
    gap: var(--space-2);
    padding-block: var(--space-2);
  }
  .familia :global(.o-segmented) {
    display: flex;
  }
  .familia :global(.o-segmented button) {
    flex: 1;
    padding-inline: 0;
  }
  .tela {
    height: 100%;
    box-sizing: border-box;
    padding: var(--space-4) var(--space-8) var(--space-4);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .topo {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
  }
  .corpo {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding-right: var(--space-3);
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  section {
    display: flex;
    flex-direction: column;
  }
  .corpo :global(.o-setting) {
    width: 100%;
  }
  .volume {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .volume input {
    width: 110px;
  }
  .esquerda {
    text-align: left;
  }
  .erro {
    color: var(--color-alert);
  }
  .link {
    background: none;
    border: none;
    padding: var(--space-1) 0;
    font: inherit;
    font-size: 12px;
    line-height: 16px;
    color: var(--color-accent-text);
    text-decoration: underline;
    cursor: pointer;
  }
</style>
