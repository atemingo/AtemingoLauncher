import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Camera, Check, CheckCheck, Copy, Download, Eye, EyeOff, KeyRound, Loader2, Lock, LogOut, MessageSquare, Package, Play, RefreshCw, Search, Send,
  Server, Settings as SettingsIcon, ShieldAlert, Smile, UserMinus, UserPlus, Users, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { saveOwnAvatar } from '../lib/avatarCache';
import { t, lang } from '../lib/i18n';
import { getSettings } from '../lib/settings';
import { fileByHash, latestFile } from '../lib/modrinth';
import { markMessagesSeen, markPeerReadUpTo, setActiveChat } from '../lib/chatPresence';
import { isTauri } from '../lib/tauri';
import CharacterViewer from '../components/CharacterViewer';

const QUICK_EMOJIS = ['😄', '😂', '🔥', '❤️', '👍', '🎉', '⚔️', '💎', '🫡', '😎'];
const INVITE_PREFIX = '[[ATEMINGO_INVITE|';
const PROFILE_PREFIX = '[[ATEMINGO_PROFILE|';

function parseInvite(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed.startsWith(INVITE_PREFIX) || !trimmed.endsWith(']]')) return '';
  const ip = trimmed.slice(INVITE_PREFIX.length, -2).trim();
  return ip.length >= 3 && ip.length <= 128 ? ip : '';
}

function parseProfileShare(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith(PROFILE_PREFIX) || !trimmed.endsWith(']]')) return null;
  const parts = trimmed.slice(PROFILE_PREFIX.length, -2).split('|');
  const code = (parts[0] || '').trim().toUpperCase();
  if (!/^AT-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code)) return null;
  return {
    code,
    name: (parts[1] || 'Profil').trim(),
    mc: (parts[2] || '').trim(),
    loader: (parts[3] || 'fabric').trim(),
    mods: Number.parseInt(parts[4] || '0', 10) || 0,
  };
}

function previewMessageText(raw) {
  const inv = parseInvite(raw);
  if (inv) return `🌐 ${inv}`;
  const prof = parseProfileShare(raw);
  if (prof) return `📦 ${prof.name}${prof.mc ? ` (${prof.mc})` : ''}`;
  return raw;
}

