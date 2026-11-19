import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import AdmZip from 'adm-zip'
import {
  dataLocal,
  estaDentro,
  fazerBackup,
  listarNomesDeBackup,
  nomeDoBackup,
  nomesParaApagar,
  pastaDeBackups,
  prefixoDoBackup,
  quandoFoiFeito,
  temBackupDeHoje,
  ultimoBackup
} from '../src/main/cofre/backup'

// Cada teste usa uma pasta temporária nova, apagada no fim. Nenhum cofre real é tocado.
let base: string
const base0 = (): string => tmpdir()
let cofre: string

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'orbi-backup-'))
  cofre = join(base, 'Estudo')
  mkdirSync(join(cofre, 'Orbi', 'Tarefas'), { recursive: true })
  mkdirSync(join(cofre, 'Notas'), { recursive: true })
  writeFileSync(join(cofre, 'Notas', 'ideia.md'), 'minha ideia', 'utf8')
  writeFileSync(join(cofre, 'Orbi', 'Rotina.md'), 'rotina', 'utf8')
})

afterEach(() => {
  rmSync(base, { recursive: true, force: true })
})

describe('nomes e datas', () => {
  it('a pasta de backups fica ao lado do cofre', () => {
    expect(pastaDeBackups(cofre)).toBe(join(base, 'Backups'))
  })

  it('o nome traz o cofre, a data e a hora', () => {
    const nome = nomeDoBackup(cofre, new Date(2026, 10, 19, 14, 30, 5))
    expect(nome).toBe('orbi-backup-Estudo-2026-11-19-143005.zip')
  })

  it('troca caracteres proibidos no Windows', () => {
    expect(prefixoDoBackup('C:\\Cofres\\Meu: cofre?')).toBe('orbi-backup-Meu_ cofre_-')
  })

  it('troca barras e barra vertical dentro do nome', () => {
    expect(prefixoDoBackup(join(base0(), 'a|b*c'))).toBe('orbi-backup-a_b_c-')
  })

  it('lê data e hora do nome', () => {
    const prefixo = prefixoDoBackup(cofre)
    expect(quandoFoiFeito('orbi-backup-Estudo-2026-11-19-143005.zip', prefixo)).toEqual({
      data: '2026-11-19',
      hora: '14:30'
    })
    expect(quandoFoiFeito('qualquer-coisa.zip', prefixo)).toBeNull()
  })

  it('dataLocal usa a data do relógio local', () => {
    expect(dataLocal(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

describe('quais backups apagar', () => {
  const prefixo = 'orbi-backup-Estudo-'
  const dia = (n: number): string => `${prefixo}2026-11-${String(n).padStart(2, '0')}-100000.zip`

  it('mantém os 7 mais recentes e apaga os mais antigos', () => {
    const nomes = Array.from({ length: 10 }, (_, i) => dia(i + 1))
    expect(nomesParaApagar(nomes, prefixo).sort()).toEqual([dia(1), dia(2), dia(3)])
  })

  it('não apaga nada se há 7 ou menos', () => {
    expect(nomesParaApagar([dia(1), dia(2)], prefixo)).toEqual([])
  })

  it('ignora arquivos que não são backups deste cofre', () => {
    const nomes = [dia(1), 'orbi-backup-Outro-2026-11-01-100000.zip', 'foto.png']
    expect(listarNomesDeBackup(nomes, prefixo)).toEqual([dia(1)])
    expect(nomesParaApagar(nomes, prefixo, 0)).toEqual([dia(1)])
  })
})

describe('fazerBackup', () => {
  it('cria um ZIP com o cofre inteiro', async () => {
    const info = await fazerBackup(cofre, new Date(2026, 10, 19, 10, 0, 0))

    expect(info.arquivo).toBe(join(base, 'Backups', 'orbi-backup-Estudo-2026-11-19-100000.zip'))
    expect(info.data).toBe('2026-11-19')
    expect(info.hora).toBe('10:00')

    const nomes = new AdmZip(info.arquivo).getEntries().map((e) => e.entryName)
    expect(nomes).toContain('Estudo/Notas/ideia.md')
    expect(nomes).toContain('Estudo/Orbi/Rotina.md')
  })

  it('o conteúdo do ZIP é igual ao do arquivo', async () => {
    const info = await fazerBackup(cofre)
    const texto = new AdmZip(info.arquivo).readAsText('Estudo/Notas/ideia.md')
    expect(texto).toBe('minha ideia')
  })

  it('não altera o cofre', async () => {
    await fazerBackup(cofre)
    expect(readdirSync(cofre).sort()).toEqual(['Notas', 'Orbi'])
  })

  it('não deixa arquivo temporário para trás', async () => {
    await fazerBackup(cofre)
    expect(readdirSync(join(base, 'Backups')).some((n) => n.endsWith('.parcial'))).toBe(false)
  })

  it('guarda só os 7 mais recentes', async () => {
    for (let dia = 1; dia <= 9; dia++) {
      await fazerBackup(cofre, new Date(2026, 10, dia, 10, 0, 0))
    }
    const nomes = readdirSync(join(base, 'Backups')).sort()
    expect(nomes).toHaveLength(7)
    expect(nomes[0]).toContain('2026-11-03')
    expect(nomes[6]).toContain('2026-11-09')
  })

  it('não apaga backups de outro cofre na mesma pasta', async () => {
    mkdirSync(join(base, 'Backups'))
    const alheio = join(base, 'Backups', 'orbi-backup-Outro-2026-01-01-100000.zip')
    writeFileSync(alheio, 'x')
    for (let dia = 1; dia <= 9; dia++) {
      await fazerBackup(cofre, new Date(2026, 10, dia, 10, 0, 0))
    }
    expect(existsSync(alheio)).toBe(true)
  })

  it('se falhar, não deixa um ZIP pela metade e não apaga os antigos', async () => {
    await fazerBackup(cofre, new Date(2026, 10, 1, 10, 0, 0))
    // Cofre que não existe: o ZIP falha.
    await expect(fazerBackup(join(base, 'nao-existe'), new Date(2026, 10, 2))).rejects.toThrow()
    const nomes = readdirSync(join(base, 'Backups'))
    expect(nomes.filter((n) => n.includes('Estudo'))).toHaveLength(1)
    expect(nomes.some((n) => n.endsWith('.parcial'))).toBe(false)
  })

  it('uma pasta chamada Backups DENTRO do cofre entra no ZIP (só a pasta de backups do Orbi sai)', async () => {
    const dentro = join(cofre, 'Backups')
    mkdirSync(dentro)
    writeFileSync(join(dentro, 'meu-arquivo.txt'), 'meu')
    const info = await fazerBackup(cofre)
    const nomes = new AdmZip(info.arquivo).getEntries().map((e) => e.entryName)
    expect(nomes).toContain('Estudo/Backups/meu-arquivo.txt')
  })
})

describe('estaDentro (filtro usado quando o cofre está na raiz do disco)', () => {
  const pasta = join(base0(), 'Cofre', 'Backups')
  it('reconhece a pasta e o que há dentro dela', () => {
    expect(estaDentro(pasta, pasta)).toBe(true)
    expect(estaDentro(pasta, join(pasta, 'a.zip'))).toBe(true)
  })
  it('não confunde com pastas parecidas ou de fora', () => {
    expect(estaDentro(pasta, join(base0(), 'Cofre', 'Backups2', 'a.zip'))).toBe(false)
    expect(estaDentro(pasta, join(base0(), 'Cofre', 'Notas', 'a.md'))).toBe(false)
  })
})

describe('ultimoBackup e temBackupDeHoje', () => {
  it('sem backup nenhum', () => {
    expect(ultimoBackup(cofre)).toBeNull()
    expect(temBackupDeHoje(cofre)).toBe(false)
  })

  it('acha o mais recente', async () => {
    await fazerBackup(cofre, new Date(2026, 10, 18, 9, 0, 0))
    await fazerBackup(cofre, new Date(2026, 10, 19, 15, 45, 0))
    const info = ultimoBackup(cofre)
    expect(info?.data).toBe('2026-11-19')
    expect(info?.hora).toBe('15:45')
  })

  it('sabe se já houve backup hoje', async () => {
    await fazerBackup(cofre, new Date(2026, 10, 19, 9, 0, 0))
    expect(temBackupDeHoje(cofre, new Date(2026, 10, 19, 22, 0, 0))).toBe(true)
    expect(temBackupDeHoje(cofre, new Date(2026, 10, 20, 8, 0, 0))).toBe(false)
  })
})
