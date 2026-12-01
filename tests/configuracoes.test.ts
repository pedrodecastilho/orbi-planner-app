import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepararCofre } from '../src/main/cofre/estrutura'
import {
  comConfiguracoes,
  lerConfiguracoes,
  lerConfiguracoesDoTexto,
  salvarConfiguracoes
} from '../src/main/cofre/configuracoes'
import {
  CONFIGURACOES_PADRAO,
  conferirPedido,
  horaDosMinutos,
  minutosDaHora
} from '../src/shared/configuracoes'

describe('horas', () => {
  it('converte nos dois sentidos e recusa o inválido', () => {
    expect(minutosDaHora('18:30')).toBe(1110)
    expect(minutosDaHora('9:05')).toBe(545)
    expect(minutosDaHora('24:00')).toBeNull()
    expect(minutosDaHora('18:60')).toBeNull()
    expect(minutosDaHora('às 18')).toBeNull()
    expect(minutosDaHora(1800)).toBeNull()
    expect(horaDosMinutos(545)).toBe('09:05')
  })
})

describe('conferirPedido', () => {
  it('aceita campos válidos e limpa a hora', () => {
    expect(conferirPedido({ focoMin: 50, fimDoDia: '7:30', volume: 0, somConcluir: true })).toEqual(
      { ok: true, valor: { focoMin: 50, fimDoDia: '07:30', volume: 0, somConcluir: true } }
    )
  })

  it('recusa valores fora do limite e diz o motivo', () => {
    expect(conferirPedido({ focoMin: 0 })).toMatchObject({ ok: false })
    expect(conferirPedido({ pausaMin: 241 })).toMatchObject({ ok: false })
    expect(conferirPedido({ focoMin: 25.5 })).toMatchObject({ ok: false })
    expect(conferirPedido({ focoMin: Number.NaN })).toMatchObject({ ok: false })
    expect(conferirPedido({ voltasAtePausaLonga: 13 })).toMatchObject({ ok: false })
    expect(conferirPedido({ volume: 101 })).toMatchObject({ ok: false })
    expect(conferirPedido({ fimDoDia: '25:00' })).toMatchObject({ ok: false })
    expect(conferirPedido({ somEncerrar: 'sim' })).toMatchObject({ ok: false })
    expect(conferirPedido(null)).toMatchObject({ ok: false })
  })

  it('ignora campos que não conhece', () => {
    expect(conferirPedido({ foco_minutos: 5, cofre: 'C:/x' })).toEqual({ ok: true, valor: {} })
  })
})

describe('ler o texto', () => {
  it('sem os campos novos usa os padrões', () => {
    const t = '---\nfoco_minutos: 30\n---\n'
    expect(lerConfiguracoesDoTexto(t)).toEqual({ ...CONFIGURACOES_PADRAO, focoMin: 30 })
  })

  it('lê tudo e troca valores inválidos pelo padrão', () => {
    const t = [
      '---',
      'hora_fim_do_dia: "17:45"',
      'volume: 30',
      'som_concluir_tarefa: true',
      'som_encerrar_o_dia: talvez',
      '---'
    ].join('\n')
    expect(lerConfiguracoesDoTexto(t)).toMatchObject({
      fimDoDia: '17:45',
      volume: 30,
      somConcluir: true,
      somEncerrar: false
    })
    expect(
      lerConfiguracoesDoTexto('---\nvolume: 300\nhora_fim_do_dia: tarde\n---\n')
    ).toMatchObject({ volume: 60, fimDoDia: '18:00' })
  })

  it('a hora sem aspas também funciona', () => {
    expect(lerConfiguracoesDoTexto('---\nhora_fim_do_dia: 17:45\n---\n').fimDoDia).toBe('17:45')
  })
})

