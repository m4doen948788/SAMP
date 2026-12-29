import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { HeartPulse, Lock, User, ArrowRight, ShieldCheck, AlertCircle, Eye, EyeOff, RefreshCw, X } from 'lucide-react';
import { API_URL } from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';

const CAPTCHA_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const generateCaptchaCode = (length = 5): string => {
  let res = '';
  for (let i = 0; i < length; i++) {
    res += CAPTCHA_CHARS.charAt(Math.floor(Math.random() * CAPTCHA_CHARS.length));
  }
  return res;
};

const drawCaptchaCanvas = (canvas: HTMLCanvasElement, text: string) => {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const width = 145;
  const height = 48;

  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  ctx.scale(dpr, dpr);

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#f8fafc');
  bgGrad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const lineColors = ['#93c5fd', '#86efac', '#fca5a5', '#fdba74'];
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = lineColors[i % lineColors.length];
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(Math.random() * 15, Math.random() * height);
    ctx.bezierCurveTo(
      width * 0.3, Math.random() * height,
      width * 0.7, Math.random() * height,
      width - Math.random() * 15, Math.random() * height
    );
    ctx.stroke();
  }

  ctx.font = 'bold 23px monospace, "Courier New", sans-serif';
  ctx.textBaseline = 'middle';
  const charSpacing = (width - 24) / text.length;
  const textColors = ['#1e40af', '#047857', '#b45309', '#374151', '#4338ca'];

  for (let i = 0; i < text.length; i++) {
    ctx.save();
    const x = 14 + i * charSpacing;
    const y = height / 2 + (Math.random() * 4 - 2);
    const angle = (Math.random() * 22 - 11) * (Math.PI / 180);
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = textColors[i % textColors.length];
    ctx.fillText(text[i], 0, 0);
    ctx.restore();
  }

  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
    ctx.beginPath();
    ctx.arc(Math.random() * width, Math.random() * height, 1, 0, Math.PI * 2);
    ctx.fill();
  }
};

interface Props {
  onSuccess: () => void;
  onCancel: () => void;
}

export const KksLoginPage: React.FC<Props> = ({ onSuccess, onCancel }) => {
  const { login, isAuthenticated } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [captchaCode, setCaptchaCode] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');
  const [isRefreshingCaptcha, setIsRefreshingCaptcha] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const isStandalonePwa = typeof window !== 'undefined' && (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true
  );

  const refreshCaptcha = useCallback(() => {
    setIsRefreshingCaptcha(true);
    const newCode = generateCaptchaCode(5);
    setCaptchaCode(newCode);
    setTimeout(() => setIsRefreshingCaptcha(false), 250);
  }, []);

  useEffect(() => {
    refreshCaptcha();
  }, [refreshCaptcha]);

  useEffect(() => {
    if (canvasRef.current && captchaCode) {
      drawCaptchaCanvas(canvasRef.current, captchaCode);
    }
  }, [captchaCode]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      onSuccess();
    }
  }, [isAuthenticated, onSuccess]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!captchaInput.trim() || captchaInput.trim().toUpperCase() !== captchaCode.toUpperCase()) {
      setErrorMsg('Kode captcha tidak sesuai. Silakan periksa kembali.');
      refreshCaptcha();
      setCaptchaInput('');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const data = await res.json();
      const token = data.data?.token || data.token;
      const userObj = data.data?.user || data.user;

      if (res.ok && data.success && token && userObj) {
        login(token, userObj, rememberMe);
        onSuccess();
      } else {
        setErrorMsg(data.message || 'Username atau password tidak sesuai');
        refreshCaptcha();
        setCaptchaInput('');
      }
    } catch {
      setErrorMsg('Gagal terhubung ke server autentikasi. Silakan periksa koneksi.');
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[10010] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain animate-in fade-in duration-150"
    >
      <div
        className="max-w-xl w-full bg-white rounded-3xl border border-emerald-100 shadow-2xl p-7 sm:p-10 space-y-6 relative overflow-hidden animate-in zoom-in-95 duration-200 max-h-[92dvh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={onCancel}
          className="absolute top-4 right-4 z-20 p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
          title="Tutup"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="text-center space-y-2 relative z-10">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-lg shadow-emerald-600/30">
            <HeartPulse className="w-8 h-8" />
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Masuk Portal KKS
          </h2>
          <p className="text-sm sm:text-base text-slate-500 font-medium">
            Masuk dengan akun Perangkat Daerah / Tim Pembina Kabupaten
          </p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm sm:text-base font-bold flex items-center gap-2.5 animate-in fade-in">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-base font-bold text-slate-700 relative z-10">
          <div>
            <label className="block mb-2 text-base">Username / NIP / Email</label>
            <div className="relative">
              <User className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username atau email OPD..."
                className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-emerald-500 focus:bg-white text-base font-medium"
                autoFocus
              />
            </div>
          </div>

          <div>
            <label className="block mb-2 text-base">Kata Sandi (Password)</label>
            <div className="relative">
              <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-11 pr-12 py-3.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-emerald-500 focus:bg-white text-base font-medium"
              />
              <button
                type="button"
                onClick={() => setShowPassword(p => !p)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                tabIndex={-1}
                aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block mb-2 text-base">Kode Keamanan (Captcha)</label>
            <div className="flex items-center gap-2.5">
              <div
                onClick={refreshCaptcha}
                className="relative rounded-xl overflow-hidden border border-slate-300/90 shadow-inner bg-slate-100 flex items-center justify-center cursor-pointer hover:border-emerald-400 transition-colors shrink-0 select-none"
                title="Klik untuk mengganti kode captcha"
              >
                <canvas ref={canvasRef} />
              </div>

              <button
                type="button"
                onClick={refreshCaptcha}
                className="w-12 h-12 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition-all flex items-center justify-center shrink-0 border border-slate-200 active:scale-95 cursor-pointer"
                title="Muat ulang kode captcha"
                aria-label="Muat ulang kode captcha"
              >
                <RefreshCw className={`w-5 h-5 ${isRefreshingCaptcha ? 'animate-spin text-emerald-600' : ''}`} />
              </button>

              <div className="flex-1 min-w-0 relative">
                <ShieldCheck className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  maxLength={5}
                  value={captchaInput}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
                    setCaptchaInput(cleaned);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && captchaInput.length < 5) {
                      e.preventDefault();
                    }
                  }}
                  placeholder="Kode"
                  className="w-full pl-11 pr-3 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-emerald-500 focus:bg-white text-base font-mono font-black tracking-widest uppercase"
                  autoComplete="one-time-code"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                />
              </div>
            </div>
          </div>

          <div className="pt-0.5">
            {isStandalonePwa ? (
              <span className="block text-sm font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-3 py-2.5 rounded-lg text-center">
                Mode Aplikasi PWA: sesi tetap aktif hingga Anda keluar
              </span>
            ) : (
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-base font-semibold text-slate-600 hover:text-slate-800">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500/30 cursor-pointer"
                />
                <span>Ingat perangkat ini (tetap masuk)</span>
              </label>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-base shadow-lg shadow-emerald-600/25 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <span>{loading ? 'Memvalidasi Akun...' : 'Masuk ke Portal KKS'}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
