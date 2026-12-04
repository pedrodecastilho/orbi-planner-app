import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { criarTarefa } from '../src/main/cofre/captura'
import { caminhoCompleto, pastaDosChamados } from '../src/main/cofre/caminhos'
import { editarTarefa } from '../src/main/cofre/edicao'
import { restaurarTarefa, montarNotaRestaurada, ehTarefa } from '../src/main/cofre/restauro'
import { mudarStatusDaTarefa } from '../src/main/cofre/status'
import { lerTarefaDoTexto, lerTarefas, montarFilaDeFoco } from '../src/main/cofre/tarefas'
import {
  CONFIGURACOES_PADRAO,
  conferirPedido,
  type Configuracoes
} from '../src/shared/configuracoes'
import { conferirChamado } from '../src/main/cofre/chamados'
import {
  ATENDIMENTO_PADRAO,
  descreverAtendimento,
  descreverVencimento,
  situacaoDoSla
} from '../src/shared/sla'
import { comConfiguracoes, lerConfiguracoesDoTexto } from '../src/main/cofre/configuracoes'

describe('chamados AMS', () => {
  let cofre: string
  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-chamados-'))
    prepararCofre(cofre)
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  const chamado = (nome: string, ...linhas: string[]): string => {
    mkdirSync(pastaDosChamados(cofre), { recursive: true })
    writeFileSync(
      join(pastaDosChamados(cofre), `${nome}.md`),
      ['---', ...linhas, '---', ''].join('\n')
    )
    return `Chamados/${nome}.md`
  }

  it('lê os campos do chamado e deixa a tarefa comum sem eles', () => {
    chamado(
      'INC-1 Erro',
      'status: pendente',
      'chamado: INC-1',
      'cliente: ACME',
      'aberto_em: 2026-12-03T16:30',
      'sla_horas: 4'
    )
    criarTarefa(cofre, { titulo: 'Comum' })
    const { tarefas } = lerTarefas(cofre)
    const c = tarefas.find((t) => t.arquivo === 'Chamados/INC-1 Erro.md')
    expect(c?.titulo).toBe('INC-1 Erro')
    expect(c?.chamado).toEqual({
      id: 'INC-1',
      cliente: 'ACME',
      abertoEm: '2026-12-03T16:30',
      slaHoras: 4
    })
    expect(tarefas.find((t) => t.titulo === 'Comum')?.chamado).toBeNull()
  })

  it('campo ausente ou estranho vira null, sem derrubar a leitura', () => {
    const r = lerTarefaDoTexto(
      'Chamados/X.md',
      '---\nchamado: 4821\naberto_em: ontem\nsla_horas: muito\n---\n'
    )
    expect('tarefa' in r && r.tarefa.chamado).toEqual({
      id: '4821',
      cliente: null,
      abertoEm: null,
      slaHoras: null
    })
  })

  it('chamados com SLA vão na frente das tarefas comuns, pelo vencimento (vencidos primeiro)', () => {
    criarTarefa(cofre, { titulo: 'Alta comum', prioridade: 'alta' })
    chamado(
      'B depois',
      'status: pendente',
      'aberto_em: 2026-12-03T10:00',
      'sla_horas: 8',
      'prioridade: baixa'
    )
    chamado(
      'A antes',
      'status: pendente',
      'aberto_em: 2026-12-03T09:00',
      'sla_horas: 2',
      'prioridade: baixa'
    )
    chamado('Sem SLA', 'status: pendente', 'chamado: INC-9', 'prioridade: baixa')
    const fila = montarFilaDeFoco(cofre, [], '2026-12-03')
    expect(fila.ordem.slice(0, 2)).toEqual(['Chamados/A antes.md', 'Chamados/B depois.md'])
    // sem sla_horas é tarefa comum: entra na ordem normal (prioridade alta antes da baixa)
    expect(fila.ordem.slice(2)).toEqual([
      expect.stringContaining('Alta comum'),
      'Chamados/Sem SLA.md'
    ])
  })

  it('a rotina do dia continua na frente dos chamados', () => {
    chamado('Urgente', 'status: pendente', 'aberto_em: 2026-12-03T09:00', 'sla_horas: 1')
    const r =
      '---\nstatus: pendente\nrotina: Ler e-mails\nrotina_data: 2026-12-03\nrotina_ordem: 0\n---\n'
    mkdirSync(join(cofre, 'Orbi', 'Rotinas'), { recursive: true })
    writeFileSync(join(cofre, 'Orbi', 'Rotinas', 'Ler e-mails.md'), r)
    const fila = montarFilaDeFoco(cofre, [], '2026-12-03')
    expect(fila.ordem).toEqual(['Rotinas/Ler e-mails.md', 'Chamados/Urgente.md'])
  })

  it('concluído ou aguardando sai da fila', () => {
    const a = chamado('A', 'status: pendente', 'aberto_em: 2026-12-03T09:00', 'sla_horas: 1')
    const b = chamado('B', 'status: pendente', 'aberto_em: 2026-12-03T09:00', 'sla_horas: 1')
    expect(mudarStatusDaTarefa(cofre, a, 'concluida').ok).toBe(true)
    expect(mudarStatusDaTarefa(cofre, b, 'aguardando').ok).toBe(true)
    expect(readFileSync(caminhoCompleto(cofre, a), 'utf8')).toContain('status: concluida')
    expect(montarFilaDeFoco(cofre, [], '2026-12-03').ordem).toEqual([])
  })

  it('editar o título renomeia o chamado dentro de Chamados, sem mover para Tarefas', () => {
    const a = chamado(
      'Velho',
      'status: pendente',
      'chamado: INC-1',
      'aberto_em: 2026-12-03T09:00',
      'sla_horas: 1'
    )
    const r = editarTarefa(cofre, a, { titulo: 'Novo', prioridade: null, prazo: null })
    expect(r.ok).toBe(true)
    expect(existsSync(join(pastaDosChamados(cofre), 'Novo.md'))).toBe(true)
    expect(existsSync(join(cofre, 'Orbi', 'Tarefas', 'Novo.md'))).toBe(false)
    const lido = lerTarefas(cofre).tarefas.find((t) => t.arquivo === 'Chamados/Novo.md')
    expect(lido?.chamado?.slaHoras).toBe(1)
  })

  it('restaurar um chamado apagado devolve a nota em Chamados com os campos do chamado', () => {
    const a = chamado(
      'Perdido',
      'status: pendente',
      'chamado: INC-7',
      'cliente: ACME',
      'aberto_em: 2026-12-03T09:00',
      'sla_horas: 2'
    )
    const tarefa = lerTarefas(cofre).tarefas[0]
    rmSync(caminhoCompleto(cofre, a))
    expect(ehTarefa(tarefa)).toBe(true)
    expect(restaurarTarefa(cofre, tarefa)).toEqual({ ok: true })
    const de = lerTarefas(cofre).tarefas.find((t) => t.arquivo === a)
    expect(de?.chamado).toEqual(tarefa.chamado)
  })

  it('restauro recusa chamado com campos fora do formato', () => {
    const lida = lerTarefaDoTexto('Chamados/Z.md', '---\nstatus: pendente\n---\n')
    if (!('tarefa' in lida)) throw new Error('nota deveria ser lida')
    const ruim = { ...lida.tarefa, chamado: { id: 5, cliente: null, abertoEm: 'x', slaHoras: -1 } }
    expect(ehTarefa(ruim)).toBe(false)
    const injecao = {
      ...lida.tarefa,
      chamado: { id: 'a\nstatus: concluida', cliente: null, abertoEm: null, slaHoras: null }
    }
    const nota = montarNotaRestaurada(injecao)
    expect(nota.split('\n').filter((l) => l.startsWith('status:'))).toHaveLength(1)
  })
})

