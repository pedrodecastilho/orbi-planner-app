<!--
  O anel do Pomodoro (componente Ring do design system). Mostra o quanto do ciclo já passou,
  o tempo que falta e uma legenda. O ponto fica "vazado" quando o relógio está parado ou pausado.
-->
<script lang="ts">
  import { PERIMETRO_DO_ANEL, posicaoDoPonto } from '../relogio'

  interface Props {
    /** De 0 a 1. */
    progresso: number
    tempo: string
    legenda: string
    /** O anel é verde (pausa) em vez de âmbar (foco). */
    pausa?: boolean
    /** Relógio parado ou pausado: ponto vazado, tempo em cinza. */
    segurado?: boolean
  }
  let { progresso, tempo, legenda, pausa = false, segurado = false }: Props = $props()

  const ponto = $derived(posicaoDoPonto(progresso))
  const falta = $derived(PERIMETRO_DO_ANEL * (1 - progresso))
</script>

<div
  class="o-ring"
  class:is-pause={pausa}
  class:is-held={segurado}
  role="progressbar"
  aria-label="Pomodoro"
  aria-valuenow={Math.round(progresso * 100)}
  aria-valuemin="0"
  aria-valuemax="100"
>
  <svg viewBox="0 0 160 160" aria-hidden="true">
    <circle class="o-ring__track" cx="80" cy="80" r="66" style="stroke-width: 3.64" />
    <circle
      class="o-ring__arc"
      cx="80"
      cy="80"
      r="66"
      stroke-dasharray={PERIMETRO_DO_ANEL}
      stroke-dashoffset={falta}
      transform="rotate(-90 80 80)"
      style="stroke-width: 3.64"
    />
    <circle class="o-ring__dot" cx={ponto.x} cy={ponto.y} r="6.4" />
    <circle class="o-ring__dot-core" cx={ponto.x} cy={ponto.y} r="2.3" />
  </svg>
  <div class="o-ring__time">
    <strong>{tempo}</strong>
    <small>{legenda}</small>
  </div>
</div>