function base64ToBlobUrl(b64) {
  if (!b64 || typeof b64 !== 'string') return null;
  try {
    const raw = atob(b64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  } catch {
    return null;
  }
}

const avatarOf = (name) => `https://mc-heads.net/avatar/${encodeURIComponent(name)}/64`;

// Sohbet bu cihaza kaydedilir: hesap ve arkadaş başına son 400 mesaj.
const threadKey = (me, friend) => `atemingo.chat.${me.toLowerCase()}.${friend.toLowerCase()}`;
const stateKey = (me) => `atemingo.chatstate.${me.toLowerCase()}`;

function parseThreadJson(raw) {
  try {
    const saved = JSON.parse(raw || '[]');
    return Array.isArray(saved)
      ? saved.filter((m) => m && typeof m.text === 'string' && Number.isFinite(m.at))
      : [];
  } catch {
    return [];
  }
}

function readThread(me, friend) {
  if (!me || !friend) return [];
  try {
    return parseThreadJson(localStorage.getItem(threadKey(me, friend)));
  } catch {
    return [];
  }
}

async function readThreadSecure(me, friend) {
  if (!me || !friend) return [];
  const key = threadKey(me, friend);
  if (isTauri()) {
    try {
      const vaultRaw = await api.chatVaultLoad(key);
      if (vaultRaw) return parseThreadJson(vaultRaw);
    } catch {}
    // Eski düz metin localStorage sohbetini DPAPI kasasına taşıyıp temizle.
    const legacy = readThread(me, friend);
    if (legacy.length) {
      api.chatVaultSave(key, JSON.stringify(legacy.slice(-400))).catch(() => {});
      try { localStorage.removeItem(key); } catch {}
    }
    return legacy;
  }
  return readThread(me, friend);
}

function writeThread(me, friend, messages) {
  if (!me || !friend) return;
  const key = threadKey(me, friend);
  const payload = JSON.stringify(messages.slice(-400));
  if (isTauri()) {
    api.chatVaultSave(key, payload).catch(() => {});
    try { localStorage.removeItem(key); } catch {}
    return;
  }
  try {
    localStorage.setItem(key, payload);
  } catch {}
}

function readCachedState(me) {
  if (!me) return null;
  try {
    const saved = JSON.parse(localStorage.getItem(stateKey(me)) || 'null');
    return saved && Array.isArray(saved.friends) ? saved : null;
  } catch {
    return null;
  }
}

function writeCachedState(me, state) {
  if (!me || !state) return;
  try {
    localStorage.setItem(stateKey(me), JSON.stringify(state));
  } catch {}
}

const clockOf = (ts) => new Date(ts).toLocaleTimeString(lang() === 'en' ? 'en-GB' : 'tr-TR', {
  hour: '2-digit',
  minute: '2-digit',
});

const dayOf = (ts) => new Date(ts).toLocaleDateString(lang() === 'en' ? 'en-GB' : 'tr-TR', {
  day: '2-digit',
  month: 'short',
});

const stampOf = (ts) => (new Date(ts).toDateString() === new Date().toDateString() ? clockOf(ts) : dayOf(ts));

function agoOf(ts) {
  if (!ts) return t('friends.offline');
  const minutes = Math.floor((Date.now() - ts) / 60000);
  if (minutes < 1) return t('friends.justNow');
  if (minutes < 60) return t('friends.minAgo', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('friends.hourAgo', { n: hours });
  return t('friends.dayAgo', { n: Math.floor(hours / 24) });
}

// Sohbet başlığında hem çevrimiçi durumu hem de son aktiflik birlikte yazılır.
function presenceOf(friend) {
  if (!friend) return '';
  if (friend.online) return `${t('friends.online')} · ${t('friends.activeNow')}`;
  if (!friend.lastSeen) return t('friends.offline');
  const ago = agoOf(friend.lastSeen);
  return `${t('friends.offline')} · ${t('friends.wasActive', { ago: ago.charAt(0).toLowerCase() + ago.slice(1) })}`;
}

function serverOf(friend) {
  if (!friend || !friend.online) return '';
  const raw = friend.server || friend.serverIp || friend.server_ip || friend.playingServer || friend.ip || '';
  return typeof raw === 'string' ? raw.trim() : '';
}

function mergeMessages(current, incoming) {
  const map = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) map.set(message.id, message);
  return [...map.values()].sort((a, b) => a.at - b.at).slice(-400);
}

function Avatar({ name, size = 34, online, avatarVer = 0, avatarData = '', serverUrl = '' }) {
  const base = String(serverUrl || '').trim().replace(/\/+$/, '');
  const customSrc = (typeof avatarData === 'string' && avatarData.startsWith('data:image/'))
    ? avatarData
    : (avatarVer > 0 && base && name
      ? `${base}/mp/avatar/${encodeURIComponent(name)}?v=${avatarVer}`
      : '');
  const fallbackSrc = name ? avatarOf(name) : '';
  return (
    <span className="relative shrink-0" style={{ width: size, height: size }}>
      {name ? (
        <img
          src={customSrc || fallbackSrc}
          alt=""
          width={size}
          height={size}
          draggable={false}
          onError={(ev) => {
            if (fallbackSrc && ev.currentTarget.src !== fallbackSrc) {
              ev.currentTarget.src = fallbackSrc;
            }
          }}
          className="h-full w-full rounded-[10px] border border-white/10 bg-[color:var(--surface-3)] object-cover"
          style={customSrc ? undefined : { imageRendering: 'pixelated' }}
        />
      ) : (
        <span className="grid h-full w-full place-items-center rounded-[10px] border border-white/10 bg-[color:var(--surface-3)] text-[color:var(--muted)]">
          <Users size={size / 2} />
        </span>
      )}
      {online != null && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[color:var(--surface)] ${
            online ? 'bg-emerald-400' : 'bg-zinc-600'
          }`}
        />
      )}
    </span>
  );
}

function Gate({ title, desc, action }) {
  return (
    <div className="panel grid min-h-[420px] flex-1 place-items-center p-8 text-center">
      <div className="max-w-md">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-3)] text-[color:var(--accent-a)]">
          <ShieldAlert size={24} />
        </span>
        <h3 className="mt-4 text-lg font-bold">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-[color:var(--muted)]">{desc}</p>
        {action && <div className="mt-5 flex justify-center">{action}</div>}
      </div>
    </div>
  );
}

function SocialGate({ defaultName, knownName, expired, busy, error, onMicrosoft, onSubmit, onResetRequest, onResetConfirm }) {
  const [mode, setMode] = useState(expired ? 'login' : 'create');
  const [displayName, setDisplayName] = useState(knownName || defaultName || '');
  const [name, setName] = useState(knownName || defaultName || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetStep, setResetStep] = useState(1); // 1: e-posta gönder, 2: 6 haneli kodu gir & devam et, 3: yeni şifre belirle
  const [newPassConfirm, setNewPassConfirm] = useState('');
  const [resetSentMsg, setResetSentMsg] = useState('');
  const [resetCooldown, setResetCooldown] = useState(0);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetErr, setResetErr] = useState('');
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (resetCooldown <= 0) return undefined;
    const id = setInterval(() => setResetCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [resetCooldown]);

  const submit = (event) => {
    event.preventDefault();
    if (busy) return;
    onSubmit(mode, name.trim().replace(/^@+/, ''), password, displayName.trim(), email.trim());
  };

  const sendReset = async (event) => {
    event.preventDefault();
    if (resetBusy || !email.trim() || resetCooldown > 0) return;
    setResetBusy(true);
    setResetErr('');
    setResetSentMsg('');
    try {
      const res = await onResetRequest?.(name.trim().replace(/^@+/, ''), email.trim());
      setResetSentMsg(res?.message || (lang() === 'en' ? 'Reset code sent to your email.' : '6 haneli kod e-postana gönderildi!'));
      setResetCooldown(60);
      setResetStep(2);
    } catch (e) {
      setResetErr(String(e));
    } finally {
      setResetBusy(false);
    }
  };

  const proceedToPasswordStep = (event) => {
    event.preventDefault();
    if (resetCode.trim().length !== 6) {
      setResetErr(lang() === 'en' ? 'Enter the 6-digit code.' : '6 haneli doğrulama kodunu gir.');
      return;
    }
    setResetErr('');
    setPassword('');
    setNewPassConfirm('');
    setResetStep(3);
  };

  const confirmReset = async (event) => {
    event.preventDefault();
    if (resetBusy || resetCode.trim().length !== 6) return;
    if (password.length < 6) {
      setResetErr(lang() === 'en' ? 'Password must be at least 6 characters.' : 'Yeni parola en az 6 karakter olmalı.');
      return;
    }
    if (password !== newPassConfirm) {
      setResetErr(lang() === 'en' ? 'Passwords do not match.' : 'Parolalar eşleşmiyor.');
      return;
    }
    setResetBusy(true);
    setResetErr('');
    try {
      await onResetConfirm?.(name.trim().replace(/^@+/, ''), email.trim(), resetCode.trim(), password);
    } catch (e) {
      setResetErr(String(e));
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="panel grid min-h-[420px] flex-1 place-items-center p-8">
      <div className="w-full max-w-sm">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-3)] text-[color:var(--accent-a)]">
          <KeyRound size={24} />
        </span>
        <h3 className="mt-4 text-center text-lg font-bold">{t('friends.socialTitle')}</h3>
        <p className="mt-2 text-center text-sm leading-relaxed text-[color:var(--muted)]">{t('friends.socialDesc')}</p>
        {expired && (
          <p className="mt-3 rounded-xl border border-amber-300/25 bg-amber-500/10 px-3 py-2 text-center text-xs text-amber-100">
            {t('friends.socialExpired')}
          </p>
        )}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl border border-[color:var(--border)] bg-white/[.03] p-1">
          {[
            ['create', t('friends.socialCreate')],
            ['login', t('friends.socialLogin')],
            ['reset', lang() === 'en' ? 'Reset' : 'Şifre Sıfırla'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => { setMode(id); setResetErr(''); }}
              className={`rounded-lg px-2 py-1.5 text-[10.5px] font-bold transition ${
                mode === id ? 'bg-[color:var(--accent-a)] text-[color:var(--accent-ink)]' : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === 'reset' ? (
          <div className="mt-3 space-y-3">
            <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
              {[
                [1, lang() === 'en' ? '1. Email' : '1. E-posta'],
                [2, lang() === 'en' ? '2. Code' : '2. Kod'],
                [3, lang() === 'en' ? '3. New Password' : '3. Yeni Şifre'],
              ].map(([n, lbl]) => (
                <span
                  key={n}
                  className={`flex-1 rounded-lg py-1 text-center ${
                    resetStep === n
                      ? 'bg-[color:var(--accent-a)]/20 text-[color:var(--accent-a)] ring-1 ring-[color:var(--accent-a)]/40'
                      : resetStep > n
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-white/[.03] text-zinc-500'
                  }`}
                >
                  {lbl}
                </span>
              ))}
            </div>

            {resetStep === 1 && (
              <form onSubmit={sendReset} className="space-y-2.5">
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-[color:var(--accent-a)]">@</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value.replace(/^@+/, ''))}
                    maxLength={16}
                    placeholder={lang() === 'en' ? 'Username (e.g. atemingo)' : 'Kullanıcı adı (örn. atemingo)'}
                    className="field !pl-7"
                    spellCheck={false}
                  />
                </div>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  maxLength={120}
                  placeholder={lang() === 'en' ? 'Registered email address' : 'Kayıtlı e-posta adresi'}
                  className="field"
                />
                {resetErr && <p className="rounded-lg border border-rose-300/25 bg-rose-950/30 px-3 py-2 text-xs text-rose-100">{resetErr}</p>}
                <button type="submit" disabled={resetBusy || !email.trim() || resetCooldown > 0} className="btn btn-primary h-[38px] w-full text-xs">
                  {resetBusy
                    ? <Loader2 size={14} className="animate-spin" />
                    : resetCooldown > 0
                      ? (lang() === 'en' ? `Wait ${resetCooldown}s to resend` : `Tekrar gönder (${resetCooldown} sn)`)
                      : (lang() === 'en' ? 'Send 6-Digit Code' : '6 Haneli Kodu Gönder')}
                </button>
              </form>
            )}

            {resetStep === 2 && (
              <form onSubmit={proceedToPasswordStep} className="space-y-2.5">
                {resetSentMsg && (
                  <p className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">
                    {resetSentMsg}
                  </p>
                )}
                <input
                  autoFocus
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  maxLength={6}
                  placeholder={lang() === 'en' ? 'Enter 6-digit code' : 'E-postaya gelen 6 haneli kod'}
                  className="field text-center text-base font-black tracking-[.35em]"
                />
                {resetErr && <p className="rounded-lg border border-rose-300/25 bg-rose-950/30 px-3 py-2 text-xs text-rose-100">{resetErr}</p>}
                <button type="submit" disabled={resetCode.length !== 6} className="btn btn-primary h-[38px] w-full text-xs">
                  {lang() === 'en' ? 'Continue →' : 'Devam Et →'}
                </button>
                <button
                  type="button"
                  disabled={resetCooldown > 0}
                  onClick={() => { setResetStep(1); setResetErr(''); }}
                  className="w-full text-center text-[11px] font-bold text-zinc-400 transition hover:text-white disabled:opacity-50"
                >
                  {resetCooldown > 0
                    ? (lang() === 'en' ? `Resend available in ${resetCooldown}s` : `Yeni kod için bekle: ${resetCooldown} sn`)
                    : (lang() === 'en' ? '← Back / Resend Code' : '← Geri Dön / Kodu Tekrar Gönder')}
                </button>
              </form>
            )}

            {resetStep === 3 && (
              <form onSubmit={confirmReset} className="space-y-2.5">
                <p className="text-center text-xs text-zinc-300">
                  {lang() === 'en' ? 'Enter your new password below.' : 'Yeni parolanı belirle ve hemen giriş yap.'}
                </p>
                <div className="relative">
                  <input
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type={show ? 'text' : 'password'}
                    maxLength={64}
                    placeholder={lang() === 'en' ? 'New password (min 6 chars)' : 'Yeni parola (en az 6 karakter)'}
                    className="field !pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShow((v) => !v)}
                    className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-[color:var(--muted)] hover:text-white"
                  >
                    {show ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                <input
                  value={newPassConfirm}
                  onChange={(e) => setNewPassConfirm(e.target.value)}
                  type={show ? 'text' : 'password'}
                  maxLength={64}
                  placeholder={lang() === 'en' ? 'Confirm new password' : 'Yeni parola (tekrar)'}
                  className="field"
                />
                {resetErr && <p className="rounded-lg border border-rose-300/25 bg-rose-950/30 px-3 py-2 text-xs text-rose-100">{resetErr}</p>}
                <button type="submit" disabled={resetBusy || password.length < 6 || !newPassConfirm} className="btn btn-primary h-[38px] w-full text-xs">
                  {resetBusy ? <Loader2 size={14} className="animate-spin" /> : (lang() === 'en' ? 'Reset Password & Sign In' : 'Şifreyi Sıfırla ve Giriş Yap')}
                </button>
                <button
                  type="button"
                  onClick={() => { setResetStep(2); setResetErr(''); }}
                  className="w-full text-center text-[11px] font-bold text-zinc-400 transition hover:text-white"
                >
                  {lang() === 'en' ? '← Change Code' : '← Kodu Değiştir'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="mt-3 space-y-2.5">
            {mode === 'create' && (
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={24}
                placeholder={lang() === 'en' ? 'Display Name (visible to friends)' : 'Görünen Ad (sohbette görünecek adın)'}
                className="field"
                spellCheck={false}
              />
            )}
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-[color:var(--accent-a)]">@</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value.replace(/^@+/, ''))}
                maxLength={mode === 'login' ? 120 : 16}
                placeholder={mode === 'create'
                  ? (lang() === 'en' ? 'Unique @username (e.g. atemingo)' : 'Benzersiz @kullanıcıadı (örn. atemingo)')
                  : (lang() === 'en' ? '@username or email' : '@kullanıcıadı veya e-posta')}
                className="field !pl-7"
                spellCheck={false}
                autoComplete="username"
              />
            </div>
            {mode === 'create' && (
              <input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                maxLength={120}
                placeholder={lang() === 'en' ? 'Email (for password reset)' : 'E-posta (şifre sıfırlama için)'}
                className="field"
                autoComplete="email"
              />
            )}
            <div className="relative">
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type={show ? 'text' : 'password'}
                maxLength={64}
                placeholder={t('friends.socialPassword')}
                className="field !pr-10"
                autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
              />
              <button
                type="button"
                onClick={() => setShow((value) => !value)}
                className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-[color:var(--muted)] transition hover:text-[color:var(--text)]"
                title={show ? t('friends.socialHide') : t('friends.socialShow')}
              >
                {show ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            {error && <p className="rounded-lg border border-rose-300/25 bg-rose-950/30 px-3 py-2 text-xs text-rose-100">{error}</p>}
            <button type="submit" disabled={busy || !name.trim() || !password} className="btn btn-primary h-[38px] w-full">
              {busy ? <Loader2 size={15} className="animate-spin" /> : mode === 'create' ? t('friends.socialCreateBtn') : t('friends.socialLoginBtn')}
            </button>
            {mode === 'login' && (
              <button
                type="button"
                onClick={() => setMode('reset')}
                className="w-full text-center text-[11px] font-bold text-cyan-300 transition hover:underline"
              >
                {lang() === 'en' ? 'Forgot password? Reset via email' : 'Şifreni mi unuttun? E-posta ile sıfırla'}
              </button>
            )}
            <p className="text-center text-[10px] leading-relaxed text-[color:var(--muted-2)]">{t('friends.socialHint')}</p>
            {onMicrosoft && (
              <button type="button" onClick={onMicrosoft} className="w-full pt-0.5 text-center text-[11px] font-bold text-[color:var(--muted)] transition hover:text-[color:var(--text)]">
                {t('friends.socialMicrosoft')}
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

export default function Friends({ account, onAccountClick, onNavigate, preview, selected, onPlay, loading: launching, baseDir, rootDir, onChanged }) {
  const previewData = preview && typeof preview === 'object' ? preview : null;
  const defaultName = String(account?.name || '').trim();
  const serverUrl = String(getSettings().friendServer || '').trim();

  const [social, setSocial] = useState(() => (previewData ? { linked: true, kind: 'preview', name: previewData.me || '' } : null));
  const [statusDone, setStatusDone] = useState(!!previewData);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const ready = !previewData && !!serverUrl && !!social?.linked;

  const [state, setState] = useState(previewData);
  const [active, setActive] = useState(previewData?.friends?.[0]?.name ?? null);
  const [messages, setMessages] = useState(() =>
    (previewData && previewData.friends?.[0] ? previewData.threads?.[previewData.friends[0].name] ?? [] : []));
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!previewData);
  const [addOpen, setAddOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [installingCode, setInstallingCode] = useState('');
  const [installStatus, setInstallStatus] = useState({});
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [profileDisplayName, setProfileDisplayName] = useState('');
  const [allowFriendReq, setAllowFriendReq] = useState(true);
  const [allowNonFriendDm, setAllowNonFriendDm] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const avatarFileRef = useRef(null);
  const scroller = useRef(null);
  const threadOwner = useRef('');

  const friends = state?.friends ?? [];
  const strangers = state?.strangers ?? [];
  const allPeers = useMemo(() => [...friends, ...strangers], [friends, strangers]);
  const incoming = state?.incoming ?? [];
  const outgoing = state?.outgoing ?? [];
  const activeFriend = allPeers.find((friend) => friend.name === active) || null;
  const onlineCount = friends.filter((friend) => friend.online).length;
  const meName = state?.me || social?.name || '';

  useEffect(() => {
    if (!state) return;
    setProfileDisplayName(state.meDisplayName || state.me || '');
    setAllowFriendReq(state.meAllowFriendRequests !== false);
    setAllowNonFriendDm(state.meAllowNonFriendDm !== false);
  }, [state?.meDisplayName, state?.meAllowFriendRequests, state?.meAllowNonFriendDm, state?.me]);

  const savePrivacyProfile = async () => {
    if (profileSaving || !serverUrl) return;
    setProfileSaving(true);
    setProfileMsg('');
    try {
      await api.socialUpdateProfile(serverUrl, {
        displayName: profileDisplayName.trim() || meName,
        allowFriendRequests: allowFriendReq,
        allowNonFriendDm,
      });
      await refreshState();
      setProfileMsg(lang() === 'en' ? 'Saved!' : 'Kaydedildi!');
    } catch (e) {
      setProfileMsg(String(e));
    } finally {
      setProfileSaving(false);
    }
  };

  const uploadMyAvatar = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !serverUrl) return;
    setProfileSaving(true);
    setProfileMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 128;
          canvas.height = 128;
          const ctx = canvas.getContext('2d');
          const side = Math.min(img.width, img.height);
          ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          const res = await api.socialUploadAvatar(serverUrl, dataUrl);
          const savedAvatar = res?.avatar || dataUrl;
          saveOwnAvatar(meName, savedAvatar);
          setState((prev) => prev ? { ...prev, meAvatarVer: res?.avatarVer || Date.now(), meAvatar: savedAvatar } : prev);
          await refreshState();
          setProfileMsg(lang() === 'en' ? 'Profile photo updated!' : 'Profil fotoğrafı güncellendi!');
        } catch (err) {
          setProfileMsg(String(err));
        } finally {
          setProfileSaving(false);
        }
      };
      img.onerror = () => {
        setProfileMsg(lang() === 'en' ? 'Invalid image.' : 'Geçersiz görsel.');
        setProfileSaving(false);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  // Açık sohbet bildirim balonuna bildirilir: aynı kişiden gelen mesaj
  // sohbet penceresinde görünürken ayrıca kart çıkmaz.
  useEffect(() => {
    setActiveChat(active);
    return () => setActiveChat(null);
  }, [active]);

  // Açık sohbetteki görülen mesajları kalıcı olarak okundu işaretle;
  // çık-gir yapıldığında tekrar bildirim düşmesin.
  useEffect(() => {
    if (!active || !messages.length) return;
    let maxAt = 0;
    const ids = [];
    for (const m of messages) {
      const at = Number(m?.at) || 0;
      if (at > maxAt) maxAt = at;
      if (at > 0 && m?.from) {
        ids.push(`${at}|${m.from}|${m.text ?? ''}`);
      }
    }
    if (maxAt > 0) markPeerReadUpTo(active, maxAt);
    if (ids.length) markMessagesSeen(ids);
  }, [active, messages]);

  const refreshState = useCallback(async () => {
    if (!ready) return;
    try {
      const next = await api.friendsState(serverUrl);
      setState(next);
      writeCachedState(next.me, next);
      if (next?.meAvatar) saveOwnAvatar(next.me, next.meAvatar);
      else if (next && !next.meAvatarVer) saveOwnAvatar(next.me, '');
      setError('');
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [ready, serverUrl]);

  // Sohbet hesabı: Microsoft oturumu ya da cihazda kayıtlı crack hesabı.
  useEffect(() => {
    if (previewData || !serverUrl) {
      setStatusDone(true);
      return undefined;
    }
    let alive = true;
    api.socialStatus(serverUrl)
      .then((status) => {
        if (!alive) return;
        setSocial(status);
        if (status?.linked && status.name) {
          const cached = readCachedState(status.name);
          if (cached) setState(cached);
        }
      })
      .catch((e) => { if (alive) setError(String(e)); })
      .finally(() => { if (alive) setStatusDone(true); });
    return () => { alive = false; };
  }, [serverUrl, previewData, account?.name, account?.kind]);

  useEffect(() => {
    if (!ready) {
      if (!previewData) setLoading(false);
      return undefined;
    }
    let alive = true;
    const load = async () => {
      try {
        const next = await api.friendsState(serverUrl);
        if (!alive) return;
        setState(next);
        writeCachedState(next.me, next);
        if (next?.meAvatar) saveOwnAvatar(next.me, next.meAvatar);
        else if (next && !next.meAvatarVer) saveOwnAvatar(next.me, '');
        setError('');
      } catch (e) {
        if (alive) setError(String(e));
      } finally {
        if (alive) setLoading(false);
      }
    };
    setLoading(true);
    load();
    const timer = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [ready, serverUrl, previewData]);

  useEffect(() => {
    if (!state) return;
    const names = (state.friends ?? []).map((friend) => friend.name);
    if (active && names.includes(active)) return;
    setActive(names[0] ?? null);
  }, [state, active]);

  const [friendFilter, setFriendFilter] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteIp, setInviteIp] = useState('');
  const [previewFriend, setPreviewFriend] = useState(null);
  const [friendCosmetics, setFriendCosmetics] = useState({ skin: null, cape: null, loading: false });
  const [copiedIp, setCopiedIp] = useState('');
  const [encAlgo, setEncAlgo] = useState('Windows DPAPI');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!previewFriend || !serverUrl) {
      setFriendCosmetics({ skin: null, cape: null, loading: false });
      return undefined;
    }
    let alive = true;
    const urls = [];
    setFriendCosmetics({ skin: null, cape: null, loading: true });
    api.getCosmetics(serverUrl, previewFriend.name)
      .then((res) => {
        if (!alive) return;
        const skinUrl = base64ToBlobUrl(res?.skin);
        const capeUrl = base64ToBlobUrl(res?.cape);
        if (skinUrl) urls.push(skinUrl);
        if (capeUrl) urls.push(capeUrl);
        setFriendCosmetics({ skin: skinUrl, cape: capeUrl, loading: false });
      })
      .catch(() => {
        if (alive) setFriendCosmetics({ skin: null, cape: null, loading: false });
      });
    return () => {
      alive = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [previewFriend, serverUrl]);

  const sendInvite = async (e) => {
    e.preventDefault();
    const ip = inviteIp.trim();
    if (!ip || !activeFriend || sending || previewData) return;
    const body = `${INVITE_PREFIX}${ip}]]`;
    const optimistic = { id: `tmp-${Date.now()}`, from: meName, to: activeFriend.name, text: body, at: Date.now(), pending: true };
    updateMessages((current) => [...current, optimistic]);
    setInviteIp('');
    setInviteOpen(false);
    setSending(true);
    try {
      const result = await api.chatSend(serverUrl, activeFriend.name, body);
      const delivered = result?.message || { ...optimistic, pending: false };
      updateMessages((current) => mergeMessages(current.filter((m) => m.id !== optimistic.id), [delivered]));
      setError('');
    } catch (ex) {
      updateMessages((current) => current.map((m) => (m.id === optimistic.id ? { ...m, pending: false, failed: true } : m)));
      setError(String(ex));
    } finally {
      setSending(false);
    }
  };

  const copyServerIp = (ip) => {
    if (!ip) return;
    navigator.clipboard?.writeText(ip).catch(() => {});
    setCopiedIp(ip);
    setTimeout(() => setCopiedIp((cur) => (cur === ip ? '' : cur)), 1800);
  };

  useEffect(() => {
    if (!isTauri() || previewData) return;
    api.securityEncryptionStatus()
      .then((info) => { if (info?.algorithm) setEncAlgo(info.algorithm); })
      .catch(() => {});
  }, [previewData]);

  // Sohbete eklenen her mesaj cihaza da yazılır (Windows DPAPI ile şifreli).
  const updateMessages = useCallback((updater) => {
    setMessages((current) => {
      const next = updater(current);
      if (!previewData && meName && active) writeThread(meName, active, next);
      return next;
    });
  }, [previewData, meName, active]);

  useEffect(() => {
    if (previewData) {
      setMessages(active ? previewData.threads?.[active] ?? [] : []);
      return undefined;
    }
    if (!ready || !active || !meName) {
      threadOwner.current = '';
      setMessages([]);
      return undefined;
    }
    // Cihazdaki DPAPI şifreli sohbet yüklenir; sunucu mesajları üstüne eklenir.
    threadOwner.current = `${meName.toLowerCase()}|${active.toLowerCase()}`;
    let alive = true;
    let since = 0;
    let timer;
    const loadRemote = async () => {
      try {
        const result = await api.chatThread(serverUrl, active, since);
        if (!alive) return;
        const list = Array.isArray(result?.messages) ? result.messages : [];
        if (list.length) {
          since = Math.max(since, ...list.map((message) => Number(message.at) || 0));
          updateMessages((current) => mergeMessages(current, list));
        }
        setError('');
      } catch (e) {
        if (alive) setError(String(e));
      }
    };
    readThreadSecure(meName, active).then((cached) => {
      if (!alive) return;
      setMessages(cached);
      since = cached.reduce((max, message) => Math.max(max, Number(message.at) || 0), 0);
      loadRemote();
      timer = setInterval(loadRemote, 3000);
    });
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [ready, active, serverUrl, previewData, meName, updateMessages]);

  const signIn = async (mode, name, password, displayName, email) => {
    if (previewData || authBusy) return;
    setAuthBusy(true);
    setAuthError('');
    try {
      const result = mode === 'create'
        ? await api.socialRegister(serverUrl, name, password, displayName || name, email || '')
        : await api.socialLogin(serverUrl, name, password);
      setAuthError('');
      setSocial({ linked: true, kind: 'mp', name: result?.name || name });
    } catch (e) {
      setAuthError(String(e));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetRequest = async (name, email) => {
    return api.socialResetRequest(serverUrl, name, email);
  };

  const handleResetConfirm = async (name, email, code, newPassword) => {
    const result = await api.socialResetConfirm(serverUrl, name, email, code, newPassword);
    setSocial({ linked: true, kind: 'mp', name: result?.name || name });
  };

  const signOut = async () => {
    if (previewData || !window.confirm(t('friends.socialLogoutConfirm'))) return;
    try {
      await api.socialLogout(serverUrl);
    } catch {}
    setSocial({ linked: false, kind: 'mp', name: social?.name || '' });
    setState(null);
    setMessages([]);
    setAddOpen(false);
    threadOwner.current = '';
  };

  useEffect(() => {
    if (!ready) return undefined;
    const q = query.trim();
    if (q.length < 3) {
      setResults([]);
      setSearching(false);
      return undefined;
    }
    let alive = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const result = await api.friendsSearch(serverUrl, q);
        if (alive) setResults(Array.isArray(result?.results) ? result.results : []);
      } catch {
        if (alive) setResults([]);
      } finally {
        if (alive) setSearching(false);
      }
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, ready, serverUrl]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, active]);

  const relationOf = (name) => {
    const lower = name.toLowerCase();
    if (friends.some((friend) => friend.name.toLowerCase() === lower)) return 'friend';
    if (incoming.some((item) => item.toLowerCase() === lower)) return 'incoming';
    if (outgoing.some((item) => item.toLowerCase() === lower)) return 'outgoing';
    return 'none';
  };

  const applyState = (result) => {
    if (result?.state) setState(result.state);
  };

  const friendAction = async (action) => {
    if (busy || previewData) return;
    setBusy(true);
    setError('');
    try {
      applyState(await action());
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const installSharedProfileFromDm = async (code) => {
    if (!code || installingCode) return;
    const targetRoot = baseDir || rootDir;
    if (!targetRoot) {
      setInstallStatus((prev) => ({ ...prev, [code]: { ok: false, text: lang() === 'en' ? 'Launcher folder not ready.' : 'Profil klasörü hazır değil.' } }));
      return;
    }
    setInstallingCode(code);
    setInstallStatus((prev) => ({ ...prev, [code]: { busy: true, text: lang() === 'en' ? 'Fetching profile...' : 'Profil alınıyor...' } }));
    try {
      const shared = await api.shareGet(serverUrl, code);
      const prof = shared?.profile;
      if (shared?.kind !== 'profile' || !prof) {
        throw new Error(lang() === 'en' ? 'Profile not found or expired.' : 'Profil bulunamadı veya süresi doldu.');
      }
      const view = await api.createProfile(targetRoot, prof.name, prof.mc, prof.loader);
      const files = Array.isArray(prof.files) ? prof.files : [];
      const entries = files.length
        ? files
        : (Array.isArray(prof.mods) ? prof.mods : []).map((slug) => ({ slug, kind: 'mod', enabled: true }));
      const canInstallMods = prof.loader === 'fabric';
      let done = 0;
      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        setInstallStatus((prev) => ({
          ...prev,
          [code]: { busy: true, text: `${i + 1} / ${entries.length}` },
        }));
        const kind = entry.kind || 'mod';
        if (kind === 'mod' && !canInstallMods) continue;
        try {
          const file = entry.sha1
            ? await fileByHash(entry.sha1, kind)
            : await latestFile(entry.slug, { gameVersion: prof.mc, loader: prof.loader, projectType: 'mod' });
          if (file) {
            await api.download(view.dir, file);
            if (entry.enabled === false) {
              await api.toggleMod(view.dir, file.filename, false).catch(() => {});
            }
            done += 1;
          }
        } catch {}
      }
      if (prof.config && typeof prof.config === 'object') {
        try { await api.applyShareConfigs(view.dir, prof.config); } catch {}
      }
      onChanged?.();
      setInstallStatus((prev) => ({
        ...prev,
        [code]: {
          ok: true,
          text: lang() === 'en' ? `Installed (${done} files)` : `Kuruldu (${done} dosya)`,
        },
      }));
    } catch (e) {
      setInstallStatus((prev) => ({
        ...prev,
        [code]: { ok: false, text: String(e) },
      }));
    } finally {
      setInstallingCode('');
    }
  };

  const send = async (event) => {
    event?.preventDefault();
    const body = text.trim();
    if (!body || !active || !meName || sending) return;
    setText('');
    setError('');
    const optimistic = { id: `local-${Date.now()}`, from: meName, to: active, text: body, at: Date.now(), pending: true };

    if (previewData) {
      setMessages((current) => [...current, { ...optimistic, pending: false }]);
      return;
    }

    setSending(true);
    updateMessages((current) => [...current, optimistic]);
    try {
      const result = await api.chatSend(serverUrl, active, body);
      const saved = result?.message;
      updateMessages((current) => current.map((message) => (
        message.id === optimistic.id ? (saved || { ...optimistic, pending: false }) : message
      )));
      refreshState();
    } catch (e) {
      updateMessages((current) => current.map((message) => (
        message.id === optimistic.id ? { ...optimistic, pending: false, failed: true } : message
      )));
      setError(String(e));
    } finally {
      setSending(false);
    }
  };

  const removeFriend = () => {
    if (!active) return;
    if (!window.confirm(t('friends.removeConfirm', { name: active }))) return;
    friendAction(() => api.friendsRemove(serverUrl, active));
  };

  const lastOf = (name) => state?.last?.[name] || null;
  const unreadOf = (name) => Number(state?.unread?.[name] || 0);

  const searchRows = useMemo(() => results.filter((row) => row?.name), [results]);

  return (
    <div className="flex h-[calc(100vh-230px)] min-h-[440px] flex-col gap-4">
      <header className="panel flex shrink-0 flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[color:var(--border)] bg-[color:var(--surface-3)] text-[color:var(--accent-a)]">
            <MessageSquare size={19} />
          </span>
          <div className="min-w-0">
            <p className="eyebrow">{t('friends.eyebrow')}</p>
            <h1 className="mt-0.5 truncate text-[22px] font-black leading-tight tracking-tight">{t('friends.title')}</h1>
            <p className="mt-0.5 truncate text-xs text-[color:var(--muted)]">{t('friends.desc')}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {ready && meName && (
            <span className="chip !normal-case" title={social?.kind === 'mp' ? t('friends.socialKindMp') : t('friends.socialKindMs')}>
              <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--accent-a)]" />
              {meName}
            </span>
          )}
          {ready && social?.kind === 'mp' && (
            <button
              type="button"
              onClick={signOut}
              title={t('friends.socialSignOut')}
              className="grid h-9 w-9 place-items-center rounded-xl border border-[color:var(--border)] bg-white/[.04] text-[color:var(--muted)] transition hover:border-rose-300/30 hover:bg-rose-500/10 hover:text-rose-200"
            >
              <LogOut size={14} />
            </button>
          )}
          {ready && (
            <button
              type="button"
              onClick={() => { setPrivacyOpen((v) => !v); setProfileMsg(''); }}
              title={lang() === 'en' ? 'Profile Photo & Privacy' : 'Profil Fotoğrafı & Gizlilik'}
              className="grid h-9 w-9 place-items-center rounded-xl border border-[color:var(--border)] bg-white/[.04] text-[color:var(--muted)] transition hover:border-cyan-300/40 hover:bg-cyan-400/10 hover:text-cyan-200"
            >
              <SettingsIcon size={14} />
            </button>
          )}
          <span className="chip">
            <span className={`h-1.5 w-1.5 rounded-full ${onlineCount ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
            {t('friends.onlineCount', { n: onlineCount })}
          </span>
          <button
            type="button"
            onClick={() => { setAddOpen((open) => !open); setQuery(''); setResults([]); }}
            className="btn btn-primary relative h-9 !px-3.5 !py-0 text-[11px] uppercase tracking-[.12em]"
          >
            {addOpen ? <X size={14} /> : <UserPlus size={14} />}
            {addOpen ? t('friends.close') : t('friends.add')}
            {!addOpen && incoming.length > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-[color:var(--surface)] bg-rose-400 px-1 text-[9px] font-black text-rose-950">
                {incoming.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {error && (
        <p role="status" className="shrink-0 rounded-xl border border-rose-300/25 bg-rose-950/30 px-3.5 py-2 text-xs text-rose-100">
          {error}
        </p>
      )}

      {privacyOpen && ready && (
        <div className="panel shrink-0 space-y-3 border border-cyan-300/25 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-black uppercase tracking-[.14em] text-cyan-200">
              {lang() === 'en' ? 'Profile Photo & Privacy' : 'Profil Fotoğrafı & Gizlilik Ayarları'}
            </p>
            <button type="button" onClick={() => setPrivacyOpen(false)} className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white">
              <X size={14} />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Avatar name={meName} size={46} avatarVer={state?.meAvatarVer || 0} avatarData={state?.meAvatar || ''} serverUrl={serverUrl} />
            <input ref={avatarFileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadMyAvatar} className="hidden" />
            <button
              type="button"
              disabled={profileSaving}
              onClick={() => avatarFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/30 bg-cyan-400/15 px-3 py-1.5 text-xs font-bold text-cyan-100 hover:bg-cyan-400/25 disabled:opacity-50"
            >
              <Camera size={13} />
              {lang() === 'en' ? 'Upload Photo' : 'Profil Fotoğrafı Seç'}
            </button>
            <div className="min-w-[180px] flex-1">
              <input
                value={profileDisplayName}
                onChange={(e) => setProfileDisplayName(e.target.value)}
                maxLength={24}
                placeholder={lang() === 'en' ? 'Display Name' : 'Görünen Ad'}
                className="field !py-1.5 text-xs"
              />
            </div>
            <span className="text-[11px] font-bold text-zinc-400">@{meName}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[.03] px-3 py-2 text-xs">
              <span>{lang() === 'en' ? 'Allow Friend Requests' : 'Arkadaşlık İsteklerine İzin Ver'}</span>
              <input
                type="checkbox"
                checked={allowFriendReq}
                onChange={(e) => setAllowFriendReq(e.target.checked)}
                className="h-4 w-4 accent-emerald-400"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[.03] px-3 py-2 text-xs">
              <span>{lang() === 'en' ? 'Allow DMs from Non-Friends' : 'Arkadaş Olmayanlardan Mesaj Al'}</span>
              <input
                type="checkbox"
                checked={allowNonFriendDm}
                onChange={(e) => setAllowNonFriendDm(e.target.checked)}
                className="h-4 w-4 accent-emerald-400"
              />
            </label>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-emerald-300">{profileMsg}</span>
            <button
              type="button"
              disabled={profileSaving}
              onClick={savePrivacyProfile}
              className="btn btn-primary h-8 !px-4 !py-0 text-xs"
            >
              {profileSaving ? <Loader2 size={13} className="animate-spin" /> : (lang() === 'en' ? 'Save' : 'Kaydet')}
            </button>
          </div>
        </div>
      )}

      {!previewData && !serverUrl ? (
        <Gate
          title={t('friends.serverMissing')}
          desc={t('friends.serverMissingDesc')}
          action={<button type="button" onClick={() => onNavigate?.('settings')} className="btn btn-primary">{t('friends.openSettings')}</button>}
        />
      ) : !previewData && !statusDone ? (
        <div className="panel grid min-h-[420px] flex-1 place-items-center">
          <Loader2 size={20} className="animate-spin text-[color:var(--muted)]" />
        </div>
      ) : !previewData && !social?.linked ? (
        <SocialGate
          defaultName={defaultName}
          knownName={social?.name || ''}
          expired={!!social?.expired}
          busy={authBusy}
          error={authError}
          onMicrosoft={account?.kind !== 'microsoft' ? onAccountClick : undefined}
          onSubmit={signIn}
          onResetRequest={handleResetRequest}
          onResetConfirm={handleResetConfirm}
        />
      ) : (
        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[304px_minmax(0,1fr)]">
          <aside className="panel flex min-h-0 flex-col overflow-hidden">
            {addOpen ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="panel-hd shrink-0 !py-2.5">
                  <button
                    type="button"
                    onClick={() => setAddOpen(false)}
                    className="grid h-7 w-7 place-items-center rounded-lg text-[color:var(--muted)] transition hover:bg-white/[.06] hover:text-[color:var(--text)]"
                    title={t('friends.back')}
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <p className="flex-1 text-xs font-bold">{t('friends.addTitle')}</p>
                </div>
                <div className="shrink-0 px-3 pt-3">
                  <div className="relative">
                    <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted-2)]" />
                    <input
                      autoFocus
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      maxLength={16}
                      placeholder={t('friends.addPlaceholder')}
                      className="field !pl-8"
                    />
                  </div>
                  <p className="mt-1.5 text-[10px] leading-relaxed text-[color:var(--muted-2)]">{t('friends.addHint')}</p>
                </div>
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
                  {query.trim().length >= 3 && (
                    <div>
                      <p className="eyebrow mb-1.5">{t('friends.results')}</p>
                      {searching ? (
                        <p className="flex items-center gap-2 px-1 py-2 text-[11px] text-[color:var(--muted)]">
                          <Loader2 size={12} className="animate-spin" /> {t('friends.searching')}
                        </p>
                      ) : searchRows.length ? (
                        <ul className="space-y-1.5">
                          {searchRows.map((row) => {
                            const relation = relationOf(row.name);
                            return (
                              <li key={row.name} className="flex items-center gap-2.5 rounded-xl border border-[color:var(--border)] bg-white/[.03] px-2.5 py-2">
                                <Avatar name={row.name} size={30} online={row.online} avatarVer={row.avatarVer || 0} avatarData={row.avatar || ''} serverUrl={serverUrl} />
                                <span className="min-w-0 flex-1 truncate text-xs font-bold">{row.name}</span>
                                {relation === 'none' ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => friendAction(() => api.friendsRequest(serverUrl, row.name))}
                                    className="rounded-lg bg-[color:var(--accent-a)] px-2 py-1 text-[9px] font-black uppercase tracking-[.1em] text-[color:var(--accent-ink)] transition hover:brightness-110 disabled:opacity-50"
                                  >
                                    {t('friends.add')}
                                  </button>
                                ) : relation === 'incoming' ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => friendAction(() => api.friendsAccept(serverUrl, row.name))}
                                    className="rounded-lg bg-emerald-400/15 px-2 py-1 text-[9px] font-black uppercase tracking-[.1em] text-emerald-200 ring-1 ring-inset ring-emerald-300/25 transition hover:bg-emerald-400/25 disabled:opacity-50"
                                  >
                                    {t('friends.accept')}
                                  </button>
                                ) : (
                                  <span className="text-[9px] font-bold uppercase tracking-[.1em] text-[color:var(--muted-2)]">
                                    {relation === 'friend' ? t('friends.isFriend') : t('friends.requested')}
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="rounded-xl border border-dashed border-[color:var(--border)] px-3 py-4 text-center text-[11px] text-[color:var(--muted)]">
                          {t('friends.noResults')}
                        </p>
                      )}
                    </div>
                  )}

                  {incoming.length > 0 && (
                    <div>
                      <p className="eyebrow mb-1.5">{t('friends.requests')}</p>
                      <ul className="space-y-1.5">
                        {incoming.map((name) => (
                          <li key={name} className="flex items-center gap-2.5 rounded-xl border border-[color:var(--border)] bg-white/[.03] px-2.5 py-2">
                            <Avatar name={name} size={30} />
                            <span className="min-w-0 flex-1 truncate text-xs font-bold">{name}</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => friendAction(() => api.friendsAccept(serverUrl, name))}
                              className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-400/15 text-emerald-200 ring-1 ring-inset ring-emerald-300/25 transition hover:bg-emerald-400/25 disabled:opacity-50"
                              title={t('friends.accept')}
                            >
                              <Check size={13} />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => friendAction(() => api.friendsDecline(serverUrl, name))}
                              className="grid h-7 w-7 place-items-center rounded-lg bg-white/[.05] text-[color:var(--muted)] ring-1 ring-inset ring-white/10 transition hover:bg-white/[.1] hover:text-[color:var(--text)] disabled:opacity-50"
                              title={t('friends.decline')}
                            >
                              <X size={13} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {outgoing.length > 0 && (
                    <div>
                      <p className="eyebrow mb-1.5">{t('friends.outgoing')}</p>
                      <ul className="space-y-1.5">
                        {outgoing.map((name) => (
                          <li key={name} className="flex items-center gap-2.5 rounded-xl border border-[color:var(--border)] bg-white/[.03] px-2.5 py-2">
                            <Avatar name={name} size={30} />
                            <span className="min-w-0 flex-1 truncate text-xs font-bold">{name}</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => friendAction(() => api.friendsDecline(serverUrl, name))}
                              className="rounded-lg px-2 py-1 text-[9px] font-bold uppercase tracking-[.1em] text-[color:var(--muted)] transition hover:bg-white/[.06] hover:text-[color:var(--text)] disabled:opacity-50"
                            >
                              {t('friends.cancel')}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {query.trim().length < 3 && incoming.length === 0 && outgoing.length === 0 && (
                    <p className="rounded-xl border border-dashed border-[color:var(--border)] px-3 py-6 text-center text-[11px] leading-relaxed text-[color:var(--muted)]">
                      {t('friends.addEmpty')}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="panel-hd shrink-0 !py-2.5">
                  <div className="flex items-center gap-2">
                    <p className="eyebrow">{t('friends.list')}</p>
                    <span className="rounded-full bg-white/[.06] px-1.5 py-0.5 text-[9px] font-bold text-[color:var(--muted)]">
                      {friends.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={refreshState}
                    className="grid h-7 w-7 place-items-center rounded-lg text-[color:var(--muted)] transition hover:bg-white/[.06] hover:text-[color:var(--text)]"
                    title={t('friends.refresh')}
                  >
                    <RefreshCw size={13} />
                  </button>
                </div>
                {friends.length > 0 && (
                  <div className="shrink-0 border-b border-[color:var(--border)] px-2.5 py-2">
                    <div className="relative">
                      <Search size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[color:var(--muted-2)]" />
                      <input
                        value={friendFilter}
                        onChange={(e) => setFriendFilter(e.target.value)}
                        placeholder={t('friends.list') + '...'}
                        className="field !h-8 !rounded-lg !pl-7 !pr-7 !text-[11px]"
                      />
                      {friendFilter && (
                        <button
                          type="button"
                          onClick={() => setFriendFilter('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[color:var(--muted-2)] hover:text-white"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                )}
                <div className="min-h-0 flex-1 overflow-y-auto p-2">
                  {loading && !state ? (
                    <p className="flex items-center justify-center gap-2 py-10 text-xs text-[color:var(--muted)]">
                      <Loader2 size={14} className="animate-spin" /> {t('friends.loading')}
                    </p>
                  ) : friends.length ? (
                    (() => {
                      const q = friendFilter.trim().toLowerCase();
                      const visible = friends.filter((f) => !q || f.name.toLowerCase().includes(q));
                      const onlineList = visible.filter((f) => f.online);
                      const offlineList = visible.filter((f) => !f.online);
                      const renderGroup = (label, list, isOnline) => list.length > 0 && (
                        <div key={label} className="mb-2.5 last:mb-0">
                          <p className="mb-1 flex items-center gap-1.5 px-2 text-[9px] font-black uppercase tracking-[.16em] text-[color:var(--muted-2)]">
                            <span className={`h-1.5 w-1.5 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-zinc-600'}`} />
                            {label} · {list.length}
                          </p>
                          <ul className="space-y-1">
                            {list.map((friend) => {
                              const last = lastOf(friend.name);
                              const unread = unreadOf(friend.name);
                              const isActive = friend.name === active;
                              const srv = serverOf(friend);
                              return (
                                <li key={friend.name}>
                                  <button
                                    type="button"
                                    onClick={() => { setActive(friend.name); setEmojiOpen(false); }}
                                    style={isActive ? { background: 'linear-gradient(110deg, color-mix(in srgb, var(--accent-a) 20%, transparent), rgba(255,255,255,0.03))' } : undefined}
                                    className={`relative flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition-all ${
                                      isActive
                                        ? 'ring-1 ring-inset ring-white/15 shadow-[0_8px_20px_-14px_rgba(0,0,0,.85)]'
                                        : 'hover:bg-white/[.05]'
                                    }`}
                                  >
                                    {isActive && (
                                      <span className="absolute inset-y-2 left-0.5 w-[3px] rounded-full bg-[color:var(--accent-a)] shadow-[0_0_10px_var(--accent-a)]" />
                                    )}
                                    <Avatar name={friend.name} size={36} online={friend.online} avatarVer={friend.avatarVer || 0} avatarData={friend.avatar || ''} serverUrl={serverUrl} />
                                    <span className="min-w-0 flex-1">
                                      <span className="flex items-baseline justify-between gap-2">
                                        <span className="truncate text-xs font-bold text-[color:var(--text)]">{friend.name}</span>
                                        {last && <span className="shrink-0 text-[9px] font-semibold text-[color:var(--muted-2)]">{stampOf(last.at)}</span>}
                                      </span>
                                      {srv && (
                                        <span className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate rounded-md bg-cyan-400/10 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
                                          <Server size={9} className="shrink-0" />
                                          <span className="truncate">{srv}</span>
                                        </span>
                                      )}
                                      <span className="mt-0.5 flex items-center justify-between gap-2">
                                        <span className={`truncate text-[10.5px] ${unread ? 'font-bold text-[color:var(--text)]' : 'text-[color:var(--muted)]'}`}>
                                          {last ? `${last.from === state?.me ? t('friends.you') + ': ' : ''}${previewMessageText(last.text)}` : presenceOf(friend)}
                                        </span>
                                        {unread > 0 && (
                                          <span className="grid h-4 min-w-[16px] shrink-0 place-items-center rounded-full bg-[color:var(--accent-a)] px-1 text-[9px] font-black text-[color:var(--accent-ink)] shadow-[0_0_10px_-2px_var(--accent-a)]">
                                            {unread > 9 ? '9+' : unread}
                                          </span>
                                        )}
                                      </span>
                                    </span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      );
                      return (
                        <div>
                          {renderGroup(t('friends.onlineGroup'), onlineList, true)}
                          {renderGroup(t('friends.offlineGroup'), offlineList, false)}
                          {renderGroup(lang() === 'en' ? 'Other Messages' : 'Diğer Mesajlar', strangers.filter((f) => !q || f.name.toLowerCase().includes(q)), false)}
                        </div>
                      );
                    })()
                  ) : (
                    <div className="px-3 py-10 text-center">
                      <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl border border-dashed border-[color:var(--border)] text-[color:var(--muted-2)]">
                        <Users size={19} />
                      </span>
                      <p className="mt-3 text-xs font-bold">{t('friends.noFriends')}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[color:var(--muted)]">{t('friends.noFriendsDesc')}</p>
                      <button
                        type="button"
                        onClick={() => setAddOpen(true)}
                        className="btn btn-primary mx-auto mt-3 h-8 !px-3 !py-0 text-[10px]"
                      >
                        <UserPlus size={12} /> {t('friends.add')}
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </aside>

          <section className="panel relative flex min-h-0 flex-col overflow-hidden">
            {activeFriend ? (
              <>
                <div className="panel-hd shrink-0 bg-gradient-to-r from-white/[.04] via-transparent to-transparent !py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className={`rounded-xl p-[2px] ${activeFriend.online ? 'bg-gradient-to-br from-emerald-400/50 to-transparent' : 'bg-white/[.06]'}`}>
                      <Avatar name={activeFriend.name} size={38} online={activeFriend.online} avatarVer={activeFriend.avatarVer || 0} avatarData={activeFriend.avatar || ''} serverUrl={serverUrl} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-black tracking-tight">
                          {activeFriend.displayName || activeFriend.name}
                          {activeFriend.displayName && activeFriend.displayName !== activeFriend.name && (
                            <span className="ml-1.5 text-xs font-semibold text-[color:var(--muted)]">@{activeFriend.name}</span>
                          )}
                        </p>
                        {activeFriend.online && (
                          <span className="rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-emerald-300">
                            {t('friends.online')}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[color:var(--muted)]">
                        <span className={`h-1.5 w-1.5 rounded-full ${activeFriend.online ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-zinc-500'}`} />
                        <span>{presenceOf(activeFriend)}</span>
                        {serverOf(activeFriend) && (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => copyServerIp(serverOf(activeFriend))}
                              title={t('friends.copyIp')}
                              className="inline-flex items-center gap-1 rounded-full border border-cyan-300/25 bg-cyan-400/10 px-2 py-0.5 text-[9.5px] font-bold text-cyan-200 transition hover:bg-cyan-400/20"
                            >
                              <Server size={10} />
                              <span>{t('friends.playingOn')}: {serverOf(activeFriend)}</span>
                              {copiedIp === serverOf(activeFriend) ? <Check size={9} className="text-emerald-300" /> : <Copy size={9} />}
                            </button>
                            {selected && onPlay && (
                              <button
                                type="button"
                                disabled={launching}
                                onClick={() => onPlay(selected.id, serverOf(activeFriend))}
                                title={t('friends.joinDirectTip')}
                                className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[9.5px] font-black text-emerald-200 ring-1 ring-inset ring-emerald-300/30 transition hover:bg-emerald-400/30 disabled:opacity-45"
                              >
                                <Play size={9} />
                                {t('friends.joinBtn')}
                              </button>
                            )}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewFriend(activeFriend)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[.05] px-2.5 text-[10px] font-bold text-zinc-200 transition hover:border-[color:var(--accent-a)]/40 hover:bg-white/[.1] hover:text-white"
                      title={t('friends.preview3dTip')}
                    >
                      <Eye size={13} className="text-[color:var(--accent-b)]" />
                      <span className="hidden sm:inline">{t('friends.preview3d')}</span>
                    </button>
                    <span
                      title={`${encAlgo} · vault.dat, sessions.dat, chat.dat`}
                      className="hidden items-center gap-1 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-1 text-[9px] font-bold text-emerald-200 sm:inline-flex"
                    >
                      <Lock size={10} />
                      DPAPI
                    </span>
                    <button
                      type="button"
                      onClick={removeFriend}
                      disabled={busy}
                      className="grid h-8 w-8 place-items-center rounded-lg border border-transparent text-[color:var(--muted)] transition hover:border-rose-400/25 hover:bg-rose-500/15 hover:text-rose-200 disabled:opacity-50"
                      title={t('friends.remove')}
                    >
                      <UserMinus size={15} />
                    </button>
                  </div>
                </div>

                <div
                  ref={scroller}
                  className="relative min-h-0 flex-1 overflow-y-auto px-4 py-4"
                  style={{
                    backgroundImage:
                      'radial-gradient(circle at 85% 15%, color-mix(in srgb, var(--accent-a) 7%, transparent), transparent 45%), radial-gradient(rgba(255,255,255,0.035) 1px, transparent 1px)',
                    backgroundSize: '100% 100%, 20px 20px',
                  }}
                >
                  {messages.length ? (
                    <div className="space-y-1">
                      {(() => {
                        const lastFriendAt = messages.reduce(
                          (max, m) => (m.from !== meName ? Math.max(max, Number(m.at) || 0) : max),
                          0,
                        );
                        const friendReadWatermark = Math.max(
                          lastFriendAt,
                          Number(activeFriend?.readAt || activeFriend?.seenAt || 0),
                          activeFriend?.online ? Date.now() : Number(activeFriend?.lastSeen || 0),
                        );
                        return messages.map((message, index) => {
                        const mine = message.from === meName;
                        const seen = mine && !message.failed && !message.pending && (
                          Boolean(message.read || message.seen || message.readAt)
                          || friendReadWatermark >= (Number(message.at) || 0)
                        );
                        const previous = messages[index - 1];
                        const next = messages[index + 1];
                        const newDay = !previous || dayOf(previous.at) !== dayOf(message.at);
                        const samePrev = !newDay && previous && previous.from === message.from && (message.at - previous.at) < 180_000;
                        const sameNext = next && dayOf(next.at) === dayOf(message.at) && next.from === message.from && (next.at - message.at) < 180_000;
                        const bubbleRadius = mine
                          ? `${samePrev ? 'rounded-tr-md' : 'rounded-tr-2xl'} ${sameNext ? 'rounded-br-md' : 'rounded-br-sm'} rounded-l-2xl`
                          : `${samePrev ? 'rounded-tl-md' : 'rounded-tl-2xl'} ${sameNext ? 'rounded-bl-md' : 'rounded-bl-sm'} rounded-r-2xl`;
                        return (
                          <div key={message.id} className={samePrev ? 'mt-0.5' : 'mt-3 first:mt-0'}>
                            {newDay && (
                              <div className="my-4 flex items-center gap-3">
                                <span className="h-px flex-1 bg-white/[.07]" />
                                <span className="rounded-full border border-white/[.08] bg-[color:var(--surface-2)]/90 px-3 py-0.5 text-[9px] font-bold uppercase tracking-[.16em] text-[color:var(--muted)]">
                                  {dayOf(message.at)}
                                </span>
                                <span className="h-px flex-1 bg-white/[.07]" />
                              </div>
                            )}
                            <div className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}>
                              {!mine && (
                                <div className="w-6 shrink-0">
                                  {!sameNext && <Avatar name={message.from} size={24} avatarVer={activeFriend?.avatarVer || 0} avatarData={activeFriend?.avatar || ''} serverUrl={serverUrl} />}
                                </div>
                              )}
                              {(() => {
                                const inviteServer = parseInvite(message.text);
                                const sharedProfile = parseProfileShare(message.text);
                                if (sharedProfile) {
                                  const st = installStatus[sharedProfile.code];
                                  return (
                                    <div className={`max-w-[82%] min-w-[245px] overflow-hidden rounded-2xl border p-3 shadow-[0_12px_28px_-14px_rgba(0,0,0,.9)] backdrop-blur-xl ${
                                      mine
                                        ? 'border-emerald-300/35 bg-[linear-gradient(145deg,rgba(16,185,129,.20),rgba(15,18,26,.95))] text-white'
                                        : 'border-violet-300/30 bg-[linear-gradient(145deg,rgba(139,92,246,.18),rgba(18,22,32,.95))] text-white'
                                    }`}>
                                      <div className="flex items-center gap-2 text-[9.5px] font-black uppercase tracking-[.16em] text-emerald-200">
                                        <Package size={12} />
                                        <span>{lang() === 'en' ? 'Shared Profile / Modpack' : 'Paylaşılan Profil / Modpack'}</span>
                                      </div>
                                      <p className="mt-1.5 truncate text-sm font-black tracking-tight text-white">{sharedProfile.name}</p>
                                      <p className="mt-0.5 text-[11px] text-zinc-300">
                                        {sharedProfile.loader === 'fabric' ? 'Fabric' : 'Vanilla'}
                                        {sharedProfile.mc ? ` · ${sharedProfile.mc}` : ''}
                                        {sharedProfile.mods > 0 ? ` · ${sharedProfile.mods} mod` : ''}
                                      </p>
                                      <div className="mt-2.5 flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          disabled={Boolean(installingCode)}
                                          onClick={() => installSharedProfileFromDm(sharedProfile.code)}
                                          className="btn btn-primary h-7 flex-1 !px-2.5 !py-0 text-[10px] font-black uppercase tracking-[.08em] disabled:opacity-50"
                                        >
                                          {installingCode === sharedProfile.code
                                            ? <Loader2 size={11} className="animate-spin" />
                                            : <Download size={11} />}
                                          {installingCode === sharedProfile.code
                                            ? (st?.text || '...')
                                            : (lang() === 'en' ? 'Install Profile' : 'Profili Kur')}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => copyServerIp(sharedProfile.code)}
                                          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/15 bg-white/[.06] text-zinc-200 transition hover:bg-white/[.14]"
                                          title={sharedProfile.code}
                                        >
                                          {copiedIp === sharedProfile.code ? <Check size={12} className="text-emerald-300" /> : <Copy size={12} />}
                                        </button>
                                      </div>
                                      {st && !st.busy && (
                                        <p className={`mt-1.5 text-[10px] font-semibold ${st.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
                                          {st.text}
                                        </p>
                                      )}
                                      <p className="mt-2 flex items-center justify-between gap-2 text-[9px] font-semibold text-zinc-400">
                                        <code className="tracking-wider text-zinc-300">{sharedProfile.code}</code>
                                        <span className="inline-flex items-center gap-1">
                                          <span>{message.failed ? t('friends.sendFailed') : message.pending ? t('friends.sending') : clockOf(message.at)}</span>
                                          {mine && !message.failed && !message.pending && (
                                            seen
                                              ? <CheckCheck size={12} strokeWidth={2.6} className="text-sky-300" title={t('friends.seen')} />
                                              : <Check size={11} strokeWidth={2.6} className="opacity-70" title={t('friends.sent')} />
                                          )}
                                        </span>
                                      </p>
                                    </div>
                                  );
                                }
                                if (inviteServer) {
                                  return (
                                    <div className={`max-w-[80%] min-w-[230px] overflow-hidden rounded-2xl border p-3 shadow-[0_12px_28px_-14px_rgba(0,0,0,.9)] backdrop-blur-xl ${
                                      mine
                                        ? 'border-[color:var(--accent-a)]/40 bg-[linear-gradient(145deg,color-mix(in_srgb,var(--accent-a)_22%,rgba(22,25,34,.95)),rgba(15,18,26,.95))] text-white'
                                        : 'border-cyan-300/25 bg-[linear-gradient(145deg,rgba(34,211,238,.12),rgba(18,22,32,.95))] text-white'
                                    }`}>
                                      <div className="flex items-center gap-2 text-[9.5px] font-black uppercase tracking-[.16em] text-cyan-200">
                                        <Server size={12} />
                                        <span>{t('friends.serverInvite')}</span>
                                      </div>
                                      <p className="mt-1.5 truncate text-sm font-black tracking-tight text-white">{inviteServer}</p>
                                      <div className="mt-2.5 flex items-center gap-1.5">
                                        {selected && onPlay && (
                                          <button
                                            type="button"
                                            disabled={launching}
                                            onClick={() => onPlay(selected.id, inviteServer)}
                                            className="btn btn-primary h-7 flex-1 !px-2.5 !py-0 text-[10px] font-black uppercase tracking-[.1em]"
                                          >
                                            <Play size={11} />
                                            {t('friends.playAndConnect')}
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => copyServerIp(inviteServer)}
                                          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/15 bg-white/[.06] text-zinc-200 transition hover:bg-white/[.14]"
                                          title={t('friends.copyIp')}
                                        >
                                          {copiedIp === inviteServer ? <Check size={12} className="text-emerald-300" /> : <Copy size={12} />}
                                        </button>
                                      </div>
                                      <p className="mt-2 flex items-center justify-end gap-1 text-[9px] font-semibold text-zinc-400">
                                        <span>{message.failed ? t('friends.sendFailed') : message.pending ? t('friends.sending') : clockOf(message.at)}</span>
                                        {mine && !message.failed && !message.pending && (
                                          seen
                                            ? <CheckCheck size={12} strokeWidth={2.6} className="text-sky-300" title={t('friends.seen')} />
                                            : <Check size={11} strokeWidth={2.6} className="opacity-70" title={t('friends.sent')} />
                                        )}
                                      </p>
                                    </div>
                                  );
                                }
                                return (
                                  <div
                                    className={`group relative max-w-[74%] px-3.5 py-2 text-[13px] shadow-[0_6px_18px_-12px_rgba(0,0,0,.85)] transition-transform ${bubbleRadius} ${
                                      mine
                                        ? 'bg-gradient-to-br from-[color:var(--accent-a)] to-[color:var(--accent-b)] text-[color:var(--accent-ink)]'
                                        : 'border border-white/[.09] bg-[color:var(--surface-3)]/95 text-[color:var(--text)] backdrop-blur-md'
                                    }`}
                                  >
                                    <p className="whitespace-pre-wrap break-words leading-relaxed">{message.text}</p>
                                    <p className={`mt-1 flex items-center justify-end gap-1 text-[9px] font-semibold ${mine ? 'opacity-75' : 'text-[color:var(--muted-2)]'}`}>
                                      <span>
                                        {message.failed ? t('friends.sendFailed') : message.pending ? t('friends.sending') : clockOf(message.at)}
                                      </span>
                                      {mine && !message.failed && !message.pending && (
                                        seen
                                          ? <CheckCheck size={12} strokeWidth={2.6} className="text-sky-900/95" title={t('friends.seen')} />
                                          : <Check size={11} strokeWidth={2.6} className="opacity-70" title={t('friends.sent')} />
                                      )}
                                    </p>
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                        );
                        });
                      })()}
                    </div>
                  ) : (
                    <div className="grid h-full place-items-center px-6 text-center">
                      <div className="max-w-xs rounded-2xl border border-white/[.08] bg-white/[.025] px-6 py-7 backdrop-blur-md">
                        <div className="mx-auto flex justify-center">
                          <Avatar name={activeFriend.name} size={52} online={activeFriend.online} avatarVer={activeFriend.avatarVer || 0} avatarData={activeFriend.avatar || ''} serverUrl={serverUrl} />
                        </div>
                        <p className="mt-3 text-sm font-black">{t('friends.startTitle', { name: activeFriend.name })}</p>
                        <p className="mt-1 text-xs leading-relaxed text-[color:var(--muted)]">{t('friends.startDesc')}</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="relative shrink-0 border-t border-[color:var(--border)] bg-[color:var(--surface-2)]/70 p-3 backdrop-blur-md">
                  {inviteOpen && (
                    <form onSubmit={sendInvite} className="mb-2 flex items-center gap-2 rounded-xl border border-cyan-300/25 bg-cyan-950/35 p-2">
                      <Server size={14} className="shrink-0 text-cyan-300" />
                      <input
                        autoFocus
                        value={inviteIp}
                        onChange={(e) => setInviteIp(e.target.value)}
                        maxLength={128}
                        placeholder={t('friends.invitePh')}
                        className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-zinc-400 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={sending || inviteIp.trim().length < 3}
                        className="rounded-lg bg-cyan-400 px-2.5 py-1 text-[10px] font-black text-slate-950 transition hover:brightness-110 disabled:opacity-40"
                      >
                        {t('friends.sendInvite')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setInviteOpen(false)}
                        className="grid h-6 w-6 place-items-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white"
                      >
                        <X size={12} />
                      </button>
                    </form>
                  )}
                  {emojiOpen && (
                    <div className="mb-2 flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[color:var(--surface-3)]/95 p-1.5 shadow-xl">
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setText((prev) => `${prev}${emoji}`.slice(0, 500));
                            inputRef.current?.focus();
                          }}
                          className="grid h-8 w-8 place-items-center rounded-lg text-base transition hover:scale-110 hover:bg-white/10"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                  <form onSubmit={send} className="flex items-center gap-2 rounded-2xl border border-white/[.10] bg-[color:var(--surface-3)]/85 p-1.5 pl-2 transition focus-within:border-[color:var(--accent-a)] focus-within:ring-2 focus-within:ring-[color:var(--accent-a)]/20">
                    <button
                      type="button"
                      onClick={() => { setEmojiOpen((v) => !v); setInviteOpen(false); }}
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl transition ${
                        emojiOpen
                          ? 'bg-[color:var(--accent-a)]/20 text-[color:var(--accent-a)]'
                          : 'text-[color:var(--muted)] hover:bg-white/[.07] hover:text-white'
                      }`}
                      title="Emoji"
                    >
                      <Smile size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => { setInviteOpen((v) => !v); setEmojiOpen(false); }}
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl transition ${
                        inviteOpen
                          ? 'bg-cyan-400/20 text-cyan-300'
                          : 'text-[color:var(--muted)] hover:bg-white/[.07] hover:text-cyan-200'
                      }`}
                      title={t('friends.inviteTip')}
                    >
                      <Server size={15} />
                    </button>
                    <input
                      ref={inputRef}
                      value={text}
                      onChange={(event) => setText(event.target.value)}
                      maxLength={500}
                      placeholder={t('friends.placeholder', { name: activeFriend.name })}
                      className="min-w-0 flex-1 bg-transparent px-1 text-[13px] text-[color:var(--text)] placeholder:text-[color:var(--muted-2)] focus:outline-none"
                    />
                    {text.length > 380 && (
                      <span className="shrink-0 pr-1 text-[9.5px] font-bold text-amber-300">
                        {500 - text.length}
                      </span>
                    )}
                    <button
                      type="submit"
                      disabled={!text.trim() || sending}
                      className="grid h-8 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[color:var(--accent-a)] to-[color:var(--accent-b)] text-[color:var(--accent-ink)] shadow-[0_6px_16px_-6px_var(--accent-a)] transition hover:brightness-110 disabled:opacity-35 disabled:shadow-none"
                      title={t('friends.send')}
                    >
                      {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                    </button>
                  </form>
                </div>
              </>
            ) : (
              <div className="grid min-h-0 flex-1 place-items-center p-8 text-center">
                <div className="max-w-sm rounded-2xl border border-white/[.08] bg-white/[.02] px-7 py-8">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-3)] text-[color:var(--accent-a)]">
                    <MessageSquare size={24} />
                  </span>
                  <h3 className="mt-4 text-base font-black">{t('friends.pick')}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--muted)]">{t('friends.pickDesc')}</p>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {previewFriend && (
        <div
          onClick={() => setPreviewFriend(null)}
          className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass relative w-full max-w-sm overflow-hidden rounded-3xl border border-white/15 bg-[#151821]/95 p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Avatar name={previewFriend.name} size={36} online={previewFriend.online} avatarVer={previewFriend.avatarVer || 0} avatarData={previewFriend.avatar || ''} serverUrl={serverUrl} />
                <div>
                  <p className="text-sm font-black text-white">{previewFriend.name}</p>
                  <p className="text-[10px] text-zinc-400">{presenceOf(previewFriend)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewFriend(null)}
                className="grid h-8 w-8 place-items-center rounded-xl bg-white/[.06] text-zinc-300 hover:bg-white/[.12] hover:text-white"
              >
                <X size={15} />
              </button>
            </div>
            <div className="relative mt-4 h-[310px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[radial-gradient(ellipse_at_50%_75%,color-mix(in_srgb,var(--accent-a)_18%,transparent),rgba(10,12,18,.95))]">
              {friendCosmetics.loading ? (
                <div className="grid h-full place-items-center text-xs text-zinc-400">
                  <Loader2 size={20} className="animate-spin text-[color:var(--accent-a)]" />
                </div>
              ) : (
                <CharacterViewer
                  username={previewFriend.name}
                  skinUrl={friendCosmetics.skin}
                  capeUrl={friendCosmetics.cape}
                  showCape={Boolean(friendCosmetics.cape)}
                  autoRotate
                  zoom={0.82}
                />
              )}
            </div>
            <p className="mt-3 text-center text-[10px] text-zinc-400">
              {friendCosmetics.cape ? t('friends.sharedCapeActive') : t('friends.sharedCapeNone')}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