describe('horário de atendimento nas Configurações', () => {
  it('vem com 08:00 às 18:00 sem fim de semana quando o arquivo não tem os campos', () => {
    const c = lerConfiguracoesDoTexto('---\nfoco_minutos: 25\n---\n')
    expect(c.atendimentoInicio).toBe('08:00')
    expect(c.atendimentoFim).toBe('18:00')
    expect(c.atendimentoFimDeSemana).toBe(false)
  })
  it('lê e grava os campos', () => {
    const texto = comConfiguracoes('---\nfoco_minutos: 25\n---\n', {
      atendimentoInicio: '09:00',
      atendimentoFim: '17:30',
      atendimentoFimDeSemana: true
    } satisfies Partial<Configuracoes>)
    expect(texto).toContain('atendimento_inicio: "09:00"')
    const c = lerConfiguracoesDoTexto(texto)
    expect([c.atendimentoInicio, c.atendimentoFim, c.atendimentoFimDeSemana]).toEqual([
      '09:00',
      '17:30',
      true
    ])
  })
  it('valor inválido ou fim antes do início volta ao padrão', () => {
    const c = lerConfiguracoesDoTexto(
      '---\natendimento_inicio: "20:00"\natendimento_fim: "08:00"\natendimento_fim_de_semana: talvez\n---\n'
    )
    expect([c.atendimentoInicio, c.atendimentoFim, c.atendimentoFimDeSemana]).toEqual([
      CONFIGURACOES_PADRAO.atendimentoInicio,
      CONFIGURACOES_PADRAO.atendimentoFim,
      false
    ])
  })
  it('o pedido da tela é conferido', () => {
    expect(conferirPedido({ atendimentoInicio: '8h' }).ok).toBe(false)
    expect(conferirPedido({ atendimentoInicio: '18:00', atendimentoFim: '08:00' }).ok).toBe(false)
    expect(conferirPedido({ atendimentoFimDeSemana: 'sim' }).ok).toBe(false)
    expect(conferirPedido({ atendimentoInicio: '8:30', atendimentoFim: '17:00' })).toEqual({
      ok: true,
      valor: { atendimentoInicio: '08:30', atendimentoFim: '17:00' }
    })
  })
})

