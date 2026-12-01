import { describe, expect, it } from 'vitest'
import { Relogio } from '../src/main/pomodoro/relogio'

const config = {
  focoMin: 25,
  pausaMin: 5,
  pausaLongaMin: 15,
  voltasAtePausaLonga: 4,
  pausaLongaLigada: false,
  rotinaMin: 15,
  lancheMin: 15,
  almocoMin: 60
}

function novo(): { r: Relogio; passar: (ms: number) => void } {
  let agora = 1_000_000_000_000
  const r = new Relogio({
    lerConfiguracao: () => config,
    aoMudar: () => undefined,
    aoAcontecer: () => undefined,
    agora: () => agora
  })
  return {
    r,
    passar: (ms) => {
      agora += ms
      r.andar()
    }
  }
}

describe('fim do dia: reiniciar o relógio', () => {
  it('com o foco contando, para e volta a 25:00 parado, no primeiro ciclo', () => {
    const { r, passar } = novo()
    r.agir('alternar')
    for (let i = 0; i < 600; i++) passar(1000)
    expect(r.estadoAtual().correndo).toBe(true)
    r.reiniciar()
    const e = r.estadoAtual()
    expect(e.fase).toBe('parado')
    expect(e.correndo).toBe(false)
    expect(e.restanteMs).toBe(25 * 60_000)
    expect(e.ciclo).toBe(1)
  })

  it('numa pausa e num bloco do dia também zera', () => {
    const { r } = novo()
    r.agir('lanche')
    expect(r.estadoAtual().fase).toBe('bloco')
    r.reiniciar()
    expect(r.estadoAtual().fase).toBe('parado')
  })

  it('depois de zerar, o relógio volta a funcionar', () => {
    const { r } = novo()
    r.reiniciar()
    r.agir('alternar')
    expect(r.estadoAtual().fase).toBe('foco')
    expect(r.estadoAtual().correndo).toBe(true)
  })
})
