import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BookOpen, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { api } from '../../lib/api';

export const JournalPanel: React.FC = () => {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data: rows = [] } = useQuery({
    queryKey: ['journal', q],
    queryFn: async () => (await api.get('/visits/journal', { params: { q } })).data,
  });

  const openPdf = async (visitId: string, type: string) => {
    const res = await api.get(`/pdf/visit/${visitId}?type=${type}`, { responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    window.open(url, '_blank');
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-lg flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-sky-600" />
          {t('nav.journal')} ({rows.length})
        </h2>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('reception.searchPlaceholder')}
            className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
      </div>

      <div className="overflow-x-auto border rounded-xl">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="p-2.5">ID / Sana</th>
              <th className="p-2.5">Bemor / Tel</th>
              <th className="p-2.5">Chek</th>
              <th className="p-2.5">Navbat & Xizmat</th>
              <th className="p-2.5">Tashxis / Holat</th>
              <th className="p-2.5 text-right">Summa</th>
              <th className="p-2.5 w-8"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((v: any) => {
              const isOpen = expandedId === v.id;
              return (
                <React.Fragment key={v.id}>
                  <tr
                    onClick={() => setExpandedId(isOpen ? null : v.id)}
                    className="hover:bg-sky-50/50 cursor-pointer transition"
                  >
                    <td className="p-2.5 whitespace-nowrap">
                      <div className="font-bold text-sky-700">{v.patient?.cardNumber}</div>
                      <div className="text-slate-400">
                        {new Date(v.visitDate).toLocaleDateString('uz-UZ')}
                      </div>
                    </td>
                    <td className="p-2.5">
                      <div className="font-medium text-slate-900">{v.patient?.fullName}</div>
                      <div className="text-slate-500">{v.patient?.phone}</div>
                    </td>
                    <td className="p-2.5 whitespace-nowrap font-mono text-slate-700">
                      {v.visitNumber}
                    </td>
                    <td className="p-2.5">
                      <div className="flex flex-wrap gap-1">
                        {v.services?.map((s: any) => (
                          <span
                            key={s.id}
                            className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200"
                          >
                            #{s.queueNumber} {s.service?.name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="p-2.5">
                      <div className="text-slate-800 truncate max-w-[200px]">
                        {v.consultations?.[0]?.diagnosis || v.chiefComplaint || '-'}
                      </div>
                      <span className="text-[11px] text-slate-500">
                        {String(t(`status.${v.paymentStatus}`, { defaultValue: v.paymentStatus }))}
                      </span>
                    </td>
                    <td className="p-2.5 text-right whitespace-nowrap font-semibold">
                      {Number(v.totalAmount).toLocaleString('uz-UZ')} UZS
                    </td>
                    <td className="p-2.5 text-slate-400">
                      {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-slate-50/80">
                      <td colSpan={7} className="p-3 space-y-2">
                        <div className="flex flex-wrap gap-4 text-slate-600">
                          <span><b>Qon:</b> {v.patient?.bloodType || '-'}</span>
                          <span><b>Allergiya:</b> {v.patient?.allergies || "Yo'q"}</span>
                          <span><b>Surunkali:</b> {v.patient?.chronicDiseases || "Yo'q"}</span>
                          <span><b>To‘langan:</b> {Number(v.paidAmount).toLocaleString('uz-UZ')} UZS</span>
                          <span><b>Qarz:</b> {Number(v.debtAmount).toLocaleString('uz-UZ')} UZS</span>
                        </div>
                        {v.consultations?.map((c: any) => (
                          <div key={c.id} className="p-2 bg-white rounded border">
                            <b>{c.doctor?.fullName}:</b> {c.icd10Code ? `[${c.icd10Code}] ` : ''}{c.diagnosis || '-'}
                            {c.recommendations && <div className="text-slate-600">Tavsiya: {c.recommendations}</div>}
                          </div>
                        ))}
                        {v.prescriptions?.flatMap((rx: any) => rx.items || []).length > 0 && (
                          <div className="p-2 bg-white rounded border">
                            <b>Dorilar:</b>{' '}
                            {v.prescriptions
                              .flatMap((rx: any) => rx.items || [])
                              .map((it: any) => `${it.drugName} (${it.dosage}, ${it.frequency})`)
                              .join(' • ')}
                          </div>
                        )}
                        {v.labResults?.length > 0 && (
                          <div className="p-2 bg-white rounded border">
                            <b>Tahlillar:</b>{' '}
                            {v.labResults
                              .flatMap((lr: any) => lr.items || [])
                              .map((it: any) => `${it.parameterName}: ${it.value} ${it.unit || ''} (${it.abnormalFlag})`)
                              .join(' • ')}
                          </div>
                        )}
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={(e) => { e.stopPropagation(); openPdf(v.id, 'visit-summary'); }}
                            className="px-2.5 py-1 bg-white border rounded hover:bg-slate-100 font-medium"
                          >
                            Umumiy xulosa PDF
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); openPdf(v.id, 'prescription'); }}
                            className="px-2.5 py-1 bg-white border rounded hover:bg-slate-100 font-medium"
                          >
                            Muolaja qog‘ozi PDF
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); openPdf(v.id, 'lab-report'); }}
                            className="px-2.5 py-1 bg-white border rounded hover:bg-slate-100 font-medium"
                          >
                            Tahlil PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

