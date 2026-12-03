import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, Search, UserPlus, ClipboardList } from 'lucide-react';
import { api } from '../../lib/api';

export const ReceptionPanel: React.FC = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<any>(null);
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [feedback, setFeedback] = useState('');

  const [patientForm, setPatientForm] = useState({
    fullName: '',
    phone: '+998',
    gender: 'MALE',
    dateOfBirth: '',
    address: '',
    passportNumber: '',
    bloodType: '',
    allergies: '',
    chronicDiseases: '',
  });

  const { data: patientsData } = useQuery({
    queryKey: ['patients', searchTerm],
    queryFn: async () => (await api.get('/patients', { params: { q: searchTerm, limit: 15 } })).data,
  });

  const { data: services } = useQuery({
    queryKey: ['services'],
    queryFn: async () => (await api.get('/services')).data,
  });

  const { data: queue } = useQuery({
    queryKey: ['queue'],
    queryFn: async () => (await api.get('/visits/queue')).data,
  });

  const { data: patientHistory } = useQuery({
    queryKey: ['reception-history', selectedPatient?.id],
    enabled: Boolean(selectedPatient?.id),
    queryFn: async () => (await api.get(`/consultations/patient/${selectedPatient.id}/timeline`)).data,
  });

  const createPatientMut = useMutation({
    mutationFn: async () => (await api.post('/patients', patientForm)).data,
    onSuccess: (data) => {
      setSelectedPatient(data);
      setShowNewPatient(false);
      setFeedback(data.cardNumber);
      qc.invalidateQueries({ queryKey: ['patients'] });
    },
    onError: (err: any) => {
      setFeedback(err?.response?.data?.message || 'Error');
    },
  });

  const createVisitMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/visits', {
          patientId: selectedPatient.id,
          chiefComplaint,
          services: selectedServices.map((serviceId) => ({ serviceId })),
        })
      ).data,
    onSuccess: (visit) => {
      setSelectedServices([]);
      setChiefComplaint('');
      const tickets = (visit.services || [])
        .map((s: any) => `${s.assignedDoctor?.fullName || s.department}: #${s.queueNumber}`)
        .join(', ');
      setFeedback(
        `${visit.patient?.fullName} (${visit.patient?.cardNumber}) | Chek: ${visit.visitNumber} | Navbat: ${tickets}`,
      );
      qc.invalidateQueries({ queryKey: ['queue'] });
    },
  });

  const toggleService = (id: string) => {
    setSelectedServices((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('reception.searchPlaceholder')}
                className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <button
              onClick={() => setShowNewPatient((v) => !v)}
              className="flex items-center gap-2 px-4 py-2 bg-sky-600 text-white rounded-lg hover:bg-sky-700 font-medium"
            >
              <UserPlus className="w-4 h-4" />
              {t('reception.newPatient')}
            </button>
          </div>

          {feedback && (
            <div className="mb-4 px-3 py-2 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 text-sm">
              {feedback}
            </div>
          )}

          {showNewPatient && (
            <div className="mb-6 p-4 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                placeholder={t('reception.fullName')}
                value={patientForm.fullName}
                onChange={(e) => setPatientForm({ ...patientForm, fullName: e.target.value })}
                className="px-3 py-2 border rounded-lg bg-white"
              />
              <input
                placeholder={t('reception.phone')}
                value={patientForm.phone}
                onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })}
                className="px-3 py-2 border rounded-lg bg-white"
              />
              <select
                value={patientForm.gender}
                onChange={(e) => setPatientForm({ ...patientForm, gender: e.target.value })}
                className="px-3 py-2 border rounded-lg bg-white"
              >
                <option value="MALE">{t('reception.male')}</option>
                <option value="FEMALE">{t('reception.female')}</option>
              </select>
              <input
                type="date"
                value={patientForm.dateOfBirth}
                onChange={(e) => setPatientForm({ ...patientForm, dateOfBirth: e.target.value })}
                className="px-3 py-2 border rounded-lg bg-white"
              />
              <input
                placeholder={t('reception.passport')}
                value={patientForm.passportNumber}
                onChange={(e) => setPatientForm({ ...patientForm, passportNumber: e.target.value })}
                className="px-3 py-2 border rounded-lg bg-white"
              />
              <input
                placeholder={t('reception.bloodType')}
                value={patientForm.bloodType}
                onChange={(e) => setPatientForm({ ...patientForm, bloodType: e.target.value })}
                className="px-3 py-2 border rounded-lg bg-white"
              />
              <input
                placeholder={t('reception.allergies')}
                value={patientForm.allergies}
                onChange={(e) => setPatientForm({ ...patientForm, allergies: e.target.value })}
                className="px-3 py-2 border rounded-lg bg-white"
              />
              <input
                placeholder={t('reception.chronicDiseases')}
                value={patientForm.chronicDiseases}
                onChange={(e) => setPatientForm({ ...patientForm, chronicDiseases: e.target.value })}
                className="px-3 py-2 border rounded-lg bg-white"
              />
              <div className="md:col-span-2 flex justify-end gap-2">
                <button
                  onClick={() => setShowNewPatient(false)}
                  className="px-4 py-2 border rounded-lg bg-white"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={() => createPatientMut.mutate()}
                  className="px-4 py-2 bg-sky-600 text-white rounded-lg"
                >
                  {t('common.save')}
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
            {patientsData?.items?.map((p: any) => (
              <div
                key={p.id}
                onClick={() => setSelectedPatient(p)}
                className={`py-2.5 px-3 flex items-center justify-between cursor-pointer rounded-lg ${
                  selectedPatient?.id === p.id ? 'bg-sky-50 border border-sky-200' : 'hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="font-medium text-slate-900">{p.fullName}</div>
                  <div className="text-xs text-slate-500">
                    {p.cardNumber} • {p.phone} {p.allergies ? `• ${t('doctor.allergy')}: ${p.allergies}` : ''}
                  </div>
                </div>
                <span className="text-xs font-medium text-sky-700 bg-sky-100 px-2 py-0.5 rounded">
                  {t('common.select')}
                </span>
              </div>
            ))}
          </div>
        </div>

        {selectedPatient && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-lg flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-sky-600" />
                {t('reception.createVisit')}: {selectedPatient.fullName} ({selectedPatient.cardNumber})
              </h2>
            </div>

            <input
              placeholder={t('reception.complaintPlaceholder')}
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto">
              {services?.map((svc: any) => {
                const active = selectedServices.includes(svc.id);
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => toggleService(svc.id)}
                    className={`p-3 text-left rounded-lg border transition ${
                      active ? 'border-sky-500 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-medium text-sm">{svc.name}</div>
                    <div className="text-xs text-slate-500">
                      {svc.category?.name} • {Number(svc.price).toLocaleString('uz-UZ')} UZS
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              disabled={selectedServices.length === 0 || createVisitMut.isPending}
              onClick={() => createVisitMut.mutate()}
              className="flex items-center gap-2 px-5 py-2.5 bg-sky-600 text-white rounded-lg font-medium hover:bg-sky-700 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              {t('reception.addToQueue')} ({selectedServices.length} {t('reception.servicesCount')})
            </button>

            {patientHistory?.visits?.length > 0 && (
              <div className="pt-4 border-t space-y-3">
                <h3 className="font-semibold text-sm text-slate-800">
                  Oldingi tashriflar, muolaja qog‘ozlari va navbat raqamlari ({selectedPatient.cardNumber})
                </h3>
                <div className="space-y-3 max-h-80 overflow-y-auto">
                  {patientHistory.visits.map((v: any) => (
                    <div key={v.id} className="p-3 rounded-xl bg-slate-50 border space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                        <span>
                          {v.visitNumber} • {new Date(v.visitDate).toLocaleDateString('uz-UZ')}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border text-sky-700">
                          {String(t(`status.${v.paymentStatus}`, { defaultValue: v.paymentStatus }))} ({Number(v.totalAmount).toLocaleString('uz-UZ')} UZS)
                        </span>
                      </div>

                      {v.services?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {v.services.map((s: any) => (
                            <span key={s.id} className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                              Navbat #{s.queueNumber}: {s.service?.name} ({s.assignedDoctor?.fullName || s.department})
                            </span>
                          ))}
                        </div>
                      )}

                      {v.consultations?.map((c: any) => (
                        <div key={c.id} className="p-2 rounded bg-white border space-y-0.5">
                          <div className="font-medium text-sky-800">
                            {c.doctor?.fullName}: {c.icd10Code ? `[${c.icd10Code}] ` : ''}{c.diagnosis || '-'}
                          </div>
                          {c.recommendations && (
                            <div className="text-slate-600">Tavsiya: {c.recommendations}</div>
                          )}
                          {c.prescriptions?.map((rx: any) => (
                            <div key={rx.id} className="pt-1 mt-1 border-t">
                              <div className="font-medium text-slate-700">Muolaja qog‘ozi (Retsept):</div>
                              {rx.items?.map((it: any) => (
                                <div key={it.id} className="text-slate-600">
                                  • {it.drugName} ({it.dosage}) — {it.frequency}, {it.duration}
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      ))}

                      {v.labResults?.map((lr: any) => (
                        <div key={lr.id} className="p-2 rounded bg-white border">
                          <div className="font-medium text-sky-700">{lr.visitService?.service?.name}</div>
                          {lr.items?.map((it: any) => (
                            <div key={it.id} className={it.isAbnormal ? 'text-red-600 font-semibold' : 'text-slate-600'}>
                              {it.parameterName}: {it.value} {it.unit} ({it.abnormalFlag})
                            </div>
                          ))}
                        </div>
                      ))}

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(['visit-summary', 'prescription', 'lab-report'] as const).map((docType) => (
                          <button
                            key={docType}
                            type="button"
                            onClick={async () => {
                              const res = await api.get(`/pdf/visit/${v.id}?type=${docType}`, { responseType: 'blob' });
                              const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
                              window.open(url, '_blank');
                            }}
                            className="px-2.5 py-1 bg-white border rounded hover:bg-slate-100 text-[11px] font-medium"
                          >
                            {docType === 'visit-summary'
                              ? 'Umumiy xulosa PDF'
                              : docType === 'prescription'
                                ? 'Muolaja qog‘ozi PDF'
                                : 'Tahlil PDF'}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="font-semibold text-lg mb-4">{t('reception.todayQueue')}</h2>
        <div className="space-y-2 max-h-[600px] overflow-y-auto">
          {queue?.map((item: any) => (
            <div key={item.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sky-700">
                  #{item.queueNumber} • {item.visit?.patient?.cardNumber}
                </span>
                <span className="text-xs px-2 py-0.5 rounded bg-white border font-medium">
                  {String(t(`status.${item.queueStatus}`, { defaultValue: item.queueStatus }))}
                </span>
              </div>
              <div className="font-medium text-sm mt-1">{item.visit?.patient?.fullName}</div>
              <div className="text-xs text-slate-500">
                {item.service?.name} • {item.assignedDoctor?.fullName || item.department}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Chek: {item.visit?.visitNumber}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
