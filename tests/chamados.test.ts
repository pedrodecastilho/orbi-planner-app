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
