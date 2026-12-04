// Ler e gravar Orbi/Configuracoes.md.
//
// Regra de ouro de sempre: ao gravar, mexe só nas linhas dos campos que mudaram (ver campos.ts). O
// resto do arquivo (comentários, anotações suas) fica como está. Valor ausente ou inválido, ao ler,
// vira o padrão.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import {
  CONFIGURACOES_PADRAO,
  conferirPedido,
  ehFamiliaDeSom,
  ehModoDoTema,
  ehPaleta,
  minutosDaHora,
  horaDosMinutos,
  type Configuracoes,
  type ResultadoDaConfiguracao
} from '../../shared/configuracoes'
import { normalizarAtalho } from '../../shared/atalho'
import { lerConfiguracaoDoTexto } from '../pomodoro/configuracao'
import { definirCamposNoTexto, type CampoNovo } from './campos'
import { NOME_DA_PASTA } from './estrutura'
import { separarFrontmatter } from './tarefas'

function caminhoDasConfiguracoes(pastaDoCofre: string): string {
  return join(pastaDoCofre, NOME_DA_PASTA, 'Configuracoes.md')
}

/** Transforma o texto de Configuracoes.md nas configurações. Não mexe em disco. */
export function lerConfiguracoesDoTexto(texto: string): Configuracoes {
  const pomodoro = lerConfiguracaoDoTexto(texto)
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
  const p = CONFIGURACOES_PADRAO
  const volume = campos['volume']
  const hora = minutosDaHora(campos['hora_fim_do_dia'])
  const familia = campos['familia_de_som']
  const somConcluir = campos['som_concluir_tarefa']
  const somEncerrar = campos['som_encerrar_o_dia']
  const paleta = campos['paleta']
  const modo = campos['modo_do_tema']
  const atalho = campos['atalho_de_captura']
  const iniciar = campos['iniciar_com_o_windows']
  const recolher = campos['recolher_ao_perder_o_foco']
  const sempre = campos['sempre_por_cima']
  const direcao = campos['expandir_para']
  const inicioDoAtendimento = minutosDaHora(campos['atendimento_inicio'])
  const fimDoAtendimento = minutosDaHora(campos['atendimento_fim'])
  const fimDeSemana = campos['atendimento_fim_de_semana']
  // Horário que não faz sentido (fim antes do início) volta ao padrão, nos dois.
  const atendimentoValido =
    inicioDoAtendimento !== null &&
    fimDoAtendimento !== null &&
    fimDoAtendimento > inicioDoAtendimento
  return {
    ...pomodoro,
    fimDoDia: hora === null ? p.fimDoDia : horaDosMinutos(hora),
    volume:
      typeof volume === 'number' && Number.isInteger(volume) && volume >= 0 && volume <= 100
        ? volume
        : p.volume,
    familiaDeSom: ehFamiliaDeSom(familia) ? familia : p.familiaDeSom,
    somConcluir: typeof somConcluir === 'boolean' ? somConcluir : p.somConcluir,
    somEncerrar: typeof somEncerrar === 'boolean' ? somEncerrar : p.somEncerrar,
    paleta: ehPaleta(paleta) ? paleta : p.paleta,
    modoDoTema: ehModoDoTema(modo) ? modo : p.modoDoTema,
    atalhoDeCaptura: atalho === '' ? '' : (normalizarAtalho(atalho) ?? p.atalhoDeCaptura),
    iniciarComWindows: typeof iniciar === 'boolean' ? iniciar : p.iniciarComWindows,
    recolherAoPerderOFoco: typeof recolher === 'boolean' ? recolher : p.recolherAoPerderOFoco,
    semprePorCima: typeof sempre === 'boolean' ? sempre : p.semprePorCima,
    expandirPara: direcao === 'cima' || direcao === 'baixo' ? direcao : p.expandirPara,
    atendimentoInicio: atendimentoValido
      ? horaDosMinutos(inicioDoAtendimento)
      : p.atendimentoInicio,
    atendimentoFim: atendimentoValido ? horaDosMinutos(fimDoAtendimento) : p.atendimentoFim,
    atendimentoFimDeSemana:
      typeof fimDeSemana === 'boolean' ? fimDeSemana : p.atendimentoFimDeSemana
  }
}

/** As configurações do cofre (ou as padrão, se não há cofre ou arquivo). */
export function lerConfiguracoes(pastaDoCofre: string | null): Configuracoes {
  if (!pastaDoCofre) return CONFIGURACOES_PADRAO
  try {
    const arquivo = caminhoDasConfiguracoes(pastaDoCofre)
    return existsSync(arquivo)
      ? lerConfiguracoesDoTexto(readFileSync(arquivo, 'utf8'))
      : CONFIGURACOES_PADRAO
  } catch {
    return CONFIGURACOES_PADRAO
  }
}

