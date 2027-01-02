import React from 'react';
import { 
  HeartPulse, Shield, BarChart3, ClipboardList, 
  Settings, LogOut, LogIn, ExternalLink, ArrowLeft, 
  Calendar, CheckCircle2, Building2, User as UserIcon
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';

interface Props {
  activeTab: 'dashboard' | 'workspace' | 'opd-profile' | 'leaderboard' | 'admin' | 'login';
  setActiveTab: (tab: 'dashboard' | 'workspace' | 'opd-profile' | 'leaderboard' | 'admin' | 'login') => void;
  selectedTahun: number;
  setSelectedTahun: (tahun: number) => void;
  availableYears: number[];
  onExitToSamp?: () => void;
  children: React.ReactNode;
}

export const KksLayout: React.FC<Props> = ({
  activeTab,
  setActiveTab,
  selectedTahun,
  setSelectedTahun,
  availableYears,
  onExitToSamp,
  children
}) => {
  const { user, isAuthenticated, logout } = useAuth();

  const isSuperadmin = user?.tipe_user_id === 1 || user?.instansi_id === 2; // Admin SAMP atau Bapperida

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      {/* TOP HEADER - STICKY BAR */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/80 transition-all">
        <div className="w-full px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            
            {/* BRAND LOGO + BACK TO SAMP */}
            <div className="flex items-center gap-3 shrink-0">
              {isAuthenticated && user && onExitToSamp && isSuperadmin && (
                <button
                  onClick={onExitToSamp}
                  title="Kembali ke Dashboard Utama SAMP"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold transition-colors shrink-0 whitespace-nowrap cursor-pointer border border-slate-200/80"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Dashboard Utama</span>
                </button>
              )}

              <div className={`flex items-center gap-3 cursor-pointer shrink-0 ${isAuthenticated && user && onExitToSamp && isSuperadmin ? 'pl-3 border-l border-slate-200' : ''}`} onClick={() => setActiveTab('dashboard')}>
                <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-xs shrink-0">
                  <HeartPulse className="w-5 h-5" />
                </div>
                <div className="flex flex-col justify-center">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[15px] tracking-tight text-slate-900 whitespace-nowrap">
                      Kabupaten Sehat
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 whitespace-nowrap">
                      KKS {selectedTahun === 2026 ? 2027 : selectedTahun}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium whitespace-nowrap leading-tight">
                    Sistem Evaluasi Mandiri 9 Tatanan & Kelembagaan
                  </p>
                </div>
              </div>
            </div>

            {/* NAVIGATION TABS (DESKTOP WIDE >= 2XL) */}
            <nav className="hidden 2xl:flex items-center gap-1 shrink-0">
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`px-3.5 py-2 rounded-xl text-[13px] transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  activeTab === 'dashboard'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-semibold border border-transparent'
                }`}
              >
                <BarChart3 className={`w-4 h-4 shrink-0 ${activeTab === 'dashboard' ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span>Dashboard</span>
              </button>

              <button
                onClick={() => setActiveTab('workspace')}
                className={`px-3.5 py-2 rounded-xl text-[13px] transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  activeTab === 'workspace'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-semibold border border-transparent'
                }`}
              >
                <ClipboardList className={`w-4 h-4 shrink-0 ${activeTab === 'workspace' ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span>Instrumen & Pengisian</span>
              </button>

              {isAuthenticated && user && (
                <button
                  onClick={() => setActiveTab('opd-profile')}
                  className={`px-3.5 py-2 rounded-xl text-[13px] transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                    activeTab === 'opd-profile'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-semibold border border-transparent'
                  }`}
                >
                  <UserIcon className={`w-4 h-4 shrink-0 ${activeTab === 'opd-profile' ? 'text-emerald-600' : 'text-slate-400'}`} />
                  <span>Profil Dinas</span>
                </button>
              )}

              {isAuthenticated && isSuperadmin && (
                <button
                  onClick={() => setActiveTab('leaderboard')}
                  className={`px-3.5 py-2 rounded-xl text-[13px] transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                    activeTab === 'leaderboard'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-semibold border border-transparent'
                  }`}
                >
                  <Building2 className={`w-4 h-4 shrink-0 ${activeTab === 'leaderboard' ? 'text-emerald-600' : 'text-slate-400'}`} />
                  <span>Kinerja Upload OPD</span>
                </button>
              )}

              {isSuperadmin && (
                <button
                  onClick={() => setActiveTab('admin')}
                  className={`px-3.5 py-2 rounded-xl text-[13px] transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                    activeTab === 'admin'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-semibold border border-transparent'
                  }`}
                >
                  <Settings className={`w-4 h-4 shrink-0 ${activeTab === 'admin' ? 'text-emerald-600' : 'text-slate-400'}`} />
                  <span>Pengaturan Master</span>
                </button>
              )}
            </nav>

            {/* RIGHT CONTROLS: AUTH */}
            <div className="flex items-center gap-3 shrink-0">
              {/* User / Login Button */}
              {isAuthenticated && user ? (
                <div className="flex items-center gap-3 shrink-0">
                  <div className="hidden lg:flex flex-col justify-center text-right leading-tight max-w-[210px]">
                    <span className="text-[13px] font-bold text-slate-800 truncate" title={user.nama_lengkap || user.username}>
                      {user.nama_lengkap || user.username}
                    </span>
                    <span className="text-[10.5px] font-bold uppercase tracking-wide text-emerald-600 truncate">
                      {user.instansi_singkatan || user.instansi_nama || 'Bapperida'}
                    </span>
                  </div>

                  <button
                    onClick={() => {
                      localStorage.removeItem('kks_admin_expanded_tatanan');
                      localStorage.removeItem('kks_opd_profile_expanded_tatanan');
                      logout();
                      setActiveTab('dashboard');
                    }}
                    title="Keluar"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50/80 hover:bg-rose-100 text-rose-600 border border-rose-200/80 text-[13px] font-bold transition-colors shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span>Keluar</span>
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setActiveTab('login')}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-bold shadow-xs transition-all shrink-0 whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Masuk KKS</span>
                </button>
              )}
            </div>

          </div>
        </div>
      </header>

      {/* SUB-NAV STRIP FOR SCREENS < 2XL */}
      <div className="2xl:hidden flex items-center justify-center bg-white border-b border-slate-200/80 px-4 py-2 overflow-x-auto text-[13px]">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 ${
              activeTab === 'dashboard'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-semibold border border-transparent'
            }`}
          >
            <BarChart3 className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'dashboard' ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span>Dashboard</span>
          </button>
          <button
            onClick={() => setActiveTab('workspace')}
            className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 ${
              activeTab === 'workspace'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-semibold border border-transparent'
            }`}
          >
            <ClipboardList className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'workspace' ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span>Instrumen & Pengisian</span>
          </button>
          {isAuthenticated && user && (
            <button
              onClick={() => setActiveTab('opd-profile')}
              className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 ${
                activeTab === 'opd-profile'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-semibold border border-transparent'
              }`}
            >
              <UserIcon className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'opd-profile' ? 'text-emerald-600' : 'text-slate-400'}`} />
              <span>Profil Dinas</span>
            </button>
          )}
          {isAuthenticated && isSuperadmin && (
            <button
              onClick={() => setActiveTab('leaderboard')}
              className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 ${
                activeTab === 'leaderboard'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-semibold border border-transparent'
              }`}
            >
              <Building2 className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'leaderboard' ? 'text-emerald-600' : 'text-slate-400'}`} />
              <span>Kinerja Upload OPD</span>
            </button>
          )}
          {isSuperadmin && (
            <button
              onClick={() => setActiveTab('admin')}
              className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 ${
                activeTab === 'admin'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-semibold border border-transparent'
              }`}
            >
              <Settings className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'admin' ? 'text-emerald-600' : 'text-slate-400'}`} />
              <span>Pengaturan Master</span>
            </button>
          )}
        </div>
      </div>

      {/* MAIN BODY CONTAINER - FULL WIDTH */}
      <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>

      {/* FOOTER */}
      <footer className="bg-white border-t border-slate-200 py-4 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} Tim Pembina Kabupaten Kota Sehat (KKS) Kabupaten Bogor • Bapperida</p>
          <p className="flex items-center gap-1 font-medium text-emerald-700">
            <Shield className="w-3.5 h-3.5" /> Portal Penilaian Mandiri Berbasis Instrumen {selectedTahun === 2026 ? 2027 : selectedTahun}
          </p>
        </div>
      </footer>
    </div>
  );
};
