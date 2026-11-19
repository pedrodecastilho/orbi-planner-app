// Backup do cofre em ZIP.
//
// O ZIP guarda o cofre INTEIRO (não só a pasta Orbi), numa pasta `Backups` ao lado do cofre.
// Mantemos os 7 mais recentes. O backup é feito ANTES de o Orbi gravar qualquer tarefa
// no cofre, para que sempre exista uma cópia de volta.

import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync
} from 'node:fs'
import { basename, dirname, isAbsolute, join, relative } from 'node:path'
import { ZipArchive } from 'archiver'
import type { InfoDoBackup } from '../../shared/tipos'

export const QUANTOS_MANTER = 7
export const NOME_DA_PASTA_DE_BACKUPS = 'Backups'

/** Pasta onde os ZIPs ficam: `Backups`, ao lado da pasta do cofre. */
export function pastaDeBackups(pastaDoCofre: string): string {
  const pai = dirname(pastaDoCofre)
  // Se o cofre estiver na raiz do disco (D:\), não há "ao lado": usa uma subpasta dele.
  return pai === pastaDoCofre
    ? join(pastaDoCofre, NOME_DA_PASTA_DE_BACKUPS)
    : join(pai, NOME_DA_PASTA_DE_BACKUPS)
}

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0')
}

/** Data local no formato AAAA-MM-DD. */
export function dataLocal(quando: Date): string {
  return `${quando.getFullYear()}-${doisDigitos(quando.getMonth() + 1)}-${doisDigitos(quando.getDate())}`
}

/** Troca caracteres que o Windows não aceita em nome de arquivo. */
function nomeSeguro(texto: string): string {
  const proibidos = ['<', '>', ':', '"', '/', '\\', '|', '?', '*']
  const limpo = [...texto]
    .map((c) => (c.charCodeAt(0) < 32 || proibidos.includes(c) ? '_' : c))
    .join('')
    .trim()
  return limpo || 'cofre'
}

/** Começo do nome dos ZIPs deste cofre. Ex.: `orbi-backup-Estudo-`. */
export function prefixoDoBackup(pastaDoCofre: string): string {
  return `orbi-backup-${nomeSeguro(basename(pastaDoCofre))}-`
}

/** Nome do ZIP: `orbi-backup-Estudo-2026-11-19-143005.zip`. */
export function nomeDoBackup(pastaDoCofre: string, quando: Date): string {
  const hora = `${doisDigitos(quando.getHours())}${doisDigitos(quando.getMinutes())}${doisDigitos(quando.getSeconds())}`
  return `${prefixoDoBackup(pastaDoCofre)}${dataLocal(quando)}-${hora}.zip`
}

/** Dos nomes dados, quais backups deste cofre existem (do mais novo para o mais antigo). */
export function listarNomesDeBackup(nomes: string[], prefixo: string): string[] {
  return nomes
    .filter((n) => n.startsWith(prefixo) && n.endsWith('.zip'))
    .sort()
    .reverse()
}

/** Quais nomes apagar para sobrarem só os `manter` mais recentes. */
export function nomesParaApagar(
  nomes: string[],
  prefixo: string,
  manter = QUANTOS_MANTER
): string[] {
  return listarNomesDeBackup(nomes, prefixo).slice(manter)
}

/** Data (AAAA-MM-DD) e hora (HH:MM) lidas do nome de um backup, ou null se não casar. */
export function quandoFoiFeito(
  nome: string,
  prefixo: string
): { data: string; hora: string } | null {
  const resto = nome.slice(prefixo.length)
  const m = /^(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})\d{2}\.zip$/.exec(resto)
  return m ? { data: m[1], hora: `${m[2]}:${m[3]}` } : null
}

/** O backup mais recente deste cofre, ou null se ainda não há nenhum. */
export function ultimoBackup(pastaDoCofre: string): InfoDoBackup | null {
  const pasta = pastaDeBackups(pastaDoCofre)
  if (!existsSync(pasta)) return null
  const prefixo = prefixoDoBackup(pastaDoCofre)
  const maisNovo = listarNomesDeBackup(readdirSync(pasta), prefixo)[0]
  if (!maisNovo) return null
  const quando = quandoFoiFeito(maisNovo, prefixo)
  if (!quando) return null
  return { arquivo: join(pasta, maisNovo), ...quando }
}

/** Já existe backup deste cofre de hoje? */
export function temBackupDeHoje(pastaDoCofre: string, agora = new Date()): boolean {
  return ultimoBackup(pastaDoCofre)?.data === dataLocal(agora)
}

/** Cria o ZIP do cofre e apaga os mais antigos. Devolve o que foi feito. */
export async function fazerBackup(pastaDoCofre: string, agora = new Date()): Promise<InfoDoBackup> {
  // Sem isto, um cofre que sumiu geraria um ZIP vazio "com sucesso", o pior tipo de backup.
  if (!existsSync(pastaDoCofre) || !statSync(pastaDoCofre).isDirectory()) {
    throw new Error(`A pasta do cofre não existe: ${pastaDoCofre}`)
  }

  const pasta = pastaDeBackups(pastaDoCofre)
  mkdirSync(pasta, { recursive: true })

  const nome = nomeDoBackup(pastaDoCofre, agora)
  const destino = join(pasta, nome)
  // Escreve num arquivo temporário e só renomeia no fim: um backup pela metade nunca
  // aparece como se fosse um backup bom.
  const temporario = `${destino}.parcial`

  try {
    await gravarZip(pastaDoCofre, pasta, temporario)
    renameSync(temporario, destino)
  } catch (erro) {
    rmSync(temporario, { force: true })
    throw erro
  }

  // Só depois de o novo estar pronto apagamos os velhos.
  const prefixo = prefixoDoBackup(pastaDoCofre)
  for (const velho of nomesParaApagar(readdirSync(pasta), prefixo)) {
    rmSync(join(pasta, velho), { force: true })
  }

  const quando = quandoFoiFeito(nome, prefixo)
  return { arquivo: destino, data: quando?.data ?? dataLocal(agora), hora: quando?.hora ?? '' }
}

function gravarZip(pastaDoCofre: string, pastaDosBackups: string, destino: string): Promise<void> {
  return new Promise((resolver, rejeitar) => {
    const saida = createWriteStream(destino)
    const zip = new ZipArchive({ zlib: { level: 6 } })
    const raiz = basename(pastaDoCofre) || 'cofre'

    saida.on('close', () => resolver())
    saida.on('error', rejeitar)
    zip.on('error', rejeitar)
    // Um arquivo que sumiu no meio do caminho (o Obsidian apagou um temporário) é só aviso.
    zip.on('warning', (aviso) => {
      if (aviso.code !== 'ENOENT') rejeitar(aviso)
    })

    zip.pipe(saida)
    zip.directory(pastaDoCofre, raiz, (entrada) => {
      // Se a pasta de backups estiver dentro do cofre (cofre na raiz do disco), não a incluímos.
      return estaDentro(pastaDosBackups, join(pastaDoCofre, entrada.name)) ? false : entrada
    })
    void zip.finalize()
  })
}

/** O caminho está dentro da pasta (ou é ela mesma)? */
export function estaDentro(pasta: string, caminho: string): boolean {
  const r = relative(pasta, caminho)
  return r === '' || (!r.startsWith('..') && !isAbsolute(r))
}
