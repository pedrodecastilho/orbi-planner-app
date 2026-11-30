import { describe, expect, it } from 'vitest'
import type { EstadoDoRelogio } from '../src/shared/relogio'
import {
  alternar,
  avancar,
  novoRelogio,
  pausarPorSono,
  restanteAgora,
  type ConfiguracaoDoPomodoro,
  type EventoDoRelogio
} from '../src/main/pomodoro/motor'
import { LIMITE_DE_SONO_MS, Relogio } from '../src/main/pomodoro/relogio'
import { AVISO_DE_SONO, contextoDoFocoPausado } from '../src/renderer/src/relogio'

const MIN = 60_000
const config: ConfiguracaoDoPomodoro = {
  focoMin: 25,
  pausaMin: 5,
  pausaLongaMin: 15,
  voltasAtePausaLonga: 4,
  pausaLongaLigada: true,
  rotinaMin: 15,
  lancheMin: 15,
  almocoMin: 60
}
const T0 = 1_000_000_000_000

describe('motor: pausarPorSono', () => {
  it('pausa o foco no ponto em que o computador parou, sem contar o sono', () => {
    const e = alternar(novoRelogio(config), config, T0)
    const dormiu = pausarPorSono(e, T0 + 10 * MIN)
    expect(dormiu).toMatchObject({
      fase: 'foco',
      correndo: false,
      fimEm: null,
      restanteMs: 15 * MIN,
      pausadoPor: 'sono'
    })
    // horas depois, nada mudou e nenhum evento (nenhum pomodoro) acontece
    expect(restanteAgora(dormiu, T0 + 600 * MIN)).toBe(15 * MIN)
    expect(avancar(dormiu, config, T0 + 600 * MIN)).toEqual({ estado: dormiu, evento: null })
  })

  it('você retoma de onde parou e a causa da pausa some', () => {
    const e = pausarPorSono(alternar(novoRelogio(config), config, T0), T0 + 10 * MIN)
    const T1 = T0 + 500 * MIN // o computador acordou muito depois
    const retomado = alternar(e, config, T1)
    expect(retomado).toMatchObject({ correndo: true, fimEm: T1 + 15 * MIN, pausadoPor: null })
  })

  it('pausar você mesmo marca "voce"; retomar limpa', () => {
    let e = alternar(novoRelogio(config), config, T0)
    e = alternar(e, config, T0 + MIN)
    expect(e.pausadoPor).toBe('voce')
    e = alternar(e, config, T0 + 2 * MIN)
    expect(e.pausadoPor).toBeNull()
  })

  it('não mexe em nada fora do foco correndo', () => {
    const parado = novoRelogio(config)
    expect(pausarPorSono(parado, T0)).toBe(parado)

    const pausadoPorVoce = alternar(alternar(novoRelogio(config), config, T0), config, T0 + MIN)
    expect(pausarPorSono(pausadoPorVoce, T0 + 5 * MIN)).toBe(pausadoPorVoce)

    let pausa = alternar(novoRelogio(config), config, T0)
    pausa = avancar(pausa, config, T0 + 25 * MIN).estado // começou a pausa
    expect(pausa.fase).toBe('pausa')
    expect(pausarPorSono(pausa, T0 + 27 * MIN)).toBe(pausa)
  })

  it('o foco que acabou não fica pausado por engano (o fim vem antes, em quem chama)', () => {
    const e = alternar(novoRelogio(config), config, T0)
    // dormiu "até" depois do fim: o que falta é 0, não negativo
    expect(pausarPorSono(e, T0 + 99 * MIN).restanteMs).toBe(0)
  })
})

