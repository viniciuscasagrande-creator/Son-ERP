/** Tipos aceitos, conferidos pelos primeiros bytes do arquivo (não pela extensão enviada). */

const assinaturas: { mime: string; ext: string; confere: (b: Buffer) => boolean }[] = [
  { mime: 'image/jpeg', ext: 'jpg', confere: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', ext: 'png', confere: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/webp', ext: 'webp', confere: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' },
  { mime: 'image/gif', ext: 'gif', confere: (b) => b.toString('latin1', 0, 4) === 'GIF8' },
  { mime: 'application/pdf', ext: 'pdf', confere: (b) => b.toString('latin1', 0, 5) === '%PDF-' },
];

export function detectarImagem(b: Buffer) {
  return assinaturas.find((a) => a.mime.startsWith('image/') && a.confere(b)) ?? null;
}

/** Documentos: PDF, imagens e arquivos do Office (docx/xlsx são ZIP; doc/xls são OLE). */
export function detectarDocumento(b: Buffer, nome: string) {
  const conhecido = assinaturas.find((a) => a.confere(b));
  if (conhecido) return conhecido;
  const ext = nome.toLowerCase().split('.').pop() ?? '';
  const zip = b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
  const ole = b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  const office: Record<string, { mime: string; zip: boolean }> = {
    docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', zip: true },
    xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', zip: true },
    doc: { mime: 'application/msword', zip: false },
    xls: { mime: 'application/vnd.ms-excel', zip: false },
    zip: { mime: 'application/zip', zip: true },
  };
  const o = office[ext];
  if (o && (o.zip ? zip : ole)) return { mime: o.mime, ext };
  return null;
}

/** Largura e altura de PNG, GIF, JPEG e WebP (sem biblioteca externa). */
export function dimensoes(b: Buffer, mime: string): { largura: number; altura: number } | null {
  try {
    if (mime === 'image/png') return { largura: b.readUInt32BE(16), altura: b.readUInt32BE(20) };
    if (mime === 'image/gif') return { largura: b.readUInt16LE(6), altura: b.readUInt16LE(8) };
    if (mime === 'image/webp') {
      const tipo = b.toString('latin1', 12, 16);
      if (tipo === 'VP8X') return { largura: 1 + b.readUIntLE(24, 3), altura: 1 + b.readUIntLE(27, 3) };
      if (tipo === 'VP8 ') return { largura: b.readUInt16LE(26) & 0x3fff, altura: b.readUInt16LE(28) & 0x3fff };
      if (tipo === 'VP8L') {
        const v = b.readUInt32LE(21);
        return { largura: (v & 0x3fff) + 1, altura: ((v >> 14) & 0x3fff) + 1 };
      }
      return null;
    }
    if (mime === 'image/jpeg') {
      let i = 2;
      while (i < b.length) {
        if (b[i] !== 0xff) return null;
        const marca = b[i + 1];
        const tam = b.readUInt16BE(i + 2);
        // SOF0..SOF15, menos DHT (C4), JPG (C8) e DAC (CC)
        if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) {
          return { altura: b.readUInt16BE(i + 5), largura: b.readUInt16BE(i + 7) };
        }
        i += 2 + tam;
      }
    }
  } catch {
    return null;
  }
  return null;
}
