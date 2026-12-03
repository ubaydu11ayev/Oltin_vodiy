import { Injectable } from '@nestjs/common';
import { PaymentType, TransactionStatus } from '@prisma/client';
import * as XLSX from 'xlsx';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private async calcPeriodSummary(branchId: string, start: Date, end: Date) {
    const [payments, visits] = await Promise.all([
      this.prisma.payment.findMany({
        where: {
          branchId,
          status: TransactionStatus.COMPLETED,
          createdAt: { gte: start, lte: end },
        },
      }),
      this.prisma.visit.findMany({
        where: { branchId, visitDate: { gte: start, lte: end } },
        select: { id: true, debtAmount: true },
      }),
    ]);

    const gross = payments
      .filter((p) => p.type === PaymentType.PAYMENT)
      .reduce((acc, p) => acc + Number(p.amount), 0);
    const refunds = payments
      .filter((p) => p.type === PaymentType.REFUND)
      .reduce((acc, p) => acc + Number(p.amount), 0);
    const debt = visits.reduce((acc, v) => acc + Number(v.debtAmount), 0);

    const byMethod: Record<string, number> = {};
    for (const p of payments.filter((x) => x.type === PaymentType.PAYMENT)) {
      byMethod[p.method] = (byMethod[p.method] || 0) + Number(p.amount);
    }

    return {
      netRevenue: gross - refunds,
      grossRevenue: gross,
      refunds,
      debt,
      byMethod,
      visitCount: visits.length,
    };
  }

  async getDashboardStats(branchId: string, fromDate?: string, toDate?: string) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const startOfWeek = new Date(startOfToday);
    const day = startOfWeek.getDay() || 7;
    startOfWeek.setDate(startOfWeek.getDate() - day + 1);

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const startOfYear = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);

    const start = fromDate ? new Date(fromDate) : startOfToday;
    const end = toDate ? new Date(toDate) : endOfToday;

    const [payments, visits, visitServices, totalPatients, todayStats, weekStats, monthStats, yearStats] =
      await Promise.all([
        this.prisma.payment.findMany({
          where: {
            branchId,
            status: TransactionStatus.COMPLETED,
            createdAt: { gte: start, lte: end },
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.visit.findMany({
          where: { branchId, visitDate: { gte: start, lte: end } },
          select: { id: true, totalAmount: true, paidAmount: true, debtAmount: true, status: true },
        }),
        this.prisma.visitService.findMany({
          where: { visit: { branchId, visitDate: { gte: start, lte: end } } },
          include: {
            service: { select: { id: true, name: true, code: true } },
            assignedDoctor: { select: { id: true, fullName: true, commissionPercent: true, department: true } },
          },
        }),
        this.prisma.patient.count(),
        this.calcPeriodSummary(branchId, startOfToday, endOfToday),
        this.calcPeriodSummary(branchId, startOfWeek, endOfToday),
        this.calcPeriodSummary(branchId, startOfMonth, endOfToday),
        this.calcPeriodSummary(branchId, startOfYear, endOfToday),
      ]);

    const revenue = payments
      .filter((p) => p.type === PaymentType.PAYMENT)
      .reduce((acc, p) => acc + Number(p.amount), 0);
    const refunds = payments
      .filter((p) => p.type === PaymentType.REFUND)
      .reduce((acc, p) => acc + Number(p.amount), 0);
    const totalDebt = visits.reduce((acc, v) => acc + Number(v.debtAmount), 0);

    const byMethod: Record<string, number> = {};
    for (const p of payments.filter((x) => x.type === PaymentType.PAYMENT)) {
      byMethod[p.method] = (byMethod[p.method] || 0) + Number(p.amount);
    }

    const serviceMap = new Map<string, { name: string; count: number; revenue: number }>();
    const doctorMap = new Map<
      string,
      { doctorId: string; fullName: string; department: string | null; count: number; revenue: number; commission: number }
    >();

    for (const vs of visitServices) {
      const net = Math.max(0, Number(vs.priceAtTime) - Number(vs.discount));
      const existingSvc = serviceMap.get(vs.serviceId) || { name: vs.service.name, count: 0, revenue: 0 };
      existingSvc.count += 1;
      existingSvc.revenue += net;
      serviceMap.set(vs.serviceId, existingSvc);

      if (vs.assignedDoctor) {
        const doc = doctorMap.get(vs.assignedDoctor.id) || {
          doctorId: vs.assignedDoctor.id,
          fullName: vs.assignedDoctor.fullName,
          department: vs.assignedDoctor.department,
          count: 0,
          revenue: 0,
          commission: 0,
        };
        doc.count += 1;
        doc.revenue += net;
        doc.commission += (net * Number(vs.assignedDoctor.commissionPercent || 0)) / 100;
        doctorMap.set(vs.assignedDoctor.id, doc);
      }
    }

    const topServices = Array.from(serviceMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);
    const doctorKpi = Array.from(doctorMap.values()).sort((a, b) => b.revenue - a.revenue);

    return {
      period: { start, end },
      totalPatients,
      visitCount: visits.length,
      netRevenue: revenue - refunds,
      grossRevenue: revenue,
      refunds,
      totalDebt,
      byMethod,
      topServices,
      doctorKpi,
      recentPayments: payments.slice(0, 20),
      periods: {
        today: todayStats,
        week: weekStats,
        month: monthStats,
        year: yearStats,
      },
    };
  }

  async exportExcel(branchId: string, fromDate?: string, toDate?: string): Promise<Buffer> {
    const stats = await this.getDashboardStats(branchId, fromDate, toDate);
    const wb = XLSX.utils.book_new();

    const summarySheet = XLSX.utils.json_to_sheet([
      {
        "Ko'rsatkich": 'Sof tushum (UZS)',
        Qiymat: stats.netRevenue,
      },
      { "Ko'rsatkich": 'Qaytarilgan (Refund)', Qiymat: stats.refunds },
      { "Ko'rsatkich": 'Umumiy qarz (UZS)', Qiymat: stats.totalDebt },
      { "Ko'rsatkich": 'Tashriflar soni', Qiymat: stats.visitCount },
      { "Ko'rsatkich": 'Jami bemorlar', Qiymat: stats.totalPatients },
    ]);
    XLSX.utils.book_append_sheet(wb, summarySheet, 'Umumiy');

    const doctorSheet = XLSX.utils.json_to_sheet(
      stats.doctorKpi.map((d) => ({
        Shifokor: d.fullName,
        "Bo'lim": d.department || '-',
        'Xizmatlar soni': d.count,
        'Tushum (UZS)': d.revenue,
        'KPI ulushi (UZS)': Math.round(d.commission),
      })),
    );
    XLSX.utils.book_append_sheet(wb, doctorSheet, 'Shifokorlar KPI');

    const servicesSheet = XLSX.utils.json_to_sheet(
      stats.topServices.map((s) => ({
        Xizmat: s.name,
        Soni: s.count,
        'Tushum (UZS)': s.revenue,
      })),
    );
    XLSX.utils.book_append_sheet(wb, servicesSheet, 'Top Xizmatlar');

    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }
}

