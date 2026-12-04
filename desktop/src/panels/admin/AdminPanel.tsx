import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Download, TrendingUp, Users, Wallet, AlertCircle, UserPlus, Trash2, Eye, EyeOff, KeyRound } from 'lucide-react';
import { api } from '../../lib/api';

export const AdminPanel: React.FC = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [msg, setMsg] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [editingPwdUserId, setEditingPwdUserId] = useState<string | null>(null);
  const [newUserPwd, setNewUserPwd] = useState('');
  const [showEditPwd, setShowEditPwd] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    password: '',
    role: 'DOCTOR',
    department: '',
    specialization: '',
    roomNumber: '',
    commissionPercent: '30',
  });

  const { data: stats } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: async () => (await api.get('/reports/dashboard')).data,
  });

  const { data: audit } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () => (await api.get('/audit', { params: { limit: 15 } })).data,
  });

  const { data: branches } = useQuery({
    queryKey: ['branches'],
    queryFn: async () => (await api.get('/users/branches')).data,
  });

  const { data: staff } = useQuery({
    queryKey: ['staff-list'],
    queryFn: async () => (await api.get('/users')).data,
  });

  const addStaffMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/users', {
          branchId: branches?.[0]?.id || 'branch-main',
          fullName: form.fullName.trim(),
          username: form.username.trim(),
          password: form.password,
          role: form.role,
          department: form.department.trim() || undefined,
          specialization: form.specialization.trim() || undefined,
          roomNumber: form.roomNumber.trim() || undefined,
          commissionPercent: Number(form.commissionPercent || 0),
        })
      ).data,
    onSuccess: (created) => {
      setMsg(`Qo'shildi: ${created.fullName} (${created.username})`);
      setForm({
        fullName: '',
        username: '',
        password: '',
        role: 'DOCTOR',
        department: '',
        specialization: '',
        roomNumber: '',
        commissionPercent: '30',
      });
      qc.invalidateQueries({ queryKey: ['staff-list'] });
      qc.invalidateQueries({ queryKey: ['doctors'] });
    },
    onError: (err: any) => {
      setMsg(err?.response?.data?.message || 'Xatolik yuz berdi');
    },
  });

  const removeStaffMut = useMutation({
    mutationFn: async (id: string) => (await api.patch(`/users/${id}`, { isActive: false })).data,
    onSuccess: () => {
      setMsg("Xodim faolsizlantirildi (ro'yxatdan olib tashlandi)");
      qc.invalidateQueries({ queryKey: ['staff-list'] });
      qc.invalidateQueries({ queryKey: ['doctors'] });
    },
  });

  const changePwdMut = useMutation({
    mutationFn: async ({ id, password }: { id: string; password: string }) =>
      (await api.patch(`/users/${id}`, { password })).data,
    onSuccess: (updated) => {
      setMsg(`${updated.fullName} paroli muvaffaqiyatli yangilandi`);
      setEditingPwdUserId(null);
      setNewUserPwd('');
      setShowEditPwd(false);
    },
    onError: (err: any) => {
      setMsg(err?.response?.data?.message || "Parolni o'zgartirishda xatolik");
    },
  });

  const downloadExcel = async () => {
    const res = await api.get('/reports/export/excel', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clinic-report.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeStaff = (staff || []).filter((u: any) => u.isActive);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">{t('admin.title')}</h2>
        <button
          onClick={downloadExcel}
          className="flex items-center gap-2 px-4 py-2 bg-sky-600 text-white rounded-lg hover:bg-sky-700"
        >
          <Download className="w-4 h-4" /> {t('admin.exportExcel')}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-sm">
            <span>{t('admin.todayRevenue')}</span>
            <Wallet className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-bold mt-2">
            {Number(stats?.periods?.today?.netRevenue || stats?.netRevenue || 0).toLocaleString('uz-UZ')} UZS
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Haftalik: {Number(stats?.periods?.week?.netRevenue || 0).toLocaleString('uz-UZ')} UZS
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-sm">
            <span>Oylik / Yillik tushum</span>
            <TrendingUp className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-bold mt-2">
            {Number(stats?.periods?.month?.netRevenue || 0).toLocaleString('uz-UZ')} UZS
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Yillik: {Number(stats?.periods?.year?.netRevenue || 0).toLocaleString('uz-UZ')} UZS
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-sm">
            <span>{t('admin.visitCount')} / {t('admin.totalPatients')}</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold mt-2">
            {stats?.visitCount || 0} / {stats?.totalPatients || 0}
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-sm">
            <span>{t('admin.totalDebt')}</span>
            <AlertCircle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold mt-2 text-amber-700">
            {Number(stats?.totalDebt || 0).toLocaleString('uz-UZ')} UZS
          </div>
        </div>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-sky-600" />
            Shifokor va Xodimlarni boshqarish (Qo‘shish / Ayirish)
          </h3>
        </div>

        {msg && (
          <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-sm">
            {msg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 bg-slate-50 p-3.5 rounded-xl border">
          <input
            placeholder="F.I.Sh (masalan: Dr. Aziz Karimov) *"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            className="px-3 py-2 border rounded-lg bg-white text-sm"
          />
          <input
            placeholder="Login (masalan: dr.aziz) *"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            className="px-3 py-2 border rounded-lg bg-white text-sm"
          />
          <div className="relative">
            <input
              type={showNewPwd ? 'text' : 'password'}
              placeholder="Parol (kamida 6 belgi) *"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full pl-3 pr-9 py-2 border rounded-lg bg-white text-sm"
            />
            <button
              type="button"
              onClick={() => setShowNewPwd((v) => !v)}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
              title="Parolni ko'rsatish / yashirish"
            >
              {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <select
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
            className="px-3 py-2 border rounded-lg bg-white text-sm"
          >
            <option value="DOCTOR">Shifokor (DOCTOR)</option>
            <option value="RECEPTIONIST">Qabulxona (RECEPTIONIST)</option>
            <option value="CASHIER">Kassir (CASHIER)</option>
            <option value="LAB_TECH">Laborant (LAB_TECH)</option>
          </select>
          <input
            placeholder="Mutaxassislik (Nevropatolog...)"
            value={form.specialization}
            onChange={(e) => setForm({ ...form, specialization: e.target.value })}
            className="px-3 py-2 border rounded-lg bg-white text-sm"
          />
          <input
            placeholder="Bo'lim (Nevrologiya...)"
            value={form.department}
            onChange={(e) => setForm({ ...form, department: e.target.value })}
            className="px-3 py-2 border rounded-lg bg-white text-sm"
          />
          <input
            placeholder="Xona raqami (105)"
            value={form.roomNumber}
            onChange={(e) => setForm({ ...form, roomNumber: e.target.value })}
            className="px-3 py-2 border rounded-lg bg-white text-sm"
          />
          <div className="flex gap-2">
            <input
              type="number"
              placeholder="KPI %"
              value={form.commissionPercent}
              onChange={(e) => setForm({ ...form, commissionPercent: e.target.value })}
              className="w-24 px-3 py-2 border rounded-lg bg-white text-sm"
            />
            <button
              disabled={!form.fullName || !form.username || form.password.length < 6 || addStaffMut.isPending}
              onClick={() => addStaffMut.mutate()}
              className="flex-1 px-4 py-2 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 disabled:opacity-50"
            >
              Qo‘shish
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-2.5">F.I.Sh</th>
                <th className="p-2.5">Login</th>
                <th className="p-2.5">Rol</th>
                <th className="p-2.5">Bo‘lim / Mutaxassislik</th>
                <th className="p-2.5">Xona</th>
                <th className="p-2.5 text-right">Amal</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {activeStaff.map((u: any) => (
                <tr key={u.id}>
                  <td className="p-2.5 font-medium">{u.fullName}</td>
                  <td className="p-2.5 text-slate-500">{u.username}</td>
                  <td className="p-2.5">
                    <span className="text-xs px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-medium">
                      {u.role}
                    </span>
                  </td>
                  <td className="p-2.5 text-slate-600">
                    {u.department || '-'} {u.specialization ? `(${u.specialization})` : ''}
                  </td>
                  <td className="p-2.5">{u.roomNumber || '-'}</td>
                  <td className="p-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5 justify-end">
                      {editingPwdUserId === u.id ? (
                        <div className="inline-flex items-center gap-1">
                          <div className="relative">
                            <input
                              type={showEditPwd ? 'text' : 'password'}
                              placeholder="Yangi parol..."
                              value={newUserPwd}
                              onChange={(e) => setNewUserPwd(e.target.value)}
                              className="w-36 pl-2 pr-7 py-1 border rounded text-xs bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => setShowEditPwd((v) => !v)}
                              className="absolute right-1.5 top-1.5 text-slate-400 hover:text-slate-700"
                            >
                              {showEditPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                          <button
                            disabled={newUserPwd.length < 6 || changePwdMut.isPending}
                            onClick={() => changePwdMut.mutate({ id: u.id, password: newUserPwd })}
                            className="px-2 py-1 text-xs bg-sky-600 text-white rounded hover:bg-sky-700 disabled:opacity-50"
                          >
                            Saqlash
                          </button>
                          <button
                            onClick={() => { setEditingPwdUserId(null); setNewUserPwd(''); }}
                            className="px-2 py-1 text-xs border rounded bg-white"
                          >
                            Bekor
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => { setEditingPwdUserId(u.id); setNewUserPwd(''); setShowEditPwd(false); }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-sky-700 hover:bg-sky-50 border border-sky-200 rounded-lg"
                        >
                          <KeyRound className="w-3.5 h-3.5" /> Parol
                        </button>
                      )}
                      {u.role !== 'SUPER_ADMIN' && (
                        <button
                          onClick={() => removeStaffMut.mutate(u.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50 border border-red-200 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Ayirish
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <h3 className="font-semibold mb-3">{t('admin.doctorKpi')}</h3>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-2">{t('admin.doctor')}</th>
                <th className="p-2">{t('admin.count')}</th>
                <th className="p-2 text-right">{t('admin.revenue')}</th>
                <th className="p-2 text-right">{t('admin.kpiShare')}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {stats?.doctorKpi?.map((d: any) => (
                <tr key={d.doctorId}>
                  <td className="p-2 font-medium">{d.fullName}</td>
                  <td className="p-2">{d.count}</td>
                  <td className="p-2 text-right">{Number(d.revenue).toLocaleString('uz-UZ')}</td>
                  <td className="p-2 text-right text-sky-700 font-semibold">
                    {Math.round(d.commission).toLocaleString('uz-UZ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <h3 className="font-semibold mb-3">{t('admin.recentAudit')}</h3>
          <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
            {audit?.items?.map((a: any) => (
              <div key={a.id} className="p-2 rounded bg-slate-50 border flex justify-between">
                <div>
                  <span className="font-semibold">{a.action}</span> • {a.entityType}
                  <div className="text-slate-500">{a.user?.fullName || t('admin.system')}</div>
                </div>
                <span className="text-slate-400">
                  {new Date(a.createdAt).toLocaleTimeString('uz-UZ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