describe('criar e editar chamado', () => {
  let cofre: string
  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-chamados-'))
    prepararCofre(cofre)
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('capturar com chamado grava a nota em Chamados com os campos', () => {
    const r = criarTarefa(cofre, {
      titulo: 'Erro de faturamento',
      chamado: { id: 'INC-4821', cliente: 'ACME', abertoEm: '2026-12-03T16:30', slaHoras: 4 }
    })
    expect(r.arquivo).toBe('Chamados/Erro de faturamento.md')
    expect(r.chamado).toEqual({
      id: 'INC-4821',
      cliente: 'ACME',
      abertoEm: '2026-12-03T16:30',
      slaHoras: 4
    })
    expect(existsSync(join(pastaDosChamados(cofre), 'Erro de faturamento.md'))).toBe(true)
    expect(lerTarefas(cofre).tarefas).toHaveLength(1)
  })

  it('editar o chamado muda só as linhas que mudaram', () => {
    const r = criarTarefa(cofre, {
      titulo: 'C',
      chamado: { id: 'INC-1', cliente: 'ACME', abertoEm: '2026-12-03T16:30', slaHoras: 4 }
    })
    const e = editarTarefa(cofre, r.arquivo, {
      titulo: 'C',
      prioridade: null,
      prazo: null,
      chamado: { id: 'INC-1', cliente: 'Beta', abertoEm: '2026-12-03T16:30', slaHoras: 6 }
    })
    expect(e.ok).toBe(true)
    const texto = readFileSync(caminhoCompleto(cofre, r.arquivo), 'utf8')
    expect(texto).toContain('cliente: "Beta"')
    expect(texto).toContain('sla_horas: 6')
    expect(texto).toContain('chamado: "INC-1"')
  })

  it('a edição ignora o chamado numa tarefa comum', () => {
    const r = criarTarefa(cofre, { titulo: 'Comum' })
    editarTarefa(cofre, r.arquivo, {
      titulo: 'Comum',
      prioridade: null,
      prazo: null,
      chamado: { id: 'X', cliente: null, abertoEm: null, slaHoras: 2 }
    })
    expect(readFileSync(caminhoCompleto(cofre, r.arquivo), 'utf8')).not.toContain('sla_horas')
  })

  it('conferirChamado recusa entradas inválidas', () => {
    const base = { id: 'A', cliente: 'B', abertoEm: '2026-12-03T10:00', slaHoras: 2 }
    expect(conferirChamado(base, true).ok).toBe(true)
    expect(conferirChamado(null).ok).toBe(false)
    expect(conferirChamado({ ...base, slaHoras: 0 }).ok).toBe(false)
    expect(conferirChamado({ ...base, slaHoras: -1 }).ok).toBe(false)
    expect(conferirChamado({ ...base, slaHoras: 1000 }).ok).toBe(false)
    expect(conferirChamado({ ...base, slaHoras: '4' }).ok).toBe(false)
    expect(conferirChamado({ ...base, slaHoras: null }, true).ok).toBe(false)
    expect(conferirChamado({ ...base, slaHoras: null }).ok).toBe(true)
    expect(conferirChamado({ ...base, abertoEm: 'ontem' }).ok).toBe(false)
    expect(conferirChamado({ ...base, id: 'a\nstatus: concluida' }).ok).toBe(false)
    expect(conferirChamado({ ...base, id: 'x'.repeat(61) }).ok).toBe(false)
    expect(conferirChamado({ ...base, cliente: 5 }).ok).toBe(false)
  })
})

describe('etiqueta do SLA', () => {
  const quinta = (h: number, m: number): Date => new Date(2026, 11, 3, h, m)
  it('mostra o que falta e muda para atenção abaixo de 1 hora', () => {
    // aberto quinta 16:30 + 4 h vence sexta 10:30
    expect(situacaoDoSla('2026-12-03T16:30', 4, ATENDIMENTO_PADRAO, quinta(16, 40))).toEqual({
      texto: 'SLA vence em 3 h 50 min',
      nivel: 'normal'
    })
    expect(situacaoDoSla('2026-12-03T09:00', 1, ATENDIMENTO_PADRAO, quinta(9, 20))).toEqual({
      texto: 'SLA vence em 40 min',
      nivel: 'atencao'
    })
  })
  it('mostra o atraso quando venceu e nada sem SLA', () => {
    expect(situacaoDoSla('2026-12-03T09:00', 1, ATENDIMENTO_PADRAO, quinta(10, 25))).toEqual({
      texto: 'SLA vencido há 25 min',
      nivel: 'vencido'
    })
    expect(situacaoDoSla('2026-12-03T09:00', null, ATENDIMENTO_PADRAO, quinta(10, 25))).toBeNull()
    expect(situacaoDoSla(null, 2, ATENDIMENTO_PADRAO, quinta(10, 25))).toBeNull()
  })
  it('descreve o vencimento e o horário de atendimento', () => {
    expect(descreverVencimento(new Date(2026, 11, 4, 10, 30))).toBe('sex 04/12, 10:30')
    expect(descreverAtendimento(ATENDIMENTO_PADRAO)).toBe('conta só 08:00 às 18:00, seg a sex')
  })
})
