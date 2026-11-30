<!--
  O anel do Pomodoro (componente Ring do design system). Mostra o quanto do ciclo já passou,
  o tempo que falta e uma legenda. O ponto fica "vazado" quando o relógio está parado ou pausado.
-->
<script lang="ts">
  import { PERIMETRO_DO_ANEL } from '../relogio'

  interface Props {
    /** De 0 a 1. */
    progresso: number
    tempo: string
    legenda: string
    /** O anel é verde (pausa) em vez de âmbar (foco). */
    pausa?: boolean
    /** Relógio parado ou pausado: ponto vazado, tempo em cinza. */
    segurado?: boolean
    /** A versão pequena da barra compacta: traço mais grosso e sem texto dentro. */
    compacto?: boolean
    /** O anel de um bloco do dia: violeta (rotina) ou rosa (lanche e almoço). */
    bloco?: 'rotina' | 'refeicao' | null
    /** Falso: o anel e o ponto pulam para o novo valor, sem andar (usado quando a próxima tarefa entra). */
    animar?: boolean
  }
  let {
    progresso,
    tempo,
    legenda,
    pausa = false,
    segurado = false,
    compacto = false,
    bloco = null,
    animar = true
  }: Props = $props()
  const traco = $derived(compacto ? 22.86 : 3.64)

  const falta = $derived(PERIMETRO_DO_ANEL * (1 - progresso))
</script>

<div
  class="o-ring"
  class:is-pause={pausa}
  class:is-routine={bloco === 'rotina'}
  class:is-meal={bloco === 'refeicao'}
  class:is-held={segurado}
  class:sem-transicao={!animar}
  role="progressbar"
  aria-label="Pomodoro"
  aria-valuenow={Math.round(progresso * 100)}
  aria-valuemin="0"
  aria-valuemax="100"
>
  <svg viewBox="0 0 160 160" aria-hidden="true">
    <circle class="o-ring__track" cx="80" cy="80" r="66" style="stroke-width: {traco}" />
    <circle
      class="o-ring__arc"
      cx="80"
      cy="80"
      r="66"
      stroke-dasharray={PERIMETRO_DO_ANEL}
      stroke-dashoffset={falta}
      transform="rotate(-90 80 80)"
      style="stroke-width: {traco}"
    />
    <!-- O ponto fica no topo e o grupo gira em volta do centro: assim ele anda junto com o traço. -->
    <g class="o-ring__orbit" style="transform: rotate({progresso * 360}deg)">
      <circle class="o-ring__dot" cx="80" cy="14" r="6.4" />
      <circle class="o-ring__dot-core" cx="80" cy="14" r="2.3" />
    </g>
  </svg>
  {#if !compacto}
    <div class="o-ring__time">
      <strong>{tempo}</strong>
      <small>{legenda}</small>
    </div>
  {/if}
</div>
