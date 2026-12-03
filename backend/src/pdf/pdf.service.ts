import { Injectable, NotFoundException } from '@nestjs/common';
import * as QRCode from 'qrcode';
import { PrismaService } from '../prisma/prisma.service';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const PdfPrinter = require('pdfmake');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const vfsFonts = require('pdfmake/build/vfs_fonts');

const fonts = {
  Roboto: {
    normal: Buffer.from(vfsFonts['Roboto-Regular.ttf'], 'base64'),
    bold: Buffer.from(vfsFonts['Roboto-Medium.ttf'], 'base64'),
    italics: Buffer.from(vfsFonts['Roboto-Italic.ttf'], 'base64'),
    bolditalics: Buffer.from(vfsFonts['Roboto-MediumItalic.ttf'], 'base64'),
  },
};

export type PdfDocType = 'receipt-80mm' | 'receipt-a4' | 'lab-report' | 'prescription' | 'visit-summary';

@Injectable()
export class PdfService {
  private readonly printer = new PdfPrinter(fonts);

  constructor(private readonly prisma: PrismaService) {}

  private formatMoney(val: unknown): string {
    return `${Number(val || 0).toLocaleString('uz-UZ')} UZS`;
  }

  private renderPdfBuffer(docDefinition: any): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const pdfDoc = this.printer.createPdfKitDocument(docDefinition);
      const chunks: Buffer[] = [];
      pdfDoc.on('data', (chunk: Buffer) => chunks.push(chunk));
      pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
      pdfDoc.on('error', (err: Error) => reject(err));
      pdfDoc.end();
    });
  }

  async generateVisitDocument(visitId: string, type: PdfDocType): Promise<{ buffer: Buffer; filename: string }> {
    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: {
        patient: true,
        branch: { include: { settings: true } },
        services: {
          include: {
            service: true,
            assignedDoctor: { select: { fullName: true, specialization: true } },
          },
        },
        labResults: {
          include: {
            items: { orderBy: { sortOrder: 'asc' } },
            visitService: { include: { service: true } },
            enteredBy: { select: { fullName: true } },
          },
        },
        consultations: {
          include: {
            doctor: { select: { fullName: true, specialization: true } },
          },
        },
        prescriptions: {
          include: {
            doctor: { select: { fullName: true, specialization: true } },
            items: true,
          },
        },
        payments: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!visit) throw new NotFoundException('Tashrif topilmadi');

    const clinicName = visit.branch.settings?.clinicName || visit.branch.name;
    const clinicAddress = visit.branch.settings?.address || visit.branch.address || '';
    const clinicPhone = visit.branch.settings?.phone || visit.branch.phone || '';
    const footer = visit.branch.settings?.receiptFooter || "Sog'ligingiz - bizning g'amxo'rligimiz!";
    const qrDataUrl = await QRCode.toDataURL(`${visit.visitNumber}|${visit.patient.cardNumber}`);

    if (type === 'receipt-80mm') {
      const docDef = {
        pageSize: { width: 226.77, height: 'auto' },
        pageMargins: [10, 10, 10, 10],
        defaultStyle: { font: 'Roboto', fontSize: 8 },
        content: [
          { text: clinicName, bold: true, fontSize: 10, alignment: 'center' },
          { text: clinicAddress, alignment: 'center', fontSize: 7 },
          { text: `Tel: ${clinicPhone}`, alignment: 'center', fontSize: 7, margin: [0, 0, 0, 6] },
          { text: `CHEK: ${visit.visitNumber}`, bold: true, alignment: 'center' },
          { text: `Sana: ${new Date(visit.visitDate).toLocaleString('uz-UZ')}`, fontSize: 7 },
          { text: `Bemor: ${visit.patient.fullName}`, fontSize: 7 },
          { text: `Karta: ${visit.patient.cardNumber}`, fontSize: 7, margin: [0, 0, 0, 6] },
          {
            table: {
              widths: ['*', 'auto'],
              body: [
                [{ text: 'Xizmat', bold: true }, { text: 'Summa', bold: true, alignment: 'right' }],
                ...visit.services.map((vs) => [
                  `${vs.service.name}${vs.assignedDoctor ? `\n(${vs.assignedDoctor.fullName})` : ''}`,
                  { text: this.formatMoney(Number(vs.priceAtTime) - Number(vs.discount)), alignment: 'right' },
                ]),
              ],
            },
            layout: 'lightHorizontalLines',
          },
          { text: `Jami: ${this.formatMoney(visit.totalAmount)}`, margin: [0, 6, 0, 0] },
          { text: `Chegirma: ${this.formatMoney(visit.discountAmount)}` },
          { text: `To'landi: ${this.formatMoney(visit.paidAmount)}`, bold: true },
          { text: `Qarz: ${this.formatMoney(visit.debtAmount)}` },
          { image: qrDataUrl, width: 70, alignment: 'center', margin: [0, 6, 0, 4] },
          { text: footer, alignment: 'center', italics: true, fontSize: 7 },
        ],
      };
      return {
        buffer: await this.renderPdfBuffer(docDef),
        filename: `chek-${visit.visitNumber}.pdf`,
      };
    }

    if (type === 'lab-report') {
      const labSections = visit.labResults.flatMap((lr) => [
        { text: lr.visitService.service.name, bold: true, fontSize: 12, margin: [0, 10, 0, 4] },
        {
          table: {
            widths: ['*', 'auto', 'auto', 'auto', 'auto'],
            body: [
              [
                { text: 'Ko‘rsatkich', bold: true },
                { text: 'Natija', bold: true },
                { text: 'Birlik', bold: true },
                { text: 'Me’yor', bold: true },
                { text: 'Holat', bold: true },
              ],
              ...lr.items.map((item) => [
                item.parameterName,
                { text: item.value, bold: item.isAbnormal, color: item.isAbnormal ? '#dc2626' : '#000000' },
                item.unit || '-',
                item.refText || (item.refMin != null && item.refMax != null ? `${item.refMin} - ${item.refMax}` : '-'),
                { text: item.abnormalFlag, color: item.isAbnormal ? '#dc2626' : '#16a34a' },
              ]),
            ],
          },
        },
      ]);

      const docDef = {
        pageSize: 'A4',
        defaultStyle: { font: 'Roboto', fontSize: 10 },
        content: [
          { text: clinicName, bold: true, fontSize: 16 },
          { text: `${clinicAddress} | ${clinicPhone}`, fontSize: 9, margin: [0, 0, 0, 10] },
          { text: 'LABORATORIYA TAHLILI NATIJASI', bold: true, fontSize: 13, alignment: 'center', margin: [0, 0, 0, 10] },
          { text: `Bemor: ${visit.patient.fullName} (${visit.patient.cardNumber})` },
          { text: `Tashrif: ${visit.visitNumber} | Sana: ${new Date(visit.visitDate).toLocaleDateString('uz-UZ')}` },
          ...(labSections.length ? labSections : [{ text: 'Laboratoriya natijalari hali kiritilmagan.', margin: [0, 15, 0, 0] }]),
        ],
      };
      return {
        buffer: await this.renderPdfBuffer(docDef),
        filename: `lab-${visit.visitNumber}.pdf`,
      };
    }

    if (type === 'prescription') {
      const rxBlocks = visit.prescriptions.flatMap((rx) => [
        { text: `Shifokor: ${rx.doctor.fullName} (${rx.doctor.specialization || ''})`, bold: true, margin: [0, 10, 0, 4] },
        {
          table: {
            widths: ['*', 'auto', 'auto', 'auto'],
            body: [
              [
                { text: 'Dori nomi', bold: true },
                { text: 'Doza', bold: true },
                { text: 'Qabul qilish', bold: true },
                { text: 'Davomiyligi', bold: true },
              ],
              ...rx.items.map((it) => [it.drugName, it.dosage, it.frequency, it.duration]),
            ],
          },
        },
        { text: `Imzo: _______________________ (${rx.doctor.fullName})`, margin: [0, 14, 0, 8], alignment: 'right' },
      ]);

      const docDef = {
        pageSize: 'A4',
        defaultStyle: { font: 'Roboto', fontSize: 10 },
        content: [
          { text: clinicName, bold: true, fontSize: 16 },
          { text: `${clinicAddress} | ${clinicPhone}`, fontSize: 9, margin: [0, 0, 0, 10] },
          { text: 'RETSEPT VARAQASI', bold: true, fontSize: 13, alignment: 'center', margin: [0, 0, 0, 10] },
          { text: `Bemor: ${visit.patient.fullName} (${visit.patient.cardNumber})` },
          { text: `Sana: ${new Date(visit.visitDate).toLocaleDateString('uz-UZ')}` },
          ...(rxBlocks.length ? rxBlocks : [{ text: 'Retsept yozilmagan.', margin: [0, 15, 0, 0] }]),
        ],
      };
      return {
        buffer: await this.renderPdfBuffer(docDef),
        filename: `retsept-${visit.visitNumber}.pdf`,
      };
    }

    // receipt-a4 or visit-summary
    const docDef = {
      pageSize: 'A4',
      defaultStyle: { font: 'Roboto', fontSize: 10 },
      content: [
        {
          columns: [
            [
              { text: clinicName, bold: true, fontSize: 16 },
              { text: clinicAddress, fontSize: 9 },
              { text: `Tel: ${clinicPhone}`, fontSize: 9 },
            ],
            { image: qrDataUrl, width: 65, alignment: 'right' },
          ],
          margin: [0, 0, 0, 12],
        },
        {
          text: type === 'receipt-a4' ? 'TO‘LOV KVITANSIYASI (A4)' : 'UMUMIY TASHRIF XULOSASI',
          bold: true,
          fontSize: 13,
          alignment: 'center',
          margin: [0, 0, 0, 10],
        },
        { text: `Bemor: ${visit.patient.fullName} | Karta: ${visit.patient.cardNumber} | Tel: ${visit.patient.phone}` },
        { text: `Tashrif raqami: ${visit.visitNumber} | Sana: ${new Date(visit.visitDate).toLocaleString('uz-UZ')}`, margin: [0, 0, 0, 10] },
        {
          table: {
            widths: ['*', 'auto', 'auto'],
            body: [
              [{ text: 'Xizmat', bold: true }, { text: 'Shifokor', bold: true }, { text: 'Summa', bold: true }],
              ...visit.services.map((vs) => [
                vs.service.name,
                vs.assignedDoctor?.fullName || '-',
                this.formatMoney(Number(vs.priceAtTime) - Number(vs.discount)),
              ]),
            ],
          },
          margin: [0, 0, 0, 10],
        },
        ...(type === 'visit-summary' && visit.consultations.length
          ? [
              { text: 'Shifokor xulosalari:', bold: true, margin: [0, 6, 0, 4] },
              ...visit.consultations.map((c) => ({
                text: `• ${c.doctor.fullName}: ${c.icd10Code ? `[${c.icd10Code}] ` : ''}${c.diagnosis || '-'} | Tavsiya: ${c.recommendations || '-'}`,
                margin: [0, 2, 0, 2],
              })),
            ]
          : []),
        { text: `Jami: ${this.formatMoney(visit.totalAmount)} | Chegirma: ${this.formatMoney(visit.discountAmount)} | To'landi: ${this.formatMoney(visit.paidAmount)} | Qarz: ${this.formatMoney(visit.debtAmount)}`, bold: true, margin: [0, 10, 0, 6] },
        { text: footer, italics: true, fontSize: 9, alignment: 'center', margin: [0, 12, 0, 0] },
      ],
    };

    return {
      buffer: await this.renderPdfBuffer(docDef),
      filename: `${type}-${visit.visitNumber}.pdf`,
    };
  }
}

