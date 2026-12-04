// As configurações do Orbi, guardadas em Orbi/Configuracoes.md. Iguais nos dois lados.

import { ATALHO_PADRAO, normalizarAtalho } from './atalho'

export interface Configuracoes {
  focoMin: number
  pausaMin: number
  pausaLongaMin: number
  voltasAtePausaLonga: number
  /** A pausa longa depois do último ciclo está ligada? */
  pausaLongaLigada: boolean
  /** Duração dos blocos do dia, em minutos. */
  rotinaMin: number
  lancheMin: number
  almocoMin: number
  /** Hora do lembrete "Quer encerrar o dia?", "HH:MM". */
  fimDoDia: string
  /** 0 a 100. */
  volume: number
  /** O timbre dos sons (uma pasta de sons por família). */
  familiaDeSom: FamiliaDeSom
  /** Som opcional ao concluir uma tarefa (desligado de fábrica). */
  somConcluir: boolean
  /** Som opcional ao encerrar o dia (desligado de fábrica). */
  somEncerrar: boolean
  /** A paleta de cores: 'a' Papel e âmbar, 'd' Marinho e âmbar, 'e' Violeta e menta. */
  paleta: Paleta
  /** Claro, escuro, ou o mesmo modo do Windows (automático). */
  modoDoTema: ModoDoTema
  /** Atalho global de captura rápida, como "Ctrl+Alt+O". Vazio: desligado. */
  atalhoDeCaptura: string
  /** O Windows abre o Orbi ao ligar o computador, já recolhido (só no app instalado). */
  iniciarComWindows: boolean
  /** A janela encolhe para a barra compacta 1 s depois de perder o foco. */
  recolherAoPerderOFoco: boolean
  /** A janela fica por cima das outras. */
  semprePorCima: boolean
  /** Para onde a janela cresce ao expandir: a borda do outro lado fica parada. */
  expandirPara: DirecaoDaExpansao
  /** O horário de atendimento da empresa, "HH:MM": o SLA dos chamados só corre dentro dele. */
  atendimentoInicio: string
  atendimentoFim: string
  /** Sábado e domingo também contam para o SLA. */
  atendimentoFimDeSemana: boolean
}

export const PALETAS = [
  { id: 'a', nome: 'Papel e âmbar' },
  { id: 'd', nome: 'Marinho e âmbar' },
  { id: 'e', nome: 'Violeta e menta' }
] as const
export type Paleta = (typeof PALETAS)[number]['id']

export const MODOS_DO_TEMA = [
  { id: 'automatico', nome: 'Automático' },
  { id: 'claro', nome: 'Claro' },
  { id: 'escuro', nome: 'Escuro' }
] as const
export type ModoDoTema = (typeof MODOS_DO_TEMA)[number]['id']

export function ehPaleta(valor: unknown): valor is Paleta {
  return PALETAS.some((x) => x.id === valor)
}
export function ehModoDoTema(valor: unknown): valor is ModoDoTema {
  return MODOS_DO_TEMA.some((x) => x.id === valor)
}

export type DirecaoDaExpansao = 'cima' | 'baixo'

/** As famílias de som: cada uma tem os mesmos 5 sons, em timbres diferentes. */
export const FAMILIAS_DE_SOM = [
  { id: 'feltro', nome: 'Feltro' },
  { id: 'madeira', nome: 'Madeira' },
  { id: 'vidro', nome: 'Vidro' },
  { id: 'respiro', nome: 'Respiro' }
] as const

export type FamiliaDeSom = (typeof FAMILIAS_DE_SOM)[number]['id']

/** O valor é o nome de uma família conhecida? */
export function ehFamiliaDeSom(valor: unknown): valor is FamiliaDeSom {
  return FAMILIAS_DE_SOM.some((f) => f.id === valor)
}

export const CONFIGURACOES_PADRAO: Configuracoes = {
  focoMin: 25,
  pausaMin: 5,
  pausaLongaMin: 15,
  voltasAtePausaLonga: 4,
  pausaLongaLigada: false,
  rotinaMin: 15,
  lancheMin: 15,
  almocoMin: 60,
  fimDoDia: '18:00',
  volume: 60,
  familiaDeSom: 'feltro',
  somConcluir: false,
  somEncerrar: false,
  paleta: 'a',
  modoDoTema: 'automatico',
  atalhoDeCaptura: ATALHO_PADRAO,
  iniciarComWindows: false,
  recolherAoPerderOFoco: true,
  semprePorCima: true,
  expandirPara: 'cima',
  atendimentoInicio: '08:00',
  atendimentoFim: '18:00',
  atendimentoFimDeSemana: false
}

export const LIMITE_DE_MINUTOS = 240
export const LIMITE_DE_VOLTAS = 12

/** "18:30" -> 1110. Devolve null se não for uma hora válida (00:00 a 23:59). */
export function minutosDaHora(texto: unknown): number | null {
  const m = typeof texto === 'string' ? /^(\d{1,2}):(\d{2})$/.exec(texto.trim()) : null
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  return h <= 23 && min <= 59 ? h * 60 + min : null
}

