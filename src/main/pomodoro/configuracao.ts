// Lê as durações do Pomodoro de Orbi/Configuracoes.md (campos foco_minutos, pausa_minutos,
// pausa_longa_minutos e voltas_ate_pausa_longa). Valor ausente ou inválido vira o padrão.
// Só LEMOS aqui; a tela de Configurações (fatia 7) é quem vai gravar.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import { NOME_DA_PASTA } from '../cofre/estrutura'
import { separarFrontmatter } from '../cofre/tarefas'
import { CONFIGURACAO_PADRAO, type ConfiguracaoDoPomodoro } from './motor'

const LIMITE_DE_MINUTOS = 240
const LIMITE_DE_VOLTAS = 12

function inteiroEntre(valor: unknown, minimo: number, maximo: number, padrao: number): number {
  const n = typeof valor === 'number' ? valor : Number.NaN
  return Number.isInteger(n) && n >= minimo && n <= maximo ? n : padrao
}

/** Transforma o texto de Configuracoes.md na configuração do Pomodoro. Não mexe em disco. */
export function lerConfiguracaoDoTexto(texto: string): ConfiguracaoDoPomodoro {
  let campos: Record<string, unknown> = {}
  const bloco = separarFrontmatter(texto)
  if (bloco !== null) {
    try {
      const lido: unknown = parse(bloco)
      if (lido && typeof lido === 'object' && !Array.isArray(lido)) {
        campos = lido as Record<string, unknown>
      }
    } catch {
      // frontmatter quebrado: ficam os padrões
    }
  }
  const p = CONFIGURACAO_PADRAO
  return {
    focoMin: inteiroEntre(campos['foco_minutos'], 1, LIMITE_DE_MINUTOS, p.focoMin),
    pausaMin: inteiroEntre(campos['pausa_minutos'], 1, LIMITE_DE_MINUTOS, p.pausaMin),
    pausaLongaMin: inteiroEntre(
      campos['pausa_longa_minutos'],
      1,
      LIMITE_DE_MINUTOS,
      p.pausaLongaMin
    ),
    voltasAtePausaLonga: inteiroEntre(
      campos['voltas_ate_pausa_longa'],
      1,
      LIMITE_DE_VOLTAS,
      p.voltasAtePausaLonga
    ),
    pausaLongaLigada:
      typeof campos['pausa_longa_ligada'] === 'boolean'
        ? campos['pausa_longa_ligada']
        : p.pausaLongaLigada,
    rotinaMin: inteiroEntre(campos['rotina_minutos'], 1, LIMITE_DE_MINUTOS, p.rotinaMin),
    lancheMin: inteiroEntre(campos['lanche_minutos'], 1, LIMITE_DE_MINUTOS, p.lancheMin),
    almocoMin: inteiroEntre(campos['almoco_minutos'], 1, LIMITE_DE_MINUTOS, p.almocoMin)
  }
}

/** A configuração do cofre (ou o padrão, se não houver cofre ou arquivo). */
export function lerConfiguracaoDoCofre(pastaDoCofre: string | null): ConfiguracaoDoPomodoro {
  if (!pastaDoCofre) return CONFIGURACAO_PADRAO
  const arquivo = join(pastaDoCofre, NOME_DA_PASTA, 'Configuracoes.md')
  if (!existsSync(arquivo)) return CONFIGURACAO_PADRAO
  try {
    return lerConfiguracaoDoTexto(readFileSync(arquivo, 'utf8'))
  } catch {
    return CONFIGURACAO_PADRAO
  }
}
