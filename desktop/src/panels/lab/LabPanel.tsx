import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FlaskConical, Printer, QrCode, Save, Send } from 'lucide-react';
import { api } from '../../lib/api';

export const LabPanel: React.FC = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [tgQr, setTgQr] = useState<{ qrCodeDataUrl: string; deepLink: string; botUsername: string } | null>(null);
  const [msg, setMsg] = useState('');

  const { data: queue } = useQuery({
    queryKey: ['lab-queue'],
    queryFn: async () => (await api.get('/lab/queue')).data,
  });

  const downloadLabPdf = async (visitId: string, visitNumber?: string) => {
    const res = await api.get(`/pdf/visit/${visitId}?type=lab-report`, { responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `lab-${visitNumber || visitId}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveMut = useMutation({
    mutationFn: async () => {
      const params = selectedOrder.service?.labParameters || [];
      const items = params.map((p: any) => ({
        parameterName: p.name,
        value: values[p.name] || '',
        unit: p.unit,
        refMin: p.refMin !== null ? Number(p.refMin) : undefined,
        refMax: p.refMax !== null ? Number(p.refMax) : undefined,
        refText: p.refText || undefined,
      }));
      return (await api.post('/lab/results', { visitServiceId: selectedOrder.id, items })).data;
    },
    onSuccess: async () => {
      setMsg('Natija saqlandi va PDF fayl yuklab olindi!');
      qc.invalidateQueries({ queryKey: ['lab-queue'] });
      qc.invalidateQueries({ queryKey: ['patient-timeline'] });
      qc.invalidateQueries({ queryKey: ['reception-history'] });
      try {
        await downloadLabPdf(selectedOrder.visitId, selectedOrder.visit?.visitNumber);
      } catch {
        // ignore pdf error if offline
      }
    },
  });

  const fetchTelegramQr = async () => {
    const patientId = selectedOrder?.visit?.patient?.id;
    if (!patientId) return;
    const res = await api.get(`/notifications/telegram-link/${patientId}`);
    setTgQr(res.data);
  };

  const sendToTelegram = async () => {
    if (!selectedOrder?.visitId) return;
    const res = await api.post(`/notifications/visit/${selectedOrder.visitId}/send`);
    if (res.data?.channel === 'TELEGRAM' && res.data?.status === 'SENT') {
      setMsg('Natija va PDF bemorning Telegramiga (@ma11umot_bot) yuborildi!');
    } else {
      setMsg('Bemor hali Telegram botga ulanmagan! Quyidagi QR kodni skaner qilib /start bossin.');
      await fetchTelegramQr();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="font-semibold text-lg mb-4 flex items-center gap-2">
          <FlaskConical className="w-5 h-5 text-sky-600" /> {t('lab.queueTitle')}
        </h2>
        <div className="space-y-2 max-h-[600px] overflow-y-auto">
          {queue?.map((item: any) => (
            <div
              key={item.id}
              onClick={() => {
                setSelectedOrder(item);
                setMsg('');
                setTgQr(null);
                const prefill: Record<string, string> = {};
                item.labResult?.items?.forEach((it: any) => {
                  prefill[it.parameterName] = it.value;
                });
                setValues(prefill);
              }}
              className={`p-3 rounded-lg border cursor-pointer ${
                selectedOrder?.id === item.id
                  ? 'border-sky-500 bg-sky-50'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex justify-between text-xs font-semibold">
                <span>#{item.queueNumber} • {item.visit?.patient?.cardNumber}</span>
                <span>{String(t(`status.${item.queueStatus}`, { defaultValue: item.queueStatus }))}</span>
              </div>
              <div className="font-medium text-sm">{item.visit?.patient?.fullName}</div>
              <div className="text-xs text-slate-500">{item.service?.name}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6">
        {!selectedOrder ? (
          <div className="text-slate-400 text-center py-20">{t('lab.selectTest')}</div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold">
                {selectedOrder.service?.name} — {selectedOrder.visit?.patient?.fullName}
              </h2>
              <button
                onClick={fetchTelegramQr}
                className="flex items-center gap-1.5 px-3 py-1.5 border bg-white rounded-lg text-sm hover:bg-slate-50"
              >
                <QrCode className="w-4 h-4 text-sky-600" /> {t('cashier.botQr')}
              </button>
            </div>

            {msg && (
              <div className="p-3 bg-sky-50 border border-sky-200 text-sky-800 rounded-lg text-sm">
                {msg}
              </div>
            )}

            {tgQr && (
              <div className="p-4 border rounded-xl bg-sky-50 flex items-center gap-4">
                <img src={tgQr.qrCodeDataUrl} alt="Telegram QR" className="w-24 h-24 rounded-lg bg-white p-1 border" />
                <div className="text-xs text-sky-900 space-y-1">
                  <div>Bemor QR kodni skaner qilsin yoki havola orqali <b>/start</b> bossin:</div>
                  <a href={tgQr.deepLink} target="_blank" rel="noreferrer" className="underline font-medium text-sky-700 break-all">
                    {tgQr.deepLink}
                  </a>
                </div>
              </div>
            )}

            <table className="w-full text-sm border rounded-lg overflow-hidden">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-2.5">{t('lab.parameter')}</th>
                  <th className="p-2.5">{t('lab.result')}</th>
                  <th className="p-2.5">{t('lab.unit')}</th>
                  <th className="p-2.5">{t('lab.reference')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {selectedOrder.service?.labParameters?.map((p: any) => (
                  <tr key={p.id}>
                    <td className="p-2.5 font-medium">{p.name}</td>
                    <td className="p-2.5">
                      <input
                        value={values[p.name] || ''}
                        onChange={(e) => setValues({ ...values, [p.name]: e.target.value })}
                        className="w-32 px-2 py-1 border rounded"
                        placeholder={t('lab.valuePlaceholder')}
                      />
                    </td>
                    <td className="p-2.5 text-slate-500">{p.unit || '-'}</td>
                    <td className="p-2.5 text-slate-500">
                      {p.refMin !== null && p.refMax !== null ? `${p.refMin} - ${p.refMax}` : p.refText || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => saveMut.mutate()}
                disabled={saveMut.isPending}
                className="flex items-center gap-2 px-5 py-2.5 bg-sky-600 text-white rounded-lg font-medium hover:bg-sky-700"
              >
                <Save className="w-4 h-4" /> {t('lab.saveResult')} (PDF)
              </button>
              <button
                onClick={() => downloadLabPdf(selectedOrder.visitId, selectedOrder.visit?.visitNumber)}
                className="flex items-center gap-2 px-4 py-2.5 border bg-white rounded-lg hover:bg-slate-50"
              >
                <Printer className="w-4 h-4" /> {t('cashier.labPdf')}
              </button>
              <button
                onClick={sendToTelegram}
                className="flex items-center gap-2 px-5 py-2.5 bg-slate-800 text-white rounded-lg font-medium hover:bg-slate-900"
              >
                <Send className="w-4 h-4" /> {t('common.sendTelegram')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