/** 1110 -> "18:30". */
export function horaDosMinutos(minutos: number): string {
  const dois = (n: number): string => String(n).padStart(2, '0')
  return `${dois(Math.floor(minutos / 60))}:${dois(minutos % 60)}`
}

function inteiroEntre(valor: unknown, minimo: number, maximo: number): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= minimo && valor <= maximo
}

/**
 * Confere um pedido de mudança vindo da tela. Aceita só campos conhecidos com valores válidos:
 * devolve o pedido limpo, ou a mensagem do primeiro problema.
 */
export function conferirPedido(
  pedido: unknown
): { ok: true; valor: Partial<Configuracoes> } | { ok: false; erro: string } {
  if (!pedido || typeof pedido !== 'object') return { ok: false, erro: 'Pedido inválido.' }
  const p = pedido as Record<string, unknown>
  const valor: Partial<Configuracoes> = {}

  const minutos: Array<
    ['focoMin' | 'pausaMin' | 'pausaLongaMin' | 'rotinaMin' | 'lancheMin' | 'almocoMin', string]
  > = [
    ['focoMin', 'O foco'],
    ['pausaMin', 'A pausa'],
    ['pausaLongaMin', 'A pausa longa'],
    ['rotinaMin', 'A rotina'],
    ['lancheMin', 'O lanche'],
    ['almocoMin', 'O almoço']
  ]
  for (const [campo, nome] of minutos) {
    if (!(campo in p)) continue
    const lido = p[campo]
    if (!inteiroEntre(lido, 1, LIMITE_DE_MINUTOS)) {
      return { ok: false, erro: `${nome} precisa ser de 1 a ${LIMITE_DE_MINUTOS} minutos.` }
    }
    valor[campo] = lido
  }
  if ('voltasAtePausaLonga' in p) {
    const lido = p['voltasAtePausaLonga']
    if (!inteiroEntre(lido, 1, LIMITE_DE_VOLTAS)) {
      return { ok: false, erro: `As voltas precisam ser de 1 a ${LIMITE_DE_VOLTAS}.` }
    }
    valor.voltasAtePausaLonga = lido
  }
  if ('fimDoDia' in p) {
    const min = minutosDaHora(p['fimDoDia'])
    if (min === null) return { ok: false, erro: 'A hora precisa ser como 18:00.' }
    valor.fimDoDia = horaDosMinutos(min)
  }
  if ('volume' in p) {
    const lido = p['volume']
    if (!inteiroEntre(lido, 0, 100)) {
      return { ok: false, erro: 'O volume precisa ser de 0 a 100.' }
    }
    valor.volume = lido
  }
  if ('atalhoDeCaptura' in p) {
    const lido = p['atalhoDeCaptura']
    if (lido === '') {
      valor.atalhoDeCaptura = ''
    } else {
      const atalho = normalizarAtalho(lido)
      if (atalho === null) {
        return { ok: false, erro: 'O atalho precisa de Ctrl ou Alt e uma tecla (como Ctrl+Alt+O).' }
      }
      valor.atalhoDeCaptura = atalho
    }
  }
  if ('paleta' in p) {
    const lido = p['paleta']
    if (!ehPaleta(lido)) return { ok: false, erro: 'Escolha uma das paletas.' }
    valor.paleta = lido
  }
  if ('modoDoTema' in p) {
    const lido = p['modoDoTema']
    if (!ehModoDoTema(lido)) return { ok: false, erro: 'Escolha automático, claro ou escuro.' }
    valor.modoDoTema = lido
  }
  if ('familiaDeSom' in p) {
    const lido = p['familiaDeSom']
    if (!ehFamiliaDeSom(lido)) return { ok: false, erro: 'Escolha uma das famílias de som.' }
    valor.familiaDeSom = lido
  }
  for (const campo of ['atendimentoInicio', 'atendimentoFim'] as const) {
    if (!(campo in p)) continue
    const min = minutosDaHora(p[campo])
    if (min === null) return { ok: false, erro: 'A hora precisa ser como 08:00.' }
    valor[campo] = horaDosMinutos(min)
  }
  {
    // Se o pedido traz os dois, o fim tem de ser depois do início.
    const ini = minutosDaHora(valor.atendimentoInicio)
    const fim = minutosDaHora(valor.atendimentoFim)
    if (ini !== null && fim !== null && fim <= ini) {
      return { ok: false, erro: 'O fim do atendimento precisa ser depois do início.' }
    }
  }
  for (const campo of [
    'somConcluir',
    'somEncerrar',
    'iniciarComWindows',
    'recolherAoPerderOFoco',
    'semprePorCima',
    'pausaLongaLigada',
    'atendimentoFimDeSemana'
  ] as const) {
    if (!(campo in p)) continue
    const lido = p[campo]
    if (typeof lido !== 'boolean') return { ok: false, erro: 'Pedido inválido.' }
    valor[campo] = lido
  }
  if ('expandirPara' in p) {
    const lido = p['expandirPara']
    if (lido !== 'cima' && lido !== 'baixo') return { ok: false, erro: 'Pedido inválido.' }
    valor.expandirPara = lido
  }
  return { ok: true, valor }
}

export type ResultadoDaConfiguracao =
  { ok: true; configuracoes: Configuracoes } | { ok: false; erro: string }
