import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CreditCard, Printer, QrCode, Send } from 'lucide-react';
import { api } from '../../lib/api';

export const CashierPanel: React.FC = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [selectedVisitId, setSelectedVisitId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'UNPAID'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'CASH' | 'CARD' | 'TRANSFER' | 'SPLIT'>('CASH');
  const [discount, setDiscount] = useState('0');
  const [tgPhone, setTgPhone] = useState('');
  const [tgQr, setTgQr] = useState<{ qrCodeDataUrl: string; deepLink: string; botUsername: string } | null>(null);
  const [msg, setMsg] = useState('');

  const { data: dashboard } = useQuery({
    queryKey: ['cashier-dashboard'],
    queryFn: async () => (await api.get('/reports/dashboard')).data,
  });

  const { data: visits } = useQuery({
    queryKey: ['visits-cashier'],
    queryFn: async () => (await api.get('/visits', { params: { limit: 100 } })).data,
  });

  const { data: visitDetail } = useQuery({
    queryKey: ['billing-visit', selectedVisitId],
    enabled: Boolean(selectedVisitId),
    queryFn: async () => (await api.get(`/billing/visit/${selectedVisitId}`)).data,
  });

  const payMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/billing/payments', {
          visitId: selectedVisitId,
          idempotencyKey: crypto.randomUUID(),
          amount: Number(amount || visitDetail?.debtAmount || 0),
          method,
          additionalDiscount: Number(discount || 0),
        })
      ).data,
    onSuccess: () => {
      setMsg('OK');
      qc.invalidateQueries({ queryKey: ['billing-visit', selectedVisitId] });
      qc.invalidateQueries({ queryKey: ['visits-cashier'] });
      qc.invalidateQueries({ queryKey: ['cashier-dashboard'] });
    },
    onError: (err: any) => {
      setMsg(err?.response?.data?.message || 'Error');
    },
  });

  const openPdf = async (type: string) => {
    if (!selectedVisitId) return;
    try {
      const res = await api.get(`/pdf/visit/${selectedVisitId}?type=${type}`, {
        responseType: 'blob',
      });
      const blobUrl = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      if ((window as any).electronAPI?.printPdfUrl) {
        await (window as any).electronAPI.printPdfUrl(blobUrl);
      } else {
        window.open(blobUrl, '_blank');
      }
    } catch {
      setMsg('PDF error');
    }
  };

  const fetchTelegramQr = async () => {
    if (!visitDetail?.patientId) return;
    const res = await api.get(`/notifications/telegram-link/${visitDetail.patientId}`);
    setTgQr(res.data);
  };

  const saveTelegramPhone = async () => {
    if (!visitDetail?.patientId || !tgPhone.trim()) return;
    await api.patch(`/notifications/patient/${visitDetail.patientId}/telegram`, {
      telegramPhone: tgPhone.trim(),
    });
    setMsg(`OK: ${tgPhone.trim()}`);
    qc.invalidateQueries({ queryKey: ['billing-visit', selectedVisitId] });
  };

  const sendTelegram = async () => {
    if (!selectedVisitId) return;
    const res = await api.post(`/notifications/visit/${selectedVisitId}/send`);
    if (res.data?.channel === 'TELEGRAM' && res.data?.status === 'SENT') {
      setMsg('OK: Telegram');
    } else if (res.data?.status === 'FAILED') {
      setMsg(res.data?.lastError || 'Telegram error');
    } else {
      setMsg('SMS fallback');
    }
  };

  const filteredVisits = (visits?.items || []).filter((v: any) => {
    if (statusFilter === 'PAID' && v.paymentStatus !== 'PAID') return false;
    if (statusFilter === 'UNPAID' && v.paymentStatus === 'PAID') return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return (
        v.visitNumber?.toLowerCase().includes(q) ||
        v.patient?.fullName?.toLowerCase().includes(q) ||
        v.patient?.cardNumber?.toLowerCase().includes(q) ||
        v.patient?.phone?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Bugungi naqd</div>
          <div className="text-base font-bold text-slate-900 mt-1">
            {Number(dashboard?.periods?.today?.byMethod?.CASH || 0).toLocaleString('uz-UZ')} UZS
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Bugungi karta</div>
          <div className="text-base font-bold text-sky-700 mt-1">
            {Number(dashboard?.periods?.today?.byMethod?.CARD || 0).toLocaleString('uz-UZ')} UZS
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Qaytarilgan (Chiqim)</div>
          <div className="text-base font-bold text-red-600 mt-1">
            {Number(dashboard?.periods?.today?.refunds || 0).toLocaleString('uz-UZ')} UZS
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Haftalik tushum</div>
          <div className="text-base font-bold text-slate-900 mt-1">
            {Number(dashboard?.periods?.week?.netRevenue || 0).toLocaleString('uz-UZ')} UZS
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Oylik / Yillik</div>
          <div className="text-base font-bold text-slate-900 mt-1">
            {Number(dashboard?.periods?.month?.netRevenue || 0).toLocaleString('uz-UZ')} UZS
          </div>
          <div className="text-[11px] text-slate-400">
            Yil: {Number(dashboard?.periods?.year?.netRevenue || 0).toLocaleString('uz-UZ')}
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Umumiy qarz</div>
          <div className="text-base font-bold text-amber-600 mt-1">
            {Number(dashboard?.totalDebt || 0).toLocaleString('uz-UZ')} UZS
          </div>
        </div>
      </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <h2 className="font-semibold text-lg">{t('cashier.visitsTitle')}</h2>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="ID (OV-...), chek (V-...), ism..."
          className="w-full px-3 py-1.5 border rounded-lg text-sm"
        />
        <div className="flex gap-1 text-xs">
          {(['ALL', 'PAID', 'UNPAID'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setStatusFilter(f)}
              className={`px-2.5 py-1 rounded-md border ${
                statusFilter === f ? 'bg-sky-600 text-white border-sky-600' : 'bg-slate-50 text-slate-600'
              }`}
            >
              {f === 'ALL' ? 'Barchasi' : f === 'PAID' ? "To'langan" : "To'lanmagan"}
            </button>
          ))}
        </div>
        <div className="space-y-2 max-h-[540px] overflow-y-auto">
          {filteredVisits.map((v: any) => (
            <div
              key={v.id}
              onClick={() => {
                setSelectedVisitId(v.id);
                setAmount(String(v.debtAmount));
                setTgQr(null);
              }}
              className={`p-3 rounded-lg border cursor-pointer ${
                selectedVisitId === v.id ? 'border-sky-500 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex justify-between text-sm font-semibold">
                <span>{v.visitNumber}</span>
                <span className={v.paymentStatus === 'PAID' ? 'text-sky-600' : 'text-amber-600'}>
                  {String(t(`status.${v.paymentStatus}`, { defaultValue: v.paymentStatus }))}
                </span>
              </div>
              <div className="text-sm">{v.patient?.fullName}</div>
              <div className="text-xs text-slate-500">
                {t('cashier.total')}: {Number(v.totalAmount).toLocaleString('uz-UZ')} | {t('cashier.debt')}:{' '}
                {Number(v.debtAmount).toLocaleString('uz-UZ')} UZS
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6">
        {!visitDetail ? (
          <div className="text-slate-400 text-center py-20">{t('cashier.selectVisit')}</div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
              <div>
                <h2 className="text-xl font-bold">{visitDetail.patient?.fullName}</h2>
                <p className="text-sm text-slate-500">
                  {visitDetail.visitNumber} • {visitDetail.patient?.phone}
                </p>
              </div>
              <div className="text-right">
                <div className="text-sm text-slate-500">{t('cashier.remainingDebt')}</div>
                <div className="text-2xl font-bold text-sky-700">
                  {Number(visitDetail.debtAmount).toLocaleString('uz-UZ')} UZS
                </div>
              </div>
            </div>

            {msg && (
              <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-sm">
                {msg}
              </div>
            )}

            <div>
              <h3 className="font-semibold mb-2">{t('cashier.servicesPerformed')}</h3>
              <table className="w-full text-sm border rounded-lg overflow-hidden">
                <thead className="bg-slate-50 text-left">
                  <tr>
                    <th className="p-2.5">{t('cashier.service')}</th>
                    <th className="p-2.5">{t('cashier.doctor')}</th>
                    <th className="p-2.5 text-right">{t('cashier.price')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {visitDetail.services?.map((vs: any) => (
                    <tr key={vs.id}>
                      <td className="p-2.5">{vs.service?.name}</td>
                      <td className="p-2.5 text-slate-500">{vs.assignedDoctor?.fullName || '-'}</td>
                      <td className="p-2.5 text-right font-medium">
                        {Number(vs.priceAtTime).toLocaleString('uz-UZ')} UZS
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {visitDetail.consultations?.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-semibold">{t('cashier.consultationsTitle')}</h3>
                {visitDetail.consultations.map((c: any) => (
                  <div key={c.id} className="p-3 rounded-lg border bg-sky-50/50 text-sm space-y-1">
                    <div className="font-medium text-sky-800">
                      {c.doctor?.fullName} ({c.doctor?.specialization || t('cashier.doctor')})
                    </div>
                    {c.diagnosis && (
                      <div>
                        <span className="font-medium">{t('cashier.diagnosis')}:</span>{' '}
                        {c.icd10Code ? `[${c.icd10Code}] ` : ''}
                        {c.diagnosis}
                      </div>
                    )}
                    {c.recommendations && (
                      <div className="text-slate-700">
                        <span className="font-medium">{t('cashier.recommendations')}:</span> {c.recommendations}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {visitDetail.prescriptions?.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-semibold">{t('cashier.prescriptionsTitle')}</h3>
                {visitDetail.prescriptions.map((rx: any) => (
                  <div key={rx.id} className="border rounded-lg overflow-hidden text-sm">
                    <div className="bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
                      {t('cashier.doctor')}: {rx.doctor?.fullName}
                    </div>
                    <table className="w-full">
                      <thead className="bg-slate-50/50 text-left text-xs text-slate-500">
                        <tr>
                          <th className="p-2">{t('cashier.drugName')}</th>
                          <th className="p-2">{t('cashier.dosage')}</th>
                          <th className="p-2">{t('cashier.frequency')}</th>
                          <th className="p-2">{t('cashier.duration')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {rx.items?.map((it: any) => (
                          <tr key={it.id}>
                            <td className="p-2 font-medium">{it.drugName}</td>
                            <td className="p-2">{it.dosage}</td>
                            <td className="p-2">{it.frequency}</td>
                            <td className="p-2">{it.duration}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}

            {visitDetail.labResults?.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-semibold">{t('cashier.labResultsTitle')}</h3>
                {visitDetail.labResults.map((lr: any) => (
                  <div key={lr.id} className="p-3 border rounded-lg text-sm">
                    <div className="font-medium text-sky-700 mb-1">{lr.visitService?.service?.name}</div>
                    <div className="grid grid-cols-2 gap-1 text-xs">
                      {lr.items?.map((it: any) => (
                        <div key={it.id} className={it.isAbnormal ? 'text-red-600 font-semibold' : ''}>
                          {it.parameterName}: {it.value} {it.unit} ({it.abnormalFlag})
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="p-4 border rounded-xl bg-sky-50/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium text-sm text-sky-900">
                  {t('cashier.telegramTitle')}{' '}
                  <span className="text-xs px-2 py-0.5 rounded bg-white border ml-1">
                    {visitDetail.patient?.telegramChatId
                      ? `${t('cashier.linked')} (@${visitDetail.patient.telegramUsername || 'Telegram'})`
                      : `${t('cashier.notLinked')} (${visitDetail.patient?.telegramPhone || visitDetail.patient?.phone})`}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder={t('cashier.telegramPhonePlaceholder')}
                  value={tgPhone}
                  onChange={(e) => setTgPhone(e.target.value)}
                  className="flex-1 min-w-[200px] px-3 py-1.5 border rounded-lg bg-white text-sm"
                />
                <button
                  onClick={saveTelegramPhone}
                  className="px-4 py-1.5 bg-slate-800 text-white rounded-lg text-sm hover:bg-slate-900"
                >
                  {t('cashier.savePhone')}
                </button>
                <button
                  onClick={fetchTelegramQr}
                  className="flex items-center gap-1.5 px-3 py-1.5 border bg-white rounded-lg text-sm hover:bg-slate-50"
                >
                  <QrCode className="w-4 h-4" /> {t('cashier.botQr')}
                </button>
              </div>
              {tgQr && (
                <div className="pt-2 flex items-center gap-4">
                  <img src={tgQr.qrCodeDataUrl} alt="Telegram QR" className="w-24 h-24 rounded-lg bg-white p-1 border" />
                  <div className="text-xs text-sky-900 space-y-1">
                    <a href={tgQr.deepLink} target="_blank" rel="noreferrer" className="underline font-medium text-sky-700 break-all">
                      {tgQr.deepLink}
                    </a>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl">
              <div>
                <label className="text-xs text-slate-500">{t('cashier.paymentAmount')}</label>
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">{t('cashier.paymentMethod')}</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as any)}
                  className="w-full px-3 py-2 border rounded-lg bg-white"
                >
                  <option value="CASH">{t('cashier.cash')}</option>
                  <option value="CARD">{t('cashier.card')}</option>
                  <option value="TRANSFER">{t('cashier.transfer')}</option>
                  <option value="SPLIT">{t('cashier.split')}</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500">{t('cashier.discount')}</label>
                <input
                  type="number"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg bg-white"
                />
              </div>
              <div className="md:col-span-3 flex flex-wrap gap-2 pt-2">
                <button
                  onClick={() => payMut.mutate()}
                  disabled={payMut.isPending}
                  className="flex items-center gap-2 px-5 py-2.5 bg-sky-600 text-white rounded-lg font-medium hover:bg-sky-700"
                >
                  <CreditCard className="w-4 h-4" /> {t('cashier.confirmPayment')}
                </button>
                <button
                  onClick={() => openPdf('receipt-80mm')}
                  className="flex items-center gap-2 px-4 py-2.5 border bg-white rounded-lg hover:bg-slate-50"
                >
                  <Printer className="w-4 h-4" /> {t('cashier.receipt80')}
                </button>
                <button
                  onClick={() => openPdf('lab-report')}
                  className="flex items-center gap-2 px-4 py-2.5 border bg-white rounded-lg hover:bg-slate-50"
                >
                  <Printer className="w-4 h-4" /> {t('cashier.labPdf')}
                </button>
                <button
                  onClick={() => openPdf('prescription')}
                  className="flex items-center gap-2 px-4 py-2.5 border bg-white rounded-lg hover:bg-slate-50"
                >
                  <Printer className="w-4 h-4" /> {t('cashier.rxPdf')}
                </button>
                <button
                  onClick={sendTelegram}
                  className="flex items-center gap-2 px-4 py-2.5 bg-sky-600 text-white rounded-lg hover:bg-sky-700"
                >
                  <Send className="w-4 h-4" /> {t('common.sendTelegram')}
                </button>
              </div>
            </div>

            {visitDetail.payments?.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-semibold text-sm">To‘lovlar tarixi (Kirdi-chiqdi)</h3>
                <div className="space-y-1 text-xs">
                  {visitDetail.payments.map((p: any) => (
                    <div key={p.id} className="flex justify-between p-2 rounded bg-slate-50 border">
                      <span>
                        {p.receiptNumber} • {p.method} ({p.type})
                      </span>
                      <span className="font-semibold">
                        {Number(p.amount).toLocaleString('uz-UZ')} UZS
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
    </div>
  );
};
