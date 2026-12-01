import { describe, expect, it } from 'vitest'
import { avisoDeTamanho, descreverBackup } from '../src/renderer/src/backup'
import type { InfoDoBackup } from '../src/shared/tipos'

const agora = new Date(2026, 10, 19, 12, 0, 0)
const info = (data: string, hora = '10:32'): InfoDoBackup => ({
  arquivo: 'x.zip',
  data,
  hora,
  bytes: 1000
})

describe('descreverBackup', () => {
  it('sem backup', () => {
    expect(descreverBackup(null, agora)).toBe('Nenhum backup ainda.')
  })
  it('de hoje', () => {
    expect(descreverBackup(info('2026-11-19'), agora)).toBe('Último backup: hoje, 10:32')
  })
  it('de ontem, inclusive na virada do mês', () => {
    expect(descreverBackup(info('2026-11-18', '09:00'), agora)).toBe('Último backup: ontem, 09:00')
    expect(descreverBackup(info('2026-10-31'), new Date(2026, 10, 1))).toBe(
      'Último backup: ontem, 10:32'
    )
  })
  it('de antes de ontem, como dia/mês', () => {
    expect(descreverBackup(info('2026-11-05', '08:15'), agora)).toBe('Último backup: 05/11, 08:15')
  })
})

describe('avisoDeTamanho', () => {
  const com = (bytes: number): InfoDoBackup => ({ ...info('2026-11-19'), bytes })
  it('sem aviso até 20 MB ou sem backup', () => {
    expect(avisoDeTamanho(null)).toBeNull()
    expect(avisoDeTamanho(com(20 * 1024 * 1024))).toBeNull()
  })
  it('avisa acima de 20 MB, com o tamanho', () => {
    expect(avisoDeTamanho(com(35 * 1024 * 1024))).toContain('35 MB')
  })
})