const CHAVES: Record<keyof Configuracoes, string> = {
  focoMin: 'foco_minutos',
  pausaMin: 'pausa_minutos',
  pausaLongaMin: 'pausa_longa_minutos',
  voltasAtePausaLonga: 'voltas_ate_pausa_longa',
  pausaLongaLigada: 'pausa_longa_ligada',
  rotinaMin: 'rotina_minutos',
  lancheMin: 'lanche_minutos',
  almocoMin: 'almoco_minutos',
  fimDoDia: 'hora_fim_do_dia',
  volume: 'volume',
  familiaDeSom: 'familia_de_som',
  somConcluir: 'som_concluir_tarefa',
  somEncerrar: 'som_encerrar_o_dia',
  paleta: 'paleta',
  modoDoTema: 'modo_do_tema',
  atalhoDeCaptura: 'atalho_de_captura',
  iniciarComWindows: 'iniciar_com_o_windows',
  recolherAoPerderOFoco: 'recolher_ao_perder_o_foco',
  semprePorCima: 'sempre_por_cima',
  expandirPara: 'expandir_para',
  atendimentoInicio: 'atendimento_inicio',
  atendimentoFim: 'atendimento_fim',
  atendimentoFimDeSemana: 'atendimento_fim_de_semana'
}

/** O texto de Configuracoes.md com os campos do pedido trocados. Não mexe em disco. */
export function comConfiguracoes(texto: string, pedido: Partial<Configuracoes>): string {
  const campos: CampoNovo[] = []
  for (const [campo, valor] of Object.entries(pedido) as Array<[keyof Configuracoes, unknown]>) {
    campos.push([
      CHAVES[campo],
      campo === 'fimDoDia' ||
      campo === 'atalhoDeCaptura' ||
      campo === 'atendimentoInicio' ||
      campo === 'atendimentoFim'
        ? `"${String(valor)}"`
        : String(valor)
    ])
  }
  return definirCamposNoTexto(texto, campos).texto
}

/** Confere o pedido, grava só o que mudou e devolve as configurações como ficaram. */
export function salvarConfiguracoes(
  pastaDoCofre: string,
  pedido: unknown
): ResultadoDaConfiguracao {
  const conferido = conferirPedido(pedido)
  if (!conferido.ok) return conferido
  const arquivo = caminhoDasConfiguracoes(pastaDoCofre)
  try {
    if (!existsSync(arquivo)) return { ok: false, erro: 'Não encontrei Configuracoes.md.' }
    const original = readFileSync(arquivo, 'utf8')
    const novo = comConfiguracoes(original, conferido.valor)
    if (novo !== original) writeFileSync(arquivo, novo, 'utf8')
    return { ok: true, configuracoes: lerConfiguracoesDoTexto(novo) }
  } catch {
    return { ok: false, erro: 'Não consegui gravar as configurações.' }
  }
}

/**
 * Os campos de Configuracoes.md com valor inválido (o Orbi usa o padrão no lugar). Se o cabeçalho
 * inteiro está quebrado, devolve ["cabeçalho"]. Campo ausente não é problema: vale o padrão.
 */
export function camposInvalidosDoTexto(texto: string): string[] {
  const bloco = separarFrontmatter(texto)
  if (bloco === null) return []
  let campos: Record<string, unknown>
  try {
    const lido: unknown = parse(bloco)
    if (lido === null || lido === undefined) return []
    if (typeof lido !== 'object' || Array.isArray(lido)) return ['cabeçalho']
    campos = lido as Record<string, unknown>
  } catch {
    return ['cabeçalho']
  }
  const invalidos: string[] = []
  for (const [campo, chave] of Object.entries(CHAVES) as Array<[keyof Configuracoes, string]>) {
    if (!(chave in campos)) continue
    if (!conferirPedido({ [campo]: campos[chave] }).ok) invalidos.push(chave)
  }
  return invalidos
}

/** Os campos inválidos do Configuracoes.md do cofre (vazio se está tudo certo ou não há arquivo). */
export function camposInvalidos(pastaDoCofre: string | null): string[] {
  if (!pastaDoCofre) return []
  try {
    const arquivo = caminhoDasConfiguracoes(pastaDoCofre)
    return existsSync(arquivo) ? camposInvalidosDoTexto(readFileSync(arquivo, 'utf8')) : []
  } catch {
    return []
  }
}
