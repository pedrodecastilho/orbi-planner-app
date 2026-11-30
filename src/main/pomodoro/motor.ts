// O motor do Pomodoro: regras puras, sem relógio de verdade e sem arquivos.
// Recebe sempre "agora" (em ms) de quem chama, então dá para testar qualquer situação.
//
// Fases: parado -> foco -> pausa -> (espera-volta) -> foco -> ... ; depois do 4º ciclo a pausa é longa.
//  - A pausa começa sozinha no fim do foco.
//  - No fim da pausa o relógio ESPERA: o foco só volta a contar quando você toca em "Voltar ao foco".
//  - O relógio é calculado pelo instante em que a fase termina (`fimEm`), não por contagem de
//    segundos: continua certo mesmo se o computador atrasar o aplicativo.

import { progresso, restanteAgora, type EstadoDoRelogio } from '../../shared/relogio'

export { progresso, restanteAgora }

export interface ConfiguracaoDoPomodoro {
  focoMin: number
  pausaMin: number
  pausaLongaMin: number
  voltasAtePausaLonga: number
}

export const CONFIGURACAO_PADRAO: ConfiguracaoDoPomodoro = {
  focoMin: 25,
  pausaMin: 5,
  pausaLongaMin: 15,
  voltasAtePausaLonga: 4
}

const MS_POR_MINUTO = 60_000

export type EventoDoRelogio =
  | { tipo: 'fim-do-ciclo'; ciclo: number; pausaLonga: boolean }
  | { tipo: 'fim-da-pausa'; pausaLonga: boolean }

/** O relógio no começo: parado, com o primeiro ciclo de foco pronto para começar. */
export function novoRelogio(config: ConfiguracaoDoPomodoro): EstadoDoRelogio {
  return {
    fase: 'parado',
    ciclo: 1,
    voltas: config.voltasAtePausaLonga,
    correndo: false,
    fimEm: null,
    restanteMs: config.focoMin * MS_POR_MINUTO,
    duracaoMs: config.focoMin * MS_POR_MINUTO,
    minutosDaFase: config.focoMin,
    pausadoPor: null,
    lembretes: []
  }
}

/** Parado: mostra o tempo do foco da configuração atual (se você a mudou). Não mexe nas outras fases. */
export function atualizarConfiguracao(
  e: EstadoDoRelogio,
  config: ConfiguracaoDoPomodoro
): EstadoDoRelogio {
  if (e.fase !== 'parado') return { ...e, voltas: config.voltasAtePausaLonga }
  return novoRelogio(config)
}

function comecarFoco(
  ciclo: number,
  config: ConfiguracaoDoPomodoro,
  agora: number
): EstadoDoRelogio {
  const duracaoMs = config.focoMin * MS_POR_MINUTO
  return {
    fase: 'foco',
    ciclo,
    voltas: config.voltasAtePausaLonga,
    correndo: true,
    fimEm: agora + duracaoMs,
    restanteMs: duracaoMs,
    duracaoMs,
    minutosDaFase: config.focoMin,
    pausadoPor: null,
    lembretes: []
  }
}

/**
 * O botão "Iniciar foco" (parado) e o Espaço: começa o foco, ou pausa/retoma o relógio durante o
 * foco. Nas pausas não faz nada (a pausa é para descansar, não para ser pausada).
 */
export function alternar(
  e: EstadoDoRelogio,
  config: ConfiguracaoDoPomodoro,
  agora: number
): EstadoDoRelogio {
  if (e.fase === 'parado') return comecarFoco(1, config, agora)
  if (e.fase !== 'foco') return e
  if (e.correndo) {
    return {
      ...e,
      correndo: false,
      fimEm: null,
      restanteMs: restanteAgora(e, agora),
      pausadoPor: 'voce'
    }
  }
  return { ...e, correndo: true, fimEm: agora + e.restanteMs, pausadoPor: null }
}

/**
 * Concluir ou pular a tarefa: o relógio volta a ficar parado no começo do foco (25:00), pronto para a
 * próxima tarefa. O ciclo do dia (quantos pomodoros faltam para a pausa longa) continua. Só vale no
 * foco ou parado: nas pausas o relógio não é mexido.
 */
export function zerar(e: EstadoDoRelogio, config: ConfiguracaoDoPomodoro): EstadoDoRelogio {
  if (e.fase !== 'parado' && e.fase !== 'foco') return e
  return { ...novoRelogio(config), ciclo: e.ciclo }
}

/**
 * "Voltar ao foco": encerra a pausa (ou a espera) e começa o próximo ciclo. Voltar antes do fim da
 * pausa a encurta e não conta pomodoro extra. Depois da pausa longa o ciclo volta a ser o 1.
 */
export function voltarAoFoco(
  e: EstadoDoRelogio,
  config: ConfiguracaoDoPomodoro,
  agora: number
): EstadoDoRelogio {
  if (e.fase !== 'pausa' && e.fase !== 'pausa-longa' && e.fase !== 'espera-volta') return e
  const proximo = e.ciclo >= config.voltasAtePausaLonga ? 1 : e.ciclo + 1
  return comecarFoco(proximo, config, agora)
}

/**
 * O computador dormiu (ou o aplicativo ficou parado) e o relógio só percebeu agora: se estava
 * contando o FOCO, ele fica pausado no ponto em que `ate` o deixou, para o tempo de sono não contar
 * (nem pomodoro). Nas pausas e nos outros estados nada muda: descansar durante o sono é normal.
 */
export function pausarPorSono(e: EstadoDoRelogio, ate: number): EstadoDoRelogio {
  if (e.fase !== 'foco' || !e.correndo || e.fimEm === null) return e
  return {
    ...e,
    correndo: false,
    fimEm: null,
    restanteMs: Math.max(0, e.fimEm - ate),
    pausadoPor: 'sono'
  }
}

/** Faz o relógio andar até `agora`: muda de fase quando o tempo da fase acaba. */
export function avancar(
  e: EstadoDoRelogio,
  config: ConfiguracaoDoPomodoro,
  agora: number
): { estado: EstadoDoRelogio; evento: EventoDoRelogio | null } {
  if (!e.correndo || e.fimEm === null || agora < e.fimEm) return { estado: e, evento: null }

  if (e.fase === 'foco') {
    const pausaLonga = e.ciclo >= config.voltasAtePausaLonga
    const minutos = pausaLonga ? config.pausaLongaMin : config.pausaMin
    const duracaoMs = minutos * MS_POR_MINUTO
    return {
      estado: {
        ...e,
        fase: pausaLonga ? 'pausa-longa' : 'pausa',
        voltas: config.voltasAtePausaLonga,
        correndo: true,
        fimEm: agora + duracaoMs,
        restanteMs: duracaoMs,
        duracaoMs,
        minutosDaFase: minutos,
        pausadoPor: null
      },
      evento: { tipo: 'fim-do-ciclo', ciclo: e.ciclo, pausaLonga }
    }
  }

  // Fim da pausa: o relógio espera você voltar.
  return {
    estado: {
      ...e,
      fase: 'espera-volta',
      correndo: false,
      fimEm: null,
      restanteMs: 0,
      pausadoPor: null
    },
    evento: { tipo: 'fim-da-pausa', pausaLonga: e.fase === 'pausa-longa' }
  }
}
