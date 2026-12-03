import { describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { EstadoDoRelogio } from '../src/shared/relogio'
import {
  CONFIGURACAO_PADRAO,
  alternar,
  atualizarConfiguracao,
  avancar,
  novoRelogio,
  progresso,
  restanteAgora,
  voltarAoFoco,
  zerar,
  iniciarBloco,
  blocoNaoIniciado,
  type ConfiguracaoDoPomodoro,
  type EventoDoRelogio
} from '../src/main/pomodoro/motor'
import { Relogio } from '../src/main/pomodoro/relogio'
import { lerConfiguracaoDoCofre, lerConfiguracaoDoTexto } from '../src/main/pomodoro/configuracao'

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

describe('motor: começo', () => {
  it('começa parado, com o foco inteiro pela frente', () => {
    const e = novoRelogio(config)
    expect(e).toMatchObject({ fase: 'parado', ciclo: 1, correndo: false, restanteMs: 25 * MIN })
    expect(progresso(e, T0)).toBe(0)
  })

  it('alternar em "parado" começa o foco', () => {
    const e = alternar(novoRelogio(config), config, T0)
    expect(e).toMatchObject({ fase: 'foco', ciclo: 1, correndo: true, fimEm: T0 + 25 * MIN })
  })

  it('mudar a configuração com o relógio parado atualiza o tempo mostrado', () => {
    const e = atualizarConfiguracao(novoRelogio(config), { ...config, focoMin: 50 })
    expect(e.restanteMs).toBe(50 * MIN)
  })
})

describe('motor: foco, pausar e retomar', () => {
  it('o tempo que falta e o anel andam com o relógio', () => {
    const e = alternar(novoRelogio(config), config, T0)
    expect(restanteAgora(e, T0 + 10 * MIN)).toBe(15 * MIN)
    expect(progresso(e, T0 + 10 * MIN)).toBeCloseTo(0.4)
  })

  it('pausar guarda o que falta; retomar continua de onde parou', () => {
    let e = alternar(novoRelogio(config), config, T0)
    e = alternar(e, config, T0 + 10 * MIN) // pausa com 15 min restantes
    expect(e).toMatchObject({ correndo: false, fimEm: null, restanteMs: 15 * MIN })
    // 1 hora depois, nada mudou
    expect(restanteAgora(e, T0 + 70 * MIN)).toBe(15 * MIN)
    expect(avancar(e, config, T0 + 70 * MIN).evento).toBeNull()

    e = alternar(e, config, T0 + 70 * MIN) // retoma
    expect(e).toMatchObject({ correndo: true, fimEm: T0 + 85 * MIN })
  })

  it('durante a pausa o Espaço não faz nada', () => {
    let e = alternar(novoRelogio(config), config, T0)
    ;({ estado: e } = avancar(e, config, T0 + 25 * MIN))
    expect(e.fase).toBe('pausa')
    expect(alternar(e, config, T0 + 26 * MIN)).toBe(e)
  })
})

describe('motor: fim do foco e da pausa', () => {
  function ate(fase: EstadoDoRelogio['fase'], ciclo: number): { e: EstadoDoRelogio; t: number } {
    // Anda o relógio, voltando ao foco logo depois de cada pausa, até a fase e o ciclo pedidos.
    let e = alternar(novoRelogio(config), config, T0)
    let t = T0
    for (let i = 0; i < 40 && !(e.fase === fase && e.ciclo === ciclo); i++) {
      t = e.fimEm ?? t
      const r = avancar(e, config, t)
      e = r.estado
      if (e.fase === 'espera-volta' && !(fase === 'espera-volta' && e.ciclo === ciclo)) {
        e = voltarAoFoco(e, config, t)
      }
    }
    return { e, t }
  }

  it('no fim do foco a pausa começa sozinha e avisa', () => {
    const e = alternar(novoRelogio(config), config, T0)
    const r = avancar(e, config, T0 + 25 * MIN)
    expect(r.evento).toEqual<EventoDoRelogio>({ tipo: 'fim-do-ciclo', ciclo: 1, pausaLonga: false })
    expect(r.estado).toMatchObject({
      fase: 'pausa',
      ciclo: 1,
      correndo: true,
      fimEm: T0 + 30 * MIN,
      minutosDaFase: 5
    })
  })

  it('antes do fim nada acontece', () => {
    const e = alternar(novoRelogio(config), config, T0)
    expect(avancar(e, config, T0 + 25 * MIN - 1)).toEqual({ estado: e, evento: null })
  })

  it('no fim da pausa o relógio espera você voltar (não conta sozinho)', () => {
    let e = alternar(novoRelogio(config), config, T0)
    ;({ estado: e } = avancar(e, config, T0 + 25 * MIN))
    const r = avancar(e, config, T0 + 30 * MIN)
    expect(r.evento).toEqual<EventoDoRelogio>({ tipo: 'fim-da-pausa', pausaLonga: false })
    expect(r.estado).toMatchObject({ fase: 'espera-volta', correndo: false, restanteMs: 0 })
    expect(progresso(r.estado, T0 + 99 * MIN)).toBe(1)
    // horas depois, continua esperando
    expect(avancar(r.estado, config, T0 + 300 * MIN).evento).toBeNull()
  })

  it('voltar ao foco depois da espera começa o ciclo seguinte', () => {
    const { e, t } = ate('espera-volta', 1)
    const novo = voltarAoFoco(e, config, t + 5 * MIN)
    expect(novo).toMatchObject({ fase: 'foco', ciclo: 2, correndo: true })
  })

  it('"Voltar ao foco agora" no meio da pausa a encurta', () => {
    let e = alternar(novoRelogio(config), config, T0)
    ;({ estado: e } = avancar(e, config, T0 + 25 * MIN))
    const novo = voltarAoFoco(e, config, T0 + 27 * MIN)
    expect(novo).toMatchObject({ fase: 'foco', ciclo: 2, correndo: true, fimEm: T0 + 52 * MIN })
  })

  it('depois do 4º ciclo a pausa é longa e avisa', () => {
    const { e, t } = ate('foco', 4)
    const r = avancar(e, config, t + 25 * MIN)
    expect(r.evento).toEqual<EventoDoRelogio>({ tipo: 'fim-do-ciclo', ciclo: 4, pausaLonga: true })
    expect(r.estado).toMatchObject({ fase: 'pausa-longa', minutosDaFase: 15 })
  })

  it('depois da pausa longa o ciclo volta a ser o 1', () => {
    const { e, t } = ate('espera-volta', 4)
    expect(voltarAoFoco(e, config, t)).toMatchObject({ fase: 'foco', ciclo: 1 })
  })

  it('o fim da pausa longa também avisa', () => {
    let e = alternar(novoRelogio(config), config, T0)
    // 4 ciclos
    for (let ciclo = 1; ciclo <= 4; ciclo++) {
      e = avancar(e, config, e.fimEm as number).estado // fim do foco: começa a pausa
      if (ciclo < 4) {
        const fimDaPausa = e.fimEm as number
        e = voltarAoFoco(avancar(e, config, fimDaPausa).estado, config, fimDaPausa)
      }
    }
    expect(e.fase).toBe('pausa-longa')
    const r = avancar(e, config, e.fimEm as number)
    expect(r.evento).toEqual<EventoDoRelogio>({ tipo: 'fim-da-pausa', pausaLonga: true })
  })

  it('"Voltar" não faz nada durante o foco nem parado', () => {
    const parado = novoRelogio(config)
    expect(voltarAoFoco(parado, config, T0)).toBe(parado)
    const foco = alternar(parado, config, T0)
    expect(voltarAoFoco(foco, config, T0)).toBe(foco)
  })

  it('um atraso grande (computador ocupado) não pula fases: cada passo muda uma fase', () => {
    const e = alternar(novoRelogio(config), config, T0)
    const r = avancar(e, config, T0 + 500 * MIN)
    expect(r.estado.fase).toBe('pausa')
  })
})

describe('Relogio (com relógio falso)', () => {
  function criar(cfg = config): {
    r: Relogio
    avisos: EstadoDoRelogio[]
    eventos: EventoDoRelogio[]
    mover: (ms: number) => void
    passar: (ms: number) => void
  } {
    let agora = T0
    const avisos: EstadoDoRelogio[] = []
    const eventos: EventoDoRelogio[] = []
    const r = new Relogio({
      lerConfiguracao: () => cfg,
      aoMudar: (e) => avisos.push(e),
      aoAcontecer: (ev) => eventos.push(ev),
      agora: () => agora
    })
    // "Passar" o tempo como ele passa de verdade: um passo a cada meio segundo.
    const passar = (ms: number): void => {
      for (let falta = ms; falta > 0; falta -= 500) {
        agora += Math.min(500, falta)
        r.andar()
      }
    }
    return { r, avisos, eventos, mover: (ms) => (agora += ms), passar }
  }

  it('alternar começa o foco e avisa a tela', () => {
    const { r, avisos } = criar()
    r.agir('alternar')
    expect(r.estadoAtual().fase).toBe('foco')
    expect(avisos).toHaveLength(1)
  })

  it('andar sem nada novo não avisa a tela', () => {
    const { r, avisos } = criar()
    r.agir('alternar')
    r.andar()
    r.andar()
    expect(avisos).toHaveLength(1)
  })

  it('percorre foco, pausa e espera, avisando só nas mudanças de fase', () => {
    const { r, avisos, eventos, passar } = criar()
    r.agir('alternar')
    passar(25 * MIN)
    expect(r.estadoAtual().fase).toBe('pausa')
    passar(5 * MIN)
    expect(r.estadoAtual().fase).toBe('espera-volta')
    expect(eventos.map((e) => e.tipo)).toEqual(['fim-do-ciclo', 'fim-da-pausa'])
    r.agir('voltar')
    expect(r.estadoAtual()).toMatchObject({ fase: 'foco', ciclo: 2 })
    expect(avisos.map((a) => a.fase)).toEqual(['foco', 'pausa', 'espera-volta', 'foco'])
  })

  it('"voltar" na espera é o único jeito de recomeçar', () => {
    const { r, passar } = criar()
    r.agir('alternar')
    passar(25 * MIN)
    passar(60 * MIN)
    passar(600 * MIN)
    expect(r.estadoAtual().fase).toBe('espera-volta')
  })
})

describe('configuração do Pomodoro', () => {
  it('lê os minutos de Configuracoes.md', () => {
    expect(
      lerConfiguracaoDoTexto(
        [
          '---',
          'foco_minutos: 50',
          'pausa_minutos: 10',
          'pausa_longa_minutos: 30',
          'voltas_ate_pausa_longa: 3',
          '---',
          ''
        ].join('\n')
      )
    ).toMatchObject({ focoMin: 50, pausaMin: 10, pausaLongaMin: 30, voltasAtePausaLonga: 3 })
  })

  it('campo ausente, inválido ou fora dos limites vira o padrão', () => {
    expect(lerConfiguracaoDoTexto('')).toEqual(CONFIGURACAO_PADRAO)
    expect(
      lerConfiguracaoDoTexto(
        [
          '---',
          'foco_minutos: muito',
          'pausa_minutos: -3',
          'pausa_longa_minutos: 9999',
          'voltas_ate_pausa_longa: 2.5',
          '---'
        ].join('\n')
      )
    ).toEqual(CONFIGURACAO_PADRAO)
  })

  it('frontmatter quebrado vira o padrão', () => {
    expect(lerConfiguracaoDoTexto(['---', 'foco_minutos: [25', '---'].join('\n'))).toEqual(
      CONFIGURACAO_PADRAO
    )
  })

  it('valor parcial: só o que é válido muda', () => {
    expect(lerConfiguracaoDoTexto(['---', 'foco_minutos: 1', '---'].join('\n'))).toEqual({
      ...CONFIGURACAO_PADRAO,
      focoMin: 1
    })
  })

  it('lê do arquivo do cofre; sem cofre ou sem arquivo, o padrão', () => {
    expect(lerConfiguracaoDoCofre(null)).toEqual(CONFIGURACAO_PADRAO)
    const cofre = mkdtempSync(join(tmpdir(), 'orbi-config-'))
    try {
      expect(lerConfiguracaoDoCofre(cofre)).toEqual(CONFIGURACAO_PADRAO)
      mkdirSync(join(cofre, 'Orbi'))
      writeFileSync(
        join(cofre, 'Orbi', 'Configuracoes.md'),
        ['---', 'foco_minutos: 2', '---'].join('\n')
      )
      expect(lerConfiguracaoDoCofre(cofre).focoMin).toBe(2)
    } finally {
      rmSync(cofre, { recursive: true, force: true })
    }
  })
})

describe('motor: zerar ao concluir ou pular', () => {
  it('no foco correndo, volta a parado em 25:00 sem perder o ciclo', () => {
    let e = alternar(novoRelogio(config), config, T0)
    e = { ...e, ciclo: 3 }
    const z = zerar(e, config)
    expect(z).toEqual({ ...novoRelogio(config), ciclo: 3 })
    expect(z.fase).toBe('parado')
    expect(z.correndo).toBe(false)
    expect(z.restanteMs).toBe(25 * MIN)
  })

  it('no foco pausado por você, também zera', () => {
    let e = alternar(novoRelogio(config), config, T0)
    e = alternar(e, config, T0 + 10 * MIN)
    expect(zerar(e, config).fase).toBe('parado')
    expect(zerar(e, config).restanteMs).toBe(25 * MIN)
  })

  it('parado continua igual', () => {
    expect(zerar(novoRelogio(config), config)).toEqual(novoRelogio(config))
  })

  it('nas pausas não mexe em nada', () => {
    const { estado } = avancar(alternar(novoRelogio(config), config, T0), config, T0 + 25 * MIN)
    expect(estado.fase).toBe('pausa')
    expect(zerar(estado, config)).toBe(estado)
  })

  it('o Relogio aceita a ação "zerar"', () => {
    let agora = T0
    const r = new Relogio({
      lerConfiguracao: () => config,
      aoMudar: () => {},
      aoAcontecer: () => {},
      agora: () => agora
    })
    r.agir('alternar')
    agora += 5 * MIN
    r.agir('zerar')
    expect(r.estadoAtual().fase).toBe('parado')
    expect(r.estadoAtual().restanteMs).toBe(25 * MIN)
  })
})

describe('motor: blocos do dia', () => {
  it('o bloco escolhido espera o "Iniciar": abre parado, sem contar', () => {
    const e = iniciarBloco(novoRelogio(config), config, 'lanche', T0)
    expect(e).toMatchObject({
      fase: 'bloco',
      bloco: 'lanche',
      correndo: false,
      fimEm: null,
      pausadoPor: null,
      restanteMs: 15 * MIN
    })
    expect(blocoNaoIniciado(e)).toBe(true)
    expect(avancar(e, config, T0 + 60 * MIN).evento).toBeNull()
    const contando = alternar(e, config, T0 + MIN)
    expect(contando).toMatchObject({ correndo: true, fimEm: T0 + 16 * MIN })
    expect(blocoNaoIniciado(contando)).toBe(false)
  })

  it('lanche: conta 15 min, não é pomodoro e ao acabar o relógio fica parado em 25:00', () => {
    const e = alternar(iniciarBloco(novoRelogio(config), config, 'lanche', T0), config, T0)
    expect(e).toMatchObject({ fase: 'bloco', bloco: 'lanche', correndo: true, minutosDaFase: 15 })
    expect(avancar(e, config, T0 + 14 * MIN).evento).toBeNull()
    const fim = avancar(e, config, T0 + 15 * MIN)
    expect(fim.evento).toEqual({ tipo: 'fim-do-bloco', bloco: 'lanche' })
    expect(fim.estado.fase).toBe('parado')
    expect(fim.estado.restanteMs).toBe(25 * MIN)
    expect(fim.estado.bloco).toBeNull()
  })

  it('almoço usa 1 h e a rotina 15 min (da configuração)', () => {
    expect(iniciarBloco(novoRelogio(config), config, 'almoco', T0).duracaoMs).toBe(60 * MIN)
    expect(iniciarBloco(novoRelogio(config), config, 'rotina', T0).duracaoMs).toBe(15 * MIN)
  })

  it('"voltar ao foco agora" encerra o bloco antes do tempo, sem iniciar o foco', () => {
    const e = iniciarBloco(novoRelogio(config), config, 'almoco', T0)
    const v = voltarAoFoco(e, config, T0 + 10 * MIN)
    expect(v.fase).toBe('parado')
    expect(v.correndo).toBe(false)
  })

  it('só a rotina pode ser pausada; lanche e almoço, depois de iniciados, não', () => {
    const rotina = alternar(
      alternar(iniciarBloco(novoRelogio(config), config, 'rotina', T0), config, T0),
      config,
      T0 + 5 * MIN
    )
    expect(rotina.correndo).toBe(false)
    expect(rotina.restanteMs).toBe(10 * MIN)
    const retomada = alternar(rotina, config, T0 + 20 * MIN)
    expect(retomada.correndo).toBe(true)
    expect(retomada.fimEm).toBe(T0 + 30 * MIN)
    const lanche = alternar(iniciarBloco(novoRelogio(config), config, 'lanche', T0), config, T0)
    expect(alternar(lanche, config, T0 + MIN)).toBe(lanche)
  })

  it('escolher um bloco durante o foco guarda o pomodoro; "voltar" o devolve pausado, de onde parou', () => {
    let e = alternar(novoRelogio(config), config, T0)
    e = { ...e, ciclo: 3 }
    const b = iniciarBloco(e, config, 'lanche', T0 + 10 * MIN)
    expect(b.ciclo).toBe(3)
    expect(b.interrompido).toEqual({
      ciclo: 3,
      restanteMs: 15 * MIN,
      duracaoMs: 25 * MIN,
      minutosDaFase: 25
    })
    const volta = voltarAoFoco(b, config, T0 + 12 * MIN)
    expect(volta).toMatchObject({
      fase: 'foco',
      ciclo: 3,
      correndo: false,
      fimEm: null,
      restanteMs: 15 * MIN,
      duracaoMs: 25 * MIN,
      pausadoPor: 'voce',
      bloco: null,
      interrompido: null
    })
    // Retomar continua dos 15 minutos que faltavam.
    expect(alternar(volta, config, T0 + 13 * MIN).fimEm).toBe(T0 + 28 * MIN)
  })

  it('foco pausado por você também volta pausado, com o tempo que faltava', () => {
    const pausado = alternar(alternar(novoRelogio(config), config, T0), config, T0 + 5 * MIN)
    const b = iniciarBloco(pausado, config, 'almoco', T0 + 30 * MIN)
    expect(voltarAoFoco(b, config, T0 + 31 * MIN)).toMatchObject({
      fase: 'foco',
      correndo: false,
      restanteMs: 20 * MIN
    })
  })

  it('ao fim do bloco, o pomodoro interrompido volta pausado', () => {
    const foco = alternar(novoRelogio(config), config, T0)
    const b = alternar(iniciarBloco(foco, config, 'lanche', T0 + 10 * MIN), config, T0 + 10 * MIN)
    const fim = avancar(b, config, T0 + 25 * MIN)
    expect(fim.evento).toEqual({ tipo: 'fim-do-bloco', bloco: 'lanche' })
    expect(fim.estado).toMatchObject({ fase: 'foco', correndo: false, restanteMs: 15 * MIN })
  })

  it('o bloco escolhido com o relógio parado ou em pausa não guarda foco algum', () => {
    expect(iniciarBloco(novoRelogio(config), config, 'rotina', T0).interrompido).toBeNull()
    const { estado: pausa } = avancar(
      alternar(novoRelogio(config), config, T0),
      config,
      T0 + 25 * MIN
    )
    expect(iniciarBloco(pausa, config, 'lanche', T0 + 26 * MIN).interrompido).toBeNull()
  })

  it('vindo de uma pausa, o próximo foco é o ciclo seguinte', () => {
    const { estado: pausa } = avancar(
      alternar(novoRelogio(config), config, T0),
      config,
      T0 + 25 * MIN
    )
    const b = iniciarBloco(pausa, config, 'lanche', T0 + 26 * MIN)
    expect(b.ciclo).toBe(2)
  })

  it('o relógio parado mantém o ciclo ao reler a configuração', () => {
    const parado = { ...novoRelogio(config), ciclo: 3 }
    expect(atualizarConfiguracao(parado, config).ciclo).toBe(3)
  })
})

describe('motor: pausa longa desligada', () => {
  it('com a pausa longa desligada, o último ciclo também tem pausa curta', () => {
    const sem = { ...config, pausaLongaLigada: false }
    let e = alternar(novoRelogio(sem), sem, T0)
    e = { ...e, ciclo: 4 }
    const { estado, evento } = avancar(e, sem, T0 + 25 * MIN)
    expect(estado.fase).toBe('pausa')
    expect(evento).toMatchObject({ tipo: 'fim-do-ciclo', pausaLonga: false })
  })

  it('o padrão tem pausa longa desligada e lê pausa_longa_ligada do arquivo', () => {
    expect(CONFIGURACAO_PADRAO.pausaLongaLigada).toBe(false)
    expect(
      lerConfiguracaoDoTexto('---\npausa_longa_ligada: true\nlanche_minutos: 20\n---\n')
    ).toMatchObject({ pausaLongaLigada: true, lancheMin: 20, almocoMin: 60 })
  })
})

describe('rotina da manhã: o sino toca só ao concluí-la', () => {
  function relogioDeTeste(
    estadoInicial: EstadoDoRelogio,
    sinos: string[]
  ): { r: Relogio; agora: { v: number } } {
    const agora = { v: T0 }
    const r = new Relogio({
      estadoInicial,
      lerConfiguracao: () => config,
      aoMudar: () => {},
      aoAcontecer: () => {},
      aoConcluirARotina: () => sinos.push('sino'),
      agora: () => agora.v
    })
    return { r, agora }
  }

  it('"concluir-rotina" volta ao pomodoro interrompido e toca o sino uma vez', () => {
    const sinos: string[] = []
    const foco = alternar(novoRelogio(config), config, T0)
    const rotina = alternar(
      iniciarBloco(foco, config, 'rotina', T0 + 5 * MIN),
      config,
      T0 + 5 * MIN
    )
    const { r } = relogioDeTeste(rotina, sinos)
    r.agir('concluir-rotina')
    expect(r.estadoAtual()).toMatchObject({ fase: 'foco', correndo: false, restanteMs: 20 * MIN })
    expect(sinos).toEqual(['sino'])
    // Um segundo pedido (já fora do bloco) não toca de novo.
    r.agir('concluir-rotina')
    expect(sinos).toEqual(['sino'])
  })

  it('fora da rotina o pedido não faz nada e não toca', () => {
    const sinos: string[] = []
    const lanche = alternar(iniciarBloco(novoRelogio(config), config, 'lanche', T0), config, T0)
    const { r } = relogioDeTeste(lanche, sinos)
    r.agir('concluir-rotina')
    expect(r.estadoAtual().bloco).toBe('lanche')
    const { r: parado } = relogioDeTeste(novoRelogio(config), sinos)
    parado.agir('concluir-rotina')
    expect(sinos).toEqual([])
  })

  it('"voltar" (menu ou "Voltar ao pomodoro") não toca o sino', () => {
    const sinos: string[] = []
    const rotina = alternar(iniciarBloco(novoRelogio(config), config, 'rotina', T0), config, T0)
    const { r } = relogioDeTeste(rotina, sinos)
    r.agir('voltar')
    expect(r.estadoAtual().fase).toBe('parado')
    expect(sinos).toEqual([])
  })
})
