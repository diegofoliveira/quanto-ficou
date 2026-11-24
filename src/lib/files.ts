import { Directory, File, Paths } from 'expo-file-system';

const RECEIPTS_DIR_NAME = 'receipts';

function receiptsDirectory(): Directory {
  const dir = new Directory(Paths.document, RECEIPTS_DIR_NAME);
  if (!dir.exists) {
    try {
      dir.create();
    } catch {
      // outro fluxo pode ter criado em paralelo; segue o jogo
    }
  }
  return dir;
}

function sanitizeExtension(extension: string): string {
  const trimmed = extension?.trim() ?? '';
  if (!trimmed || !/^\.[a-z0-9]{2,5}$/i.test(trimmed)) return '.jpg';
  return trimmed.toLowerCase();
}

/**
 * Copia a foto escolhida (uri temporária da câmera/galeria) para a pasta
 * Documents/receipts do app, devolvendo a uri permanente.
 */
export async function saveReceipt(sourceUri: string): Promise<string> {
  if (!sourceUri) throw new Error('uri vazia');
  const dir = receiptsDirectory();
  const source = new File(sourceUri);
  if (!source.exists) throw new Error('foto não encontrada');

  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const target = new File(dir, `comprovante-${stamp}-${rand}${sanitizeExtension(source.extension)}`);

  await source.copy(target, { overwrite: true });
  return target.uri;
}

/** Apaga silenciosamente as fotos de comprovante de um ou mais uris. */
export async function removeReceipts(uris: string[]): Promise<void> {
  for (const uri of uris) {
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // arquivo já removido ou uri inválida; ignora
    }
  }
}
