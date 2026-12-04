// Conferir os campos de um chamado AMS que vêm da tela ("de fora") antes de gravar na nota.

import type { DadosDoChamado } from '../../shared/tipos'
import { dataEHora } from './datas'
import { lerDataEHora } from '../../shared/sla'

export const TAMANHO_MAXIMO_DO_ID = 60
export const TAMANHO_MAXIMO_DO_CLIENTE = 100
export const LIMITE_DO_SLA_EM_HORAS = 999

/** Texto de uma linha só (sem quebra de linha nem caracteres de controle); vazio vira null. */
function textoSimples(valor: unknown, maximo: number): string | null | undefined {
  if (valor === null || valor === undefined) return null
  if (typeof valor !== 'string') return undefined
  const t = valor.trim()
  if (t === '') return null
  // eslint-disable-next-line no-control-regex
  if (t.length > maximo || /[\u0000-\u001f\u007f]/.test(t)) return undefined
  return t
}

export type ResultadoDoChamado = { ok: true; chamado: DadosDoChamado } | { ok: false; erro: string }

/**
 * Confere o pedido e devolve o chamado limpo. `slaObrigatorio`: na captura, um chamado sem SLA não
 * faria sentido (sem `sla_horas` ele é só uma tarefa comum).
 */
export function conferirChamado(valor: unknown, slaObrigatorio = false): ResultadoDoChamado {
  if (!valor || typeof valor !== 'object') return { ok: false, erro: 'Dados do chamado inválidos.' }
  const c = valor as Record<string, unknown>

  const id = textoSimples(c['id'], TAMANHO_MAXIMO_DO_ID)
  if (id === undefined) return { ok: false, erro: 'O ID do chamado é inválido ou muito longo.' }
  const cliente = textoSimples(c['cliente'], TAMANHO_MAXIMO_DO_CLIENTE)
  if (cliente === undefined) return { ok: false, erro: 'O cliente é inválido ou muito longo.' }

  let abertoEm: string | null = null
  if (c['abertoEm'] !== null && c['abertoEm'] !== undefined) {
    const data = typeof c['abertoEm'] === 'string' ? lerDataEHora(c['abertoEm']) : null
    if (data === null) return { ok: false, erro: 'A data de abertura precisa ser data e hora.' }
    abertoEm = dataEHora(data)
  }

  let slaHoras: number | null = null
  if (c['slaHoras'] !== null && c['slaHoras'] !== undefined) {
    const h = c['slaHoras']
    if (typeof h !== 'number' || !Number.isFinite(h) || h <= 0 || h > LIMITE_DO_SLA_EM_HORAS) {
      return {
        ok: false,
        erro: `O SLA precisa ser de mais de 0 a ${LIMITE_DO_SLA_EM_HORAS} horas.`
      }
    }
    slaHoras = h
  }
  if (slaObrigatorio && slaHoras === null) return { ok: false, erro: 'Informe o SLA em horas.' }

  return { ok: true, chamado: { id, cliente, abertoEm, slaHoras } }
}

/** As linhas do frontmatter de um chamado (só as que têm valor). Texto em JSON: uma linha entre aspas. */
export function linhasDoChamado(c: DadosDoChamado): string[] {
  const linhas: string[] = []
  if (c.id) linhas.push(`chamado: ${JSON.stringify(c.id)}`)
  if (c.cliente) linhas.push(`cliente: ${JSON.stringify(c.cliente)}`)
  if (c.abertoEm) linhas.push(`aberto_em: ${c.abertoEm}`)
  if (c.slaHoras !== null) linhas.push(`sla_horas: ${c.slaHoras}`)
  return linhas
}