describe('gravar', () => {
  it('troca só as linhas pedidas e mantém o resto', () => {
    const original = [
      '---',
      'foco_minutos: 25',
      '# um comentário meu',
      'pausa_minutos: 5',
      '---',
      '',
      'Minhas notas.'
    ].join('\n')
    const novo = comConfiguracoes(original, { focoMin: 50, volume: 80, fimDoDia: '17:30' })
    expect(novo).toContain('foco_minutos: 50')
    expect(novo).toContain('# um comentário meu')
    expect(novo).toContain('pausa_minutos: 5')
    expect(novo).toContain('volume: 80')
    expect(novo).toContain('hora_fim_do_dia: "17:30"')
    expect(novo).toContain('Minhas notas.')
  })

  describe('com arquivos de verdade', () => {
    let cofre: string
    beforeEach(() => {
      cofre = mkdtempSync(join(tmpdir(), 'orbi-config-'))
      prepararCofre(cofre)
    })
    afterEach(() => {
      rmSync(cofre, { recursive: true, force: true })
    })

    it('o arquivo novo já traz os padrões e lê igual', () => {
      expect(lerConfiguracoes(cofre)).toEqual(CONFIGURACOES_PADRAO)
    })

    it('salvar grava e devolve como ficou', () => {
      const r = salvarConfiguracoes(cofre, { pausaMin: 10, somEncerrar: true, fimDoDia: '19:00' })
      expect(r).toMatchObject({ ok: true })
      expect(lerConfiguracoes(cofre)).toMatchObject({
        pausaMin: 10,
        somEncerrar: true,
        fimDoDia: '19:00'
      })
      const texto = readFileSync(join(cofre, 'Orbi', 'Configuracoes.md'), 'utf8')
      expect(texto).toContain('# Configurações')
    })

    it('valor inválido não grava nada', () => {
      const antes = readFileSync(join(cofre, 'Orbi', 'Configuracoes.md'), 'utf8')
      expect(salvarConfiguracoes(cofre, { focoMin: 999 })).toMatchObject({ ok: false })
      expect(readFileSync(join(cofre, 'Orbi', 'Configuracoes.md'), 'utf8')).toBe(antes)
    })

    it('arquivo antigo (só com as 4 linhas do Pomodoro) ganha as linhas novas ao salvar', () => {
      writeFileSync(
        join(cofre, 'Orbi', 'Configuracoes.md'),
        '---\nfoco_minutos: 40\n---\n\nAnotação.\n',
        'utf8'
      )
      salvarConfiguracoes(cofre, { volume: 20 })
      const texto = readFileSync(join(cofre, 'Orbi', 'Configuracoes.md'), 'utf8')
      expect(texto).toContain('foco_minutos: 40')
      expect(texto).toContain('volume: 20')
      expect(texto).toContain('Anotação.')
    })

    it('sem Configuracoes.md, avisa em vez de criar', () => {
      const vazio = mkdtempSync(join(tmpdir(), 'orbi-config-vazio-'))
      try {
        expect(salvarConfiguracoes(vazio, { volume: 20 })).toMatchObject({ ok: false })
        expect(lerConfiguracoes(vazio)).toEqual(CONFIGURACOES_PADRAO)
      } finally {
        rmSync(vazio, { recursive: true, force: true })
      }
    })
  })
})

describe('família de som', () => {
  it('o padrão é o Feltro', () => {
    expect(CONFIGURACOES_PADRAO.familiaDeSom).toBe('feltro')
    expect(lerConfiguracoesDoTexto('---\nvolume: 40\n---\n').familiaDeSom).toBe('feltro')
  })

  it('lê as quatro famílias e volta ao Feltro com um nome inválido', () => {
    for (const nome of ['feltro', 'madeira', 'vidro', 'respiro']) {
      expect(lerConfiguracoesDoTexto(`---\nfamilia_de_som: ${nome}\n---\n`).familiaDeSom).toBe(nome)
    }
    expect(lerConfiguracoesDoTexto('---\nfamilia_de_som: metal\n---\n').familiaDeSom).toBe('feltro')
    expect(lerConfiguracoesDoTexto('---\nfamilia_de_som: 3\n---\n').familiaDeSom).toBe('feltro')
  })

  it('o pedido da tela aceita só famílias conhecidas', () => {
    expect(conferirPedido({ familiaDeSom: 'vidro' })).toEqual({
      ok: true,
      valor: { familiaDeSom: 'vidro' }
    })
    expect(conferirPedido({ familiaDeSom: 'metal' })).toMatchObject({ ok: false })
    expect(conferirPedido({ familiaDeSom: 1 })).toMatchObject({ ok: false })
  })

  it('grava só a linha da família, sem mexer no resto', () => {
    const antes = '---\nvolume: 60\nfamilia_de_som: feltro\n---\n\nMinha anotação.\n'
    const depois = comConfiguracoes(antes, { familiaDeSom: 'respiro' })
    expect(depois).toBe(antes.replace('familia_de_som: feltro', 'familia_de_som: respiro'))
  })

  it('um arquivo antigo, sem o campo, ganha a linha ao escolher', () => {
    const depois = comConfiguracoes('---\nvolume: 60\n---\n', { familiaDeSom: 'madeira' })
    expect(lerConfiguracoesDoTexto(depois).familiaDeSom).toBe('madeira')
    expect(depois).toContain('volume: 60')
  })
})
