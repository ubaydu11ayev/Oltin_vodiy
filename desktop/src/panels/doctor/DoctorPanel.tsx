import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowRightLeft, FileText, History, Pill, Stethoscope } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/useAuthStore';

export const DoctorPanel: React.FC = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [tab, setTab] = useState<'exam' | 'timeline' | 'rx' | 'referral'>('exam');

  const [complaint, setComplaint] = useState('');
  const [examination, setExamination] = useState('');
  const [icdQuery, setIcdQuery] = useState('');
  const [icd10Code, setIcd10Code] = useState('');
  const [icd10Title, setIcd10Title] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [savedConsultationId, setSavedConsultationId] = useState<string | null>(null);

  const [rxItems, setRxItems] = useState([
    { drugName: '', dosage: '', frequency: '2x/day', duration: '7 days' },
  ]);

  const [toDoctorId, setToDoctorId] = useState('');
  const [refReason, setRefReason] = useState('');
  const [msg, setMsg] = useState('');

  const { data: myQueue } = useQuery({
    queryKey: ['doctor-queue', user?.id, user?.role],
    queryFn: async () =>
      (
        await api.get('/visits/queue', {
          params: user?.role === 'DOCTOR' ? { doctorId: user.id } : {},
        })
      ).data,
  });

  const { data: incomingReferrals } = useQuery({
    queryKey: ['incoming-referrals'],
    queryFn: async () => (await api.get('/referrals/incoming')).data,
  });

  const { data: timeline } = useQuery({
    queryKey: ['patient-timeline', selectedItem?.visit?.patient?.id],
    enabled: Boolean(selectedItem?.visit?.patient?.id),
    queryFn: async () =>
      (await api.get(`/consultations/patient/${selectedItem.visit.patient.id}/timeline`)).data,
  });

  const { data: icdCodes } = useQuery({
    queryKey: ['icd10', icdQuery],
    queryFn: async () => (await api.get('/consultations/icd10', { params: { q: icdQuery } })).data,
  });

  const { data: doctors } = useQuery({
    queryKey: ['doctors'],
    queryFn: async () => (await api.get('/users/doctors')).data,
  });

  const saveConsultMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/consultations', {
          visitServiceId: selectedItem.id,
          complaint,
          examination,
          icd10Code,
          icd10Title,
          diagnosis,
          recommendations,
        })
      ).data,
    onSuccess: (data) => {
      setSavedConsultationId(data.id);
      setMsg('OK');
      qc.invalidateQueries({ queryKey: ['doctor-queue'] });
      qc.invalidateQueries({ queryKey: ['patient-timeline'] });
    },
  });

  const saveRxMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/prescriptions', {
          consultationId: savedConsultationId,
          items: rxItems.filter((i) => i.drugName.trim()),
        })
      ).data,
    onSuccess: () => {
      setMsg('OK');
      qc.invalidateQueries({ queryKey: ['patient-timeline'] });
    },
  });

  const sendReferralMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/referrals', {
          visitId: selectedItem.visitId,
          toDoctorId,
          reason: refReason,
        })
      ).data,
    onSuccess: () => {
      setRefReason('');
      setMsg('OK');
      qc.invalidateQueries({ queryKey: ['patient-timeline'] });
    },
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">{t('doctor.myQueue')}</h2>
            <div className="flex gap-1.5 text-xs">
              <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-medium">
                Qabul qilingan: {myQueue?.filter((x: any) => x.queueStatus === 'DONE').length || 0}
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">
                Kutmoqda: {myQueue?.filter((x: any) => x.queueStatus !== 'DONE').length || 0}
              </span>
            </div>
          </div>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {myQueue?.map((item: any) => (
              <div
                key={item.id}
                onClick={() => {
                  setSelectedItem(item);
                  setSavedConsultationId(item.consultation?.id || null);
                  setMsg('');
                }}
                className={`p-3 rounded-lg border cursor-pointer ${
                  selectedItem?.id === item.id
                    ? 'border-sky-500 bg-sky-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-sky-700">
                    #{item.queueNumber} • {item.visit?.patient?.cardNumber}
                  </span>
                  <span>{String(t(`status.${item.queueStatus}`, { defaultValue: item.queueStatus }))}</span>
                </div>
                <div className="font-medium text-sm">{item.visit?.patient?.fullName}</div>
                <div className="text-xs text-slate-500">
                  {item.service?.name} • {item.visit?.visitNumber}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <h2 className="font-semibold mb-3">{t('doctor.incomingReferrals')}</h2>
          <div className="space-y-2 max-h-56 overflow-y-auto text-sm">
            {incomingReferrals?.map((r: any) => (
              <div
                key={r.id}
                onClick={() => {
                  const queueMatch =
                    myQueue?.find((q: any) => q.visitId === r.visitId) ||
                    r.visit?.services?.find((s: any) => s.assignedDoctorId === user?.id) ||
                    r.visit?.services?.[0];
                  if (queueMatch) {
                    setSelectedItem({
                      ...queueMatch,
                      visit: queueMatch.visit || { ...r.visit, patient: r.patient },
                    });
                    setSavedConsultationId(queueMatch.consultation?.id || null);
                    setTab('exam');
                    setMsg('');
                  }
                }}
                className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 cursor-pointer hover:bg-amber-100 transition"
              >
                <div className="font-medium flex justify-between">
                  <span>{r.patient?.fullName}</span>
                  <span className="text-xs text-amber-700">{r.patient?.cardNumber}</span>
                </div>
                <div className="text-xs text-slate-600">
                  {t('doctor.from')}: {r.fromDoctor?.fullName} • {r.reason}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6">
        {!selectedItem ? (
          <div className="text-slate-400 text-center py-24">{t('doctor.selectPatient')}</div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
              <div>
                <h2 className="text-xl font-bold">{selectedItem.visit?.patient?.fullName}</h2>
                <p className="text-xs text-slate-500">
                  {t('doctor.card')}: {selectedItem.visit?.patient?.cardNumber} • {t('doctor.blood')}:{' '}
                  {selectedItem.visit?.patient?.bloodType || '-'} • {t('doctor.allergy')}:{' '}
                  {selectedItem.visit?.patient?.allergies || '-'}
                </p>
              </div>
              <div className="flex gap-1 bg-slate-100 p-1 rounded-lg text-sm">
                <button
                  onClick={() => setTab('exam')}
                  className={`px-3 py-1.5 rounded-md flex items-center gap-1 ${tab === 'exam' ? 'bg-white shadow font-medium' : ''}`}
                >
                  <Stethoscope className="w-4 h-4" /> {t('doctor.tabExam')}
                </button>
                <button
                  onClick={() => setTab('timeline')}
                  className={`px-3 py-1.5 rounded-md flex items-center gap-1 ${tab === 'timeline' ? 'bg-white shadow font-medium' : ''}`}
                >
                  <History className="w-4 h-4" /> {t('doctor.tabTimeline')}
                </button>
                <button
                  onClick={() => setTab('rx')}
                  className={`px-3 py-1.5 rounded-md flex items-center gap-1 ${tab === 'rx' ? 'bg-white shadow font-medium' : ''}`}
                >
                  <Pill className="w-4 h-4" /> {t('doctor.tabRx')}
                </button>
                <button
                  onClick={() => setTab('referral')}
                  className={`px-3 py-1.5 rounded-md flex items-center gap-1 ${tab === 'referral' ? 'bg-white shadow font-medium' : ''}`}
                >
                  <ArrowRightLeft className="w-4 h-4" /> {t('doctor.tabReferral')}
                </button>
              </div>
            </div>

            {msg && (
              <div className="p-2.5 bg-sky-50 border border-sky-200 text-sky-800 rounded-lg text-sm">
                {msg}
              </div>
            )}

            {tab === 'exam' && (
              <div className="space-y-3">
                <textarea
                  placeholder={t('doctor.complaints')}
                  value={complaint}
                  onChange={(e) => setComplaint(e.target.value)}
                  className="w-full p-2.5 border rounded-lg"
                  rows={2}
                />
                <textarea
                  placeholder={t('doctor.examination')}
                  value={examination}
                  onChange={(e) => setExamination(e.target.value)}
                  className="w-full p-2.5 border rounded-lg"
                  rows={2}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <input
                    placeholder={t('doctor.icdSearch')}
                    value={icdQuery}
                    onChange={(e) => setIcdQuery(e.target.value)}
                    className="p-2 border rounded-lg"
                  />
                  <select
                    value={icd10Code}
                    onChange={(e) => {
                      const found = icdCodes?.find((c: any) => c.code === e.target.value);
                      setIcd10Code(e.target.value);
                      setIcd10Title(found?.title || '');
                    }}
                    className="p-2 border rounded-lg"
                  >
                    <option value="">{t('doctor.icdSelect')}</option>
                    {icdCodes?.map((c: any) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.title}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  placeholder={t('doctor.finalDiagnosis')}
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  className="w-full p-2.5 border rounded-lg"
                />
                <textarea
                  placeholder={t('doctor.recommendations')}
                  value={recommendations}
                  onChange={(e) => setRecommendations(e.target.value)}
                  className="w-full p-2.5 border rounded-lg"
                  rows={2}
                />
                <button
                  onClick={() => saveConsultMut.mutate()}
                  className="px-5 py-2.5 bg-sky-600 text-white rounded-lg font-medium hover:bg-sky-700"
                >
                  {t('doctor.saveConsultation')}
                </button>
              </div>
            )}

            {tab === 'timeline' && (
              <div className="space-y-4 max-h-[500px] overflow-y-auto">
                {timeline?.visits?.map((v: any) => (
                  <div key={v.id} className="p-4 border rounded-xl bg-slate-50 space-y-2">
                    <div className="font-semibold text-sm flex justify-between">
                      <span>{t('doctor.visit')}: {v.visitNumber}</span>
                      <span className="text-slate-500">
                        {new Date(v.visitDate).toLocaleDateString('uz-UZ')}
                      </span>
                    </div>
                    {v.consultations?.map((c: any) => (
                      <div key={c.id} className="p-2.5 bg-white rounded border text-sm">
                        <div className="font-medium text-sky-700">
                          <FileText className="w-3.5 h-3.5 inline mr-1" />
                          {c.doctor?.fullName} ({c.doctor?.specialization})
                        </div>
                        <div>{t('cashier.diagnosis')}: {c.icd10Code ? `[${c.icd10Code}] ` : ''}{c.diagnosis}</div>
                      </div>
                    ))}
                    {v.labResults?.map((lr: any) => (
                      <div key={lr.id} className="p-2.5 bg-white rounded border text-sm">
                        <div className="font-medium text-sky-700">{lr.visitService?.service?.name}</div>
                        <div className="grid grid-cols-2 gap-1 mt-1 text-xs">
                          {lr.items?.map((it: any) => (
                            <div key={it.id} className={it.isAbnormal ? 'text-red-600 font-semibold' : ''}>
                              {it.parameterName}: {it.value} {it.unit} ({it.abnormalFlag})
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {tab === 'rx' && (
              <div className="space-y-3">
                {!savedConsultationId && (
                  <div className="text-sm text-amber-700 bg-amber-50 p-3 rounded-lg">
                    {t('doctor.saveConsultFirst')}
                  </div>
                )}
                {rxItems.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-4 gap-2">
                    <input
                      placeholder={t('cashier.drugName')}
                      value={it.drugName}
                      onChange={(e) => {
                        const next = [...rxItems];
                        next[idx].drugName = e.target.value;
                        setRxItems(next);
                      }}
                      className="p-2 border rounded-lg"
                    />
                    <input
                      placeholder={t('cashier.dosage')}
                      value={it.dosage}
                      onChange={(e) => {
                        const next = [...rxItems];
                        next[idx].dosage = e.target.value;
                        setRxItems(next);
                      }}
                      className="p-2 border rounded-lg"
                    />
                    <input
                      placeholder={t('cashier.frequency')}
                      value={it.frequency}
                      onChange={(e) => {
                        const next = [...rxItems];
                        next[idx].frequency = e.target.value;
                        setRxItems(next);
                      }}
                      className="p-2 border rounded-lg"
                    />
                    <input
                      placeholder={t('cashier.duration')}
                      value={it.duration}
                      onChange={(e) => {
                        const next = [...rxItems];
                        next[idx].duration = e.target.value;
                        setRxItems(next);
                      }}
                      className="p-2 border rounded-lg"
                    />
                  </div>
                ))}
                <div className="flex gap-2">
                  <button
                    onClick={() =>
                      setRxItems([...rxItems, { drugName: '', dosage: '', frequency: '2x/day', duration: '7 days' }])
                    }
                    className="px-3 py-2 border rounded-lg text-sm"
                  >
                    {t('doctor.addDrug')}
                  </button>
                  <button
                    disabled={!savedConsultationId}
                    onClick={() => saveRxMut.mutate()}
                    className="px-4 py-2 bg-sky-600 text-white rounded-lg text-sm disabled:opacity-50"
                  >
                    {t('doctor.saveRx')}
                  </button>
                </div>
              </div>
            )}

            {tab === 'referral' && (
              <div className="space-y-3">
                <select
                  value={toDoctorId}
                  onChange={(e) => setToDoctorId(e.target.value)}
                  className="w-full p-2.5 border rounded-lg"
                >
                  <option value="">{t('doctor.selectDoctor')}</option>
                  {doctors
                    ?.filter((d: any) => d.id !== user?.id)
                    .map((d: any) => (
                      <option key={d.id} value={d.id}>
                        {d.fullName} — {d.specialization} ({d.department})
                      </option>
                    ))}
                </select>
                <textarea
                  placeholder={t('doctor.referralReason')}
                  value={refReason}
                  onChange={(e) => setRefReason(e.target.value)}
                  className="w-full p-2.5 border rounded-lg"
                  rows={3}
                />
                <button
                  disabled={!toDoctorId || !refReason}
                  onClick={() => sendReferralMut.mutate()}
                  className="px-5 py-2.5 bg-sky-600 text-white rounded-lg font-medium disabled:opacity-50"
                >
                  {t('doctor.sendReferral')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