describe('Relogio: percebe que o computador dormiu', () => {
  function criar(): {
    r: Relogio
    estados: EstadoDoRelogio[]
    eventos: EventoDoRelogio[]
    dormiu: { vezes: number }
    mover: (ms: number) => void
    passar: (ms: number) => void
  } {
    let agora = T0
    const estados: EstadoDoRelogio[] = []
    const eventos: EventoDoRelogio[] = []
    const dormiu = { vezes: 0 }
    const r = new Relogio({
      lerConfiguracao: () => config,
      aoMudar: (e) => estados.push(e),
      aoAcontecer: (ev) => eventos.push(ev),
      aoDormir: () => dormiu.vezes++,
      agora: () => agora
    })
    const passar = (ms: number): void => {
      for (let falta = ms; falta > 0; falta -= 500) {
        agora += Math.min(500, falta)
        r.andar()
      }
    }
    return { r, estados, eventos, dormiu, mover: (ms) => (agora += ms), passar }
  }

  it('uma noite de sono no meio do foco: pausa, avisa e não conta pomodoro', () => {
    const { r, eventos, dormiu, mover } = criar()
    r.agir('alternar')
    // 1 minuto de foco normal
    for (let i = 0; i < 120; i++) {
      mover(500)
      r.andar()
    }
    const antes = r.estadoAtual()
    expect(antes.correndo).toBe(true)

    mover(8 * 60 * MIN) // 8 horas dormindo
    r.andar()

    const depois = r.estadoAtual()
    expect(depois).toMatchObject({ fase: 'foco', correndo: false, pausadoPor: 'sono' })
    // faltavam 24 min quando ele parou: o sono não foi descontado
    expect(depois.restanteMs).toBeGreaterThan(23 * MIN)
    expect(depois.restanteMs).toBeLessThanOrEqual(24 * MIN)
    expect(dormiu.vezes).toBe(1)
    expect(eventos).toEqual([]) // nada de "fim do ciclo", nada de pomodoro
  })

  it('depois de dormir, o relógio continua pausado até você retomar', () => {
    const { r, mover, passar } = criar()
    r.agir('alternar')
    passar(2 * MIN)
    mover(60 * MIN)
    r.andar()
    const restante = r.estadoAtual().restanteMs
    passar(30 * MIN)
    expect(r.estadoAtual()).toMatchObject({ correndo: false, restanteMs: restante })
    r.agir('alternar')
    expect(r.estadoAtual()).toMatchObject({ correndo: true, pausadoPor: null })
  })

  it('atrasos pequenos (abaixo do limite) não contam como sono', () => {
    const { r, dormiu, mover } = criar()
    r.agir('alternar')
    mover(LIMITE_DE_SONO_MS - 1000)
    r.andar()
    expect(r.estadoAtual().correndo).toBe(true)
    expect(dormiu.vezes).toBe(0)
  })

  it('dormir durante a PAUSA não pausa nada: a pausa só termina (e o relógio espera você)', () => {
    const { r, eventos, dormiu, passar, mover } = criar()
    r.agir('alternar')
    passar(25 * MIN) // fim do foco: começa a pausa
    expect(r.estadoAtual().fase).toBe('pausa')
    mover(3 * 60 * MIN)
    r.andar()
    expect(r.estadoAtual().fase).toBe('espera-volta')
    expect(dormiu.vezes).toBe(0)
    expect(eventos.map((e) => e.tipo)).toEqual(['fim-do-ciclo', 'fim-da-pausa'])
  })

  it('dormir com o relógio pausado por você não muda nada', () => {
    const { r, dormiu, passar, mover } = criar()
    r.agir('alternar')
    passar(MIN)
    r.agir('alternar') // pausa por você
    const antes = r.estadoAtual()
    mover(5 * 60 * MIN)
    r.andar()
    expect(r.estadoAtual()).toEqual(antes)
    expect(dormiu.vezes).toBe(0)
  })

  it('dormir de novo depois de retomar pausa outra vez', () => {
    const { r, dormiu, passar, mover } = criar()
    r.agir('alternar')
    passar(MIN)
    mover(60 * MIN)
    r.andar()
    r.agir('alternar')
    passar(MIN)
    mover(60 * MIN)
    r.andar()
    expect(dormiu.vezes).toBe(2)
    expect(r.estadoAtual().pausadoPor).toBe('sono')
  })
})

describe('textos do foco pausado', () => {
  it('"Pausado por você" ou "Relógio pausado" quando foi o sono', () => {
    const base: EstadoDoRelogio = { ...novoRelogio(config), fase: 'foco' }
    expect(contextoDoFocoPausado({ ...base, pausadoPor: 'voce' })).toBe('Pausado por você')
    expect(contextoDoFocoPausado({ ...base, pausadoPor: 'sono' })).toBe('Relógio pausado')
  })

  it('o aviso de sono diz o fato e o que acontece com a contagem, sem exclamação', () => {
    expect(AVISO_DE_SONO).toContain('dormiu')
    expect(AVISO_DE_SONO).toContain('pomodoro')
    expect(AVISO_DE_SONO).not.toContain('!')
  })
})
