// O SLA dos chamados: o tempo para resolver, contado só dentro do horário de atendimento da empresa
// (por padrão, 08:00 às 18:00, de segunda a sexta). Fora desse horário o relógio do SLA não anda.
// Tudo na hora local do computador. Feriados não são tratados.

import { minutosDaHora, type Configuracoes } from './configuracoes'

export interface Atendimento {
  /** Minutos desde 00:00 em que o atendimento começa (480 = 08:00). */
  inicioMin: number
  /** Minutos desde 00:00 em que o atendimento acaba (1080 = 18:00). */
  fimMin: number
  /** Sábado e domingo também contam. */
  fimDeSemana: boolean
}

export const ATENDIMENTO_PADRAO: Atendimento = { inicioMin: 480, fimMin: 1080, fimDeSemana: false }

/** Para não girar sem fim se o horário for estranho: o SLA é de horas, não de anos. */
const MAXIMO_DE_DIAS = 400

function comecoDoDia(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function diaSeguinte(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
}

function diaConta(d: Date, a: Atendimento): boolean {
  const dia = d.getDay()
  return a.fimDeSemana || (dia >= 1 && dia <= 5)
}

/** O horário de atendimento de um dia (`dia` à meia-noite): de quando até quando. */
function janelaDoDia(dia: Date, a: Atendimento): [Date, Date] {
  return [
    new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), 0, a.inicioMin),
    new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), 0, a.fimMin)
  ]
}

/** "2026-12-03T16:30" (ou com espaço no lugar do T) vira uma data local; null se não for válida. */
export function lerDataEHora(texto: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(texto.trim())
  if (!m) return null
  const [ano, mes, dia, hora, min] = m.slice(1).map(Number)
  const data = new Date(ano, mes - 1, dia, hora, min)
  const confere =
    data.getFullYear() === ano &&
    data.getMonth() === mes - 1 &&
    data.getDate() === dia &&
    data.getHours() === hora &&
    data.getMinutes() === min
  return confere ? data : null
}

/**
 * Quando o SLA vence: `horas` de atendimento depois de `abertoEm`. Aberto fora do horário, a contagem
 * começa na próxima abertura. Exemplo: quinta 16:30 com 4 h vence sexta 10:30.
 */
export function vencimentoDoSla(abertoEm: Date, horas: number, a: Atendimento): Date {
  let restante = Math.round(horas * 60)
  let dia = comecoDoDia(abertoEm)
  for (let i = 0; i <= MAXIMO_DE_DIAS; i++) {
    if (diaConta(dia, a)) {
      const [inicio, fim] = janelaDoDia(dia, a)
      const de = abertoEm.getTime() > inicio.getTime() ? abertoEm : inicio
      if (de.getTime() < fim.getTime()) {
        const disponivel = (fim.getTime() - de.getTime()) / 60_000
        if (restante <= disponivel) return new Date(de.getTime() + restante * 60_000)
        restante -= disponivel
      }
    }
    dia = diaSeguinte(dia)
  }
  // Horário de atendimento impossível (não deveria acontecer): conta como horas corridas.
  return new Date(abertoEm.getTime() + horas * 3_600_000)
}

/** Minutos de atendimento entre dois instantes. Negativo se `b` vem antes de `a`. */
export function minutosDeAtendimentoEntre(a: Date, b: Date, atendimento: Atendimento): number {
  if (b.getTime() < a.getTime()) return -minutosDeAtendimentoEntre(b, a, atendimento)
  let total = 0
  let dia = comecoDoDia(a)
  const ultimo = comecoDoDia(b).getTime()
  for (let i = 0; i <= MAXIMO_DE_DIAS && dia.getTime() <= ultimo; i++) {
    if (diaConta(dia, atendimento)) {
      const [inicio, fim] = janelaDoDia(dia, atendimento)
      const de = Math.max(a.getTime(), inicio.getTime())
      const ate = Math.min(b.getTime(), fim.getTime())
      if (ate > de) total += (ate - de) / 60_000
    }
    dia = diaSeguinte(dia)
  }
  return Math.round(total)
}

/** O horário de atendimento das Configurações (horas inválidas viram o padrão). */
export function atendimentoDaConfiguracao(
  c: Pick<Configuracoes, 'atendimentoInicio' | 'atendimentoFim' | 'atendimentoFimDeSemana'>
): Atendimento {
  const inicio = minutosDaHora(c.atendimentoInicio)
  const fim = minutosDaHora(c.atendimentoFim)
  if (inicio === null || fim === null || fim <= inicio) {
    return { ...ATENDIMENTO_PADRAO, fimDeSemana: c.atendimentoFimDeSemana }
  }
  return { inicioMin: inicio, fimMin: fim, fimDeSemana: c.atendimentoFimDeSemana }
}

export interface SituacaoDoSla {
  texto: string
  /** normal: tem tempo; atencao: falta menos de 1 h; vencido: já passou. */
  nivel: 'normal' | 'atencao' | 'vencido'
}

export function descreverDuracao(minutos: number): string {
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/**
 * O que a etiqueta do foco diz. O que falta é medido em tempo de atendimento (fora do horário o
 * relógio não anda); o atraso também, para casar com o jeito de contar o SLA.
 */
export function situacaoDoSla(
  abertoEm: string | null,
  slaHoras: number | null,
  atendimento: Atendimento,
  agora: Date
): SituacaoDoSla | null {
  if (abertoEm === null || slaHoras === null) return null
  const aberto = lerDataEHora(abertoEm)
  if (aberto === null) return null
  const vence = vencimentoDoSla(aberto, slaHoras, atendimento)
  const resto = minutosDeAtendimentoEntre(agora, vence, atendimento)
  if (agora.getTime() >= vence.getTime()) {
    const atraso = Math.max(1, minutosDeAtendimentoEntre(vence, agora, atendimento))
    return { texto: `SLA vencido há ${descreverDuracao(atraso)}`, nivel: 'vencido' }
  }
  const minutos = Math.max(1, resto)
  return {
    texto: `SLA vence em ${descreverDuracao(minutos)}`,
    nivel: minutos < 60 ? 'atencao' : 'normal'
  }
}

const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0')
}

/** "sex 04/12, 10:30". */
export function descreverVencimento(d: Date): string {
  return `${DIAS_CURTOS[d.getDay()]} ${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}, ${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`
}

/** "conta só 08:00 às 18:00, seg a sex". */
export function descreverAtendimento(a: Atendimento): string {
  const hora = (min: number): string =>
    `${doisDigitos(Math.floor(min / 60))}:${doisDigitos(min % 60)}`
  return `conta só ${hora(a.inicioMin)} às ${hora(a.fimMin)}, ${a.fimDeSemana ? 'todos os dias' : 'seg a sex'}`
}
