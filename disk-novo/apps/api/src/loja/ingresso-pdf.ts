import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

export interface IngressoPdf {
  evento: string;
  data: Date;
  local: string;
  endereco: string;
  area: string;
  modalidade: string;
  titular: string | null;
  valor: string;
  codigo: string;
  qr: string;
  pedido: string;
}

const dataLonga = (d: Date) =>
  d.toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

/** E-ticket em PDF: um ingresso por página, com QR grande para a portaria. */
export async function gerarPdfIngressos(lista: IngressoPdf[]): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A5', margin: 36, info: { Title: 'Ingressos - Disk Ingressos' } });
  const partes: Buffer[] = [];
  doc.on('data', (b: Buffer) => partes.push(b));
  const fim = new Promise<Buffer>((ok) => doc.on('end', () => ok(Buffer.concat(partes))));
  const largura = doc.page.width - 72;

  for (const [i, x] of lista.entries()) {
    if (i > 0) doc.addPage();
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#1d4ed8').text('DISK INGRESSOS', { characterSpacing: 2, align: 'center' });
    doc.moveDown(0.6).fillColor('#000').fontSize(18).text(x.evento, { align: 'center' });
    doc.moveDown(0.3).font('Helvetica').fontSize(11).text(dataLonga(x.data), { align: 'center' });
    doc.font('Helvetica-Bold').text(x.local, { align: 'center' });
    doc.font('Helvetica').fontSize(9).fillColor('#444').text(x.endereco, { align: 'center' });
    doc.moveDown(0.8).fillColor('#000').font('Helvetica-Bold').fontSize(15).text(x.area.toUpperCase(), { align: 'center' });
    doc.font('Helvetica').fontSize(11).text(`${x.modalidade} · ${x.valor}`, { align: 'center' });
    if (x.titular) doc.moveDown(0.2).text(`Titular: ${x.titular}`, { align: 'center' });
    const png = await QRCode.toBuffer(x.qr, { errorCorrectionLevel: 'M', margin: 1, width: 600 });
    const lado = 190;
    doc.moveDown(0.8);
    doc.image(png, 36 + (largura - lado) / 2, doc.y, { width: lado });
    doc.y += lado + 6;
    doc.font('Courier-Bold').fontSize(14).text(x.codigo, { align: 'center', characterSpacing: 2 });
    doc.moveDown(0.8).font('Helvetica').fontSize(8).fillColor('#444')
      .text(`Pedido ${x.pedido}. Apresente este QR na entrada (no celular ou impresso). Válido para uma única entrada: não compartilhe nem publique.`, { align: 'center' });
  }
  doc.end();
  return fim;
}
