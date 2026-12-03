import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { PdfDocType, PdfService } from './pdf.service';

@ApiTags('PDF Documents')
@ApiBearerAuth()
@Controller('pdf')
export class PdfController {
  constructor(private readonly pdfService: PdfService) {}

  @Get('visit/:visitId')
  @ApiOperation({ summary: 'Tashrif PDF hujjatini yaratish (80mm chek, A4, lab, retsept, summary)' })
  @ApiQuery({ name: 'type', enum: ['receipt-80mm', 'receipt-a4', 'lab-report', 'prescription', 'visit-summary'] })
  async getVisitPdf(
    @Param('visitId') visitId: string,
    @Query('type') type: PdfDocType = 'receipt-80mm',
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.pdfService.generateVisitDocument(visitId, type);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }
}

