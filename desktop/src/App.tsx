import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  BarChart3,
  BookOpen,
  CreditCard,
  FlaskConical,
  LogOut,
  Stethoscope,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { connectRealtime, disconnectRealtime } from './lib/socket';
import { flushOfflineQueue } from './lib/api';
import { AdminPanel } from './panels/admin/AdminPanel';
import { LoginPanel } from './panels/auth/LoginPanel';
import { CashierPanel } from './panels/cashier/CashierPanel';
import { DoctorPanel } from './panels/doctor/DoctorPanel';
import { JournalPanel } from './panels/journal/JournalPanel';
import { LabPanel } from './panels/lab/LabPanel';
import { ReceptionPanel } from './panels/reception/ReceptionPanel';
import { Role, useAuthStore } from './stores/useAuthStore';
import { useConnectionStore } from './stores/useConnectionStore';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 2, staleTime: 10000 } },
});

type TabKey = 'reception' | 'cashier' | 'doctor' | 'lab' | 'journal' | 'admin';

function defaultTabForRole(role: Role): TabKey {
  switch (role) {
    case 'DOCTOR':
      return 'doctor';
    case 'LAB_TECH':
      return 'lab';
    case 'CASHIER':
      return 'cashier';
    case 'SUPER_ADMIN':
      return 'admin';
    default:
      return 'reception';
  }
}

const WorkspaceShell: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuthStore();
  const { isOnline, wsConnected, offlineQueue } = useConnectionStore();
  const [activeTab, setActiveTab] = useState<TabKey>(() =>
    user ? defaultTabForRole(user.role) : 'reception',
  );

  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  useEffect(() => {
    if (!user) return;
    setActiveTab(defaultTabForRole(user.role));
    const socket = connectRealtime({
      branchId: user.branch?.id,
      doctorId: user.role === 'DOCTOR' ? user.id : undefined,
      department: user.department,
    });
    socket.on('queue:updated', () => queryClient.invalidateQueries({ queryKey: ['queue'] }));
    socket.on('lab:result_ready', () => {
      queryClient.invalidateQueries({ queryKey: ['lab-queue'] });
      queryClient.invalidateQueries({ queryKey: ['patient-timeline'] });
      queryClient.invalidateQueries({ queryKey: ['reception-history'] });
      queryClient.invalidateQueries({ queryKey: ['billing-visit'] });
    });
    socket.on('referral:created', () => queryClient.invalidateQueries({ queryKey: ['incoming-referrals'] }));
    return () => disconnectRealtime();
  }, [user]);

  useEffect(() => {
    if (isOnline && offlineQueue.length > 0) {
      flushOfflineQueue();
    }
  }, [isOnline, offlineQueue.length]);

  if (!user) return <LoginPanel />;

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode; roles: Role[] }> = [
    { key: 'reception', label: t('nav.reception'), icon: <Users className="w-4 h-4" />, roles: ['SUPER_ADMIN', 'RECEPTIONIST'] },
    { key: 'cashier', label: t('nav.cashier'), icon: <CreditCard className="w-4 h-4" />, roles: ['CASHIER'] },
    { key: 'doctor', label: t('nav.doctor'), icon: <Stethoscope className="w-4 h-4" />, roles: ['DOCTOR'] },
    { key: 'lab', label: t('nav.lab'), icon: <FlaskConical className="w-4 h-4" />, roles: ['LAB_TECH'] },
    { key: 'journal', label: t('nav.journal'), icon: <BookOpen className="w-4 h-4" />, roles: ['SUPER_ADMIN', 'RECEPTIONIST', 'CASHIER', 'DOCTOR'] },
    { key: 'admin', label: t('nav.admin'), icon: <BarChart3 className="w-4 h-4" />, roles: ['SUPER_ADMIN'] },
  ];

  const allowedTabs = tabs.filter((tb) => tb.roles.includes(user.role));

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 font-bold text-sky-700 text-lg">
            <Activity className="w-5 h-5" />
            Oltin Vodiy
          </div>
          <nav className="flex items-center gap-1">
            {allowedTabs.map((tb) => (
              <button
                key={tb.key}
                onClick={() => setActiveTab(tb.key)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                  activeTab === tb.key
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tb.icon}
                {tb.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3 text-sm">
          <span
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
              isOnline && wsConnected
                ? 'bg-sky-50 text-sky-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {isOnline ? t('app.online') : t('app.offline')}
            {offlineQueue.length > 0 ? ` (${offlineQueue.length})` : ''}
          </span>

          <select
            value={i18n.language}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
            className="border rounded-lg px-2 py-1 text-xs bg-white"
          >
            <option value="uz">UZ</option>
            <option value="ru">RU</option>
            <option value="en">EN</option>
          </select>

          <div className="text-right">
            <div className="font-medium text-slate-900">{user.fullName}</div>
            <div className="text-xs text-slate-500">{user.role}</div>
          </div>

          <button
            onClick={logout}
            className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
            title={t('app.logout')}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="flex-1 p-6 max-w-[1600px] w-full mx-auto">
        {activeTab === 'reception' && <ReceptionPanel />}
        {activeTab === 'cashier' && <CashierPanel />}
        {activeTab === 'doctor' && <DoctorPanel />}
        {activeTab === 'lab' && <LabPanel />}
        {activeTab === 'journal' && <JournalPanel />}
        {activeTab === 'admin' && <AdminPanel />}
      </main>
    </div>
  );
};

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WorkspaceShell />
    </QueryClientProvider>
  );
}

export default App;

