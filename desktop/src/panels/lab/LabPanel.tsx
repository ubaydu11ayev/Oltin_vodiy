import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FlaskConical, Save, Send } from 'lucide-react';
import { api } from '../../lib/api';

export const LabPanel: React.FC = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');

  const { data: queue } = useQuery({
    queryKey: ['lab-queue'],
    queryFn: async () => (await api.get('/lab/queue')).data,
  });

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
    onSuccess: () => {
      setMsg('OK');
      qc.invalidateQueries({ queryKey: ['lab-queue'] });
    },
  });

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
            <h2 className="text-xl font-bold">
              {selectedOrder.service?.name} — {selectedOrder.visit?.patient?.fullName}
            </h2>
            {msg && (
              <div className="p-3 bg-sky-50 border border-sky-200 text-sky-800 rounded-lg text-sm">
                {msg}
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
                className="flex items-center gap-2 px-5 py-2.5 bg-sky-600 text-white rounded-lg font-medium hover:bg-sky-700"
              >
                <Save className="w-4 h-4" /> {t('lab.saveResult')}
              </button>
              <button
                onClick={async () => {
                  await api.post(`/notifications/visit/${selectedOrder.visitId}/send`);
                  setMsg('Natija bemorning Telegram/SMS ga yuborildi!');
                }}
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
