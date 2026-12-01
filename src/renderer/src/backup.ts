// Texto da linha de backup. Fica separado da tela para ser testado sem abrir o app.

import { LIMITE_DO_AVISO_DE_BACKUP, type InfoDoBackup } from '../../shared/tipos'

function dataLocal(quando: Date): string {
  const dois = (n: number): string => String(n).padStart(2, '0')
  return `${quando.getFullYear()}-${dois(quando.getMonth() + 1)}-${dois(quando.getDate())}`
}

/** "Último backup: hoje, 10:32", "ontem, 09:00", "18/11, 09:00" ou "Nenhum backup ainda." */
export function descreverBackup(ultimo: InfoDoBackup | null, agora: Date): string {
  if (!ultimo) return 'Nenhum backup ainda.'

  const ontem = new Date(agora)
  ontem.setDate(ontem.getDate() - 1)

  let dia: string
  if (ultimo.data === dataLocal(agora)) dia = 'hoje'
  else if (ultimo.data === dataLocal(ontem)) dia = 'ontem'
  else {
    const [, mes, d] = ultimo.data.split('-')
    dia = `${d}/${mes}`
  }
  return `Último backup: ${dia}, ${ultimo.hora}`
}

/** Aviso quando o ZIP do dia passa de 20 MB (algo grande entrou em Orbi/); null se está normal. */
export function avisoDeTamanho(ultimo: InfoDoBackup | null): string | null {
  if (!ultimo || ultimo.bytes <= LIMITE_DO_AVISO_DE_BACKUP) return null
  const mb = Math.round(ultimo.bytes / (1024 * 1024))
  return `O backup está com ${mb} MB. Confira se há arquivos grandes em Orbi/.`
}
