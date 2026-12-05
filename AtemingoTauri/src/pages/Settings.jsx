import { useEffect, useState } from 'react';
import { Check, Loader2, Wrench } from 'lucide-react';
import { api } from '../lib/api';
import { DEFAULTS, THEMES, getSettings, saveSettings } from '../lib/settings';
import { appVersion } from '../lib/tauri';
import { t, lang } from '../lib/i18n';
import { DISCORD_INVITE, DOWNLOAD_URL } from '../lib/links';

// Basit açık/kapalı anahtarı.
function Toggle({ checked, onChange, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-40 ${checked ? 'bg-accent-500' : 'bg-white/15'}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

function Section({ title, children, id, className = '' }) {
  return (
    <section id={id} className={`glass min-w-0 rounded-2xl px-5 py-2 ${className}`}>
      <h3 className="pb-2 pt-4 font-bold">{title}</h3>
      <div className="divide-y divide-white/10">{children}</div>
    </section>
  );
}

function Row({ title, desc, children }) {
  return (
    <div className="flex flex-col items-start gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {desc && <p className="max-w-xl text-xs leading-relaxed text-zinc-400">{desc}</p>}
      </div>
      <div className="flex max-w-full shrink-0 items-center gap-3">{children}</div>
    </div>
  );
}

const input = 'rounded-xl bg-[color:var(--surface)] px-3 py-2 text-sm text-white outline-none ring-1 ring-white/10 focus:ring-accent-500';

export default function Settings({ onNavigate, selected, account }) {
  const [s, setS] = useState(getSettings);
  const [version, setVersion] = useState('');
  const [report, setReport] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportMessage, setReportMessage] = useState('');
  const [repairBusy, setRepairBusy] = useState(false);
  const [repairReport, setRepairReport] = useState(null);

  useEffect(() => {
    appVersion().then((v) => { if (v) setVersion(v); });
  }, []);

  // Başlık çubuğundan ya da kısayoldan değişen ayarlar bu sayfaya da yansısın.
  useEffect(() => {
    const h = () => setS(getSettings());
    addEventListener('settings-change', h);
    return () => removeEventListener('settings-change', h);
  }, []);

  // Her değişiklik anında kaydedilir.
  function set(key, value) {
    const next = saveSettings({ ...s, [key]: value });
    setS(next);
  }

  async function sendReport() {
    setReportBusy(true);
    setReportMessage('');
    try {
      await api.sendBugReport(report, version, account?.name || '');
      setReport('');
      setReportMessage(t('bugReport.sent'));
    } catch (e) {
      setReportMessage(String(e));
    } finally {
      setReportBusy(false);
    }
  }

  async function runAutoRepair() {
    if (repairBusy) return;
    setRepairBusy(true);
    setRepairReport(null);
    try {
      const res = await api.autoRepair(selected?.dir || null, selected?.mc_version || null);
      setRepairReport({
        ok: true,
        checked: Number(res?.checked) || 0,
        fixed: Array.isArray(res?.fixed) ? res.fixed : [],
      });
    } catch (e) {
      setRepairReport({ ok: false, error: String(e), fixed: [] });
    } finally {
      setRepairBusy(false);
    }
  }

  const ramGb = (s.ramMb / 1024).toFixed(s.ramMb % 1024 ? 1 : 0);

  return (
    <div className="space-y-4 pb-4">
      <div className="relative overflow-hidden rounded-2xl border border-white/10 hero-panel px-6 py-5">
        <div className="absolute -right-10 -top-20 h-48 w-48 rounded-full border border-white/10" />
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-cyan-200/80">{t('set.eyebrow')}</p>
        <h2 className="text-2xl font-black">{t('set.title')}</h2>
        <p className="mt-1 max-w-2xl text-sm text-zinc-400">{t('set.desc')}</p>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
      <Section title={t('set.appearance')}>
        <Row title={t('set.theme')} desc={t('set.themeDesc')}>
          <span className="mr-1 hidden text-xs font-semibold text-zinc-300 sm:inline">
            {s.customAccent ? t('set.customColor') : t(`theme.${s.theme ?? 'aurora'}`)}
          </span>
          <div className="flex items-center gap-2">
            {Object.entries(THEMES).map(([id, theme]) => {
              const active = !s.customAccent && s.theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    const next = saveSettings({ ...s, theme: id, customAccent: '' });
                    setS(next);
                  }}
                  title={t(`theme.${id}`)}
                  aria-label={t(`theme.${id}`)}
                  aria-pressed={active}
                  className={`relative grid h-9 w-9 place-items-center rounded-full ring-1 ring-inset ring-white/20 transition-transform hover:scale-110 ${
                    active ? 'scale-105 ring-2 ring-white/90' : ''
                  }`}
                  style={{ background: `linear-gradient(135deg, ${theme.a}, ${theme.b})` }}
                >
                  {active && <Check size={13} className="text-[color:var(--accent-ink)]" strokeWidth={3.5} />}
                </button>
              );
            })}
            <label
              title={t('set.customColorTip')}
              className={`relative grid h-9 w-9 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed transition-transform hover:scale-110 ${
                s.customAccent ? 'scale-105 border-white ring-2 ring-white/90' : 'border-white/35 bg-white/5'
              }`}
              style={s.customAccent ? { background: s.customAccent } : undefined}
            >
              <span className="pointer-events-none text-xs font-black text-white drop-shadow">+</span>
              <input
                type="color"
                value={s.customAccent || '#f2c94c'}
                onChange={(e) => set('customAccent', e.target.value)}
                aria-label={t('set.customColor')}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
          </div>
        </Row>
        <Row title={t('set.newYearTheme')} desc={t('set.newYearThemeDesc')}>
          <Toggle checked={s.newYearTheme !== false} onChange={(v) => set('newYearTheme', v)} />
        </Row>
      </Section>

      <Section title={t('set.language')}>
        <Row title={t('set.language')} desc={t('set.languageDesc')}>
          <div className="inline-flex items-center gap-1 rounded-2xl border border-white/10 bg-white/[.04] p-1">
            {[
              { code: 'tr', tag: 'TR', label: 'Türkçe' },
              { code: 'en', tag: 'EN', label: 'English' },
            ].map((opt) => {
              const active = (s.lang || 'tr') === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => set('lang', opt.code)}
                  aria-pressed={active}
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-[color:var(--accent-a)] text-[color:var(--accent-ink)] shadow-[0_0_16px_var(--accent-glow)]'
                      : 'text-zinc-300 hover:bg-white/[.06] hover:text-white'
                  }`}
                >
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[9px] font-black tracking-wider ${
                      active ? 'bg-black/20 text-[color:var(--accent-ink)]' : 'bg-white/[.08] text-zinc-400'
                    }`}
                  >
                    {opt.tag}
                  </span>
                  <span>{opt.label}</span>
                  {active && <Check size={13} strokeWidth={3} />}
                </button>
              );
            })}
          </div>
        </Row>
      </Section>

      <Section title={t('set.friends')} id="cosmetic-sharing-settings">
        <Row title={t('set.friendServer')} desc={t('set.friendServerDesc')}>
          <span className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs font-semibold text-emerald-300 ring-1 ring-white/10">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {t('set.friendServerAuto')}
          </span>
        </Row>
      </Section>

      <Section title={t('bugReport.title')}>
        <Row title="Atemingo Discord" desc={t('bugReport.targetHint')}>
          <span className="rounded-xl bg-white/5 px-3 py-2 text-xs font-semibold text-cyan-200">#hata-bildir</span>
        </Row>
        <Row title={t('bugReport.description')} desc={t('bugReport.privacy')}>
          <textarea
            value={report}
            onChange={(e) => setReport(e.target.value)}
            maxLength={1600}
            rows={3}
            placeholder={t('bugReport.placeholder')}
            aria-label={t('bugReport.description')}
            className={`${input} w-64 max-w-[70vw] resize-y`}
          />
        </Row>
        <Row title={t('bugReport.sendHint')}>
          <button
            type="button"
            onClick={sendReport}
            disabled={reportBusy || !report.trim()}
            className="rounded-xl bg-[color:var(--accent-a)] px-4 py-2 text-sm font-bold text-[color:var(--accent-ink)] transition hover:brightness-105 disabled:opacity-50"
          >
            {reportBusy ? t('bugReport.sending') : t('bugReport.send')}
          </button>
        </Row>
        {reportMessage && (
          <p role="status" className={`py-3 text-xs ${reportMessage === t('bugReport.sent') ? 'text-emerald-200' : 'text-red-200'}`}>
            {reportMessage}
          </p>
        )}
      </Section>

      <Section title={t('set.community')}>
        <Row title={t('set.discordJoin')} desc={t('set.discordJoinDesc')}>
          <button
            type="button"
            onClick={() => api.openUrl(DISCORD_INVITE).catch(() => {})}
            className="rounded-xl bg-[color:var(--accent-a)] px-4 py-2 text-sm font-bold text-[color:var(--accent-ink)] transition hover:brightness-105"
          >
            {t('set.join')}
          </button>
        </Row>
        <Row title={t('set.downloadPage')} desc={t('set.downloadPageDesc')}>
          <button
            type="button"
            onClick={() => api.openUrl(DOWNLOAD_URL).catch(() => {})}
            className="rounded-xl bg-white/10 px-4 py-2 text-sm font-bold text-white ring-1 ring-inset ring-white/15 transition hover:bg-white/20"
          >
            {t('set.openSite')}
          </button>
        </Row>
      </Section>

      <Section title={t('set.perf')}>
        <Row title={t('perf.mode')} desc={t('perf.modeDesc')}>
          <Toggle checked={s.perfMode === true} onChange={(v) => set('perfMode', v)} />
        </Row>
        <Row title={t('set.ram')} desc={`${ramGb} GB`}>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={2048}
              max={16384}
              step={512}
              value={s.ramMb}
              onChange={(e) => set('ramMb', Number(e.target.value))}
              className="w-36 accent-[var(--accent-a)] sm:w-44"
            />
            <button
              type="button"
              onClick={() => {
                const sysGb = Number(navigator.deviceMemory) || 8;
                const recMb = sysGb >= 16 ? 6144 : sysGb >= 8 ? 4096 : 3072;
                set('ramMb', recMb);
              }}
              title={t('set.smartRamTip')}
              className="shrink-0 rounded-lg border border-white/12 bg-white/[.06] px-2.5 py-1.5 text-[10px] font-bold text-zinc-200 transition hover:border-[color:var(--accent-a)]/50 hover:bg-white/[.12] hover:text-white"
            >
              {t('set.smartRam')}
            </button>
          </div>
        </Row>
        <Row title={t('perf.title')} desc={t('set.perfCenterDesc')}>
          <button
            type="button"
            onClick={() => onNavigate?.('performance')}
            className="rounded-xl bg-[color:var(--accent-a)] px-4 py-2 text-sm font-bold text-[color:var(--accent-ink)] transition hover:brightness-105"
          >
            {t('perf.open')}
          </button>
        </Row>
      </Section>

      <Section title={t('set.discordSection')}>
        <Row title={t('set.discordRpc')} desc={t('set.discordRpcDesc')}>
          <Toggle checked={s.discordRpc} onChange={(v) => set('discordRpc', v)} />
        </Row>
        <Row title={t('set.greeting')} desc={t('set.greetingDesc')}>
          <Toggle checked={s.greetingSound} onChange={(v) => set('greetingSound', v)} />
        </Row>
        <Row title={t('set.uiSounds')} desc={t('set.uiSoundsDesc')}>
          <Toggle checked={s.uiSounds !== false} onChange={(v) => set('uiSounds', v)} />
        </Row>
        <Row title={t('set.brandMod')} desc={t('set.brandModDesc')}>
          <Toggle checked={s.brandMod === true} onChange={(v) => set('brandMod', v)} />
        </Row>
        <Row title={t('set.closeOnLaunch')} desc={t('set.closeOnLaunchDesc')}>
          <Toggle checked={s.closeOnLaunch} onChange={(v) => set('closeOnLaunch', v)} />
        </Row>
      </Section>

      <Section title={t('set.notifySection')}>
        <Row title={t('set.desktopNotify')} desc={t('set.desktopNotifyDesc')}>
          <Toggle checked={s.desktopNotifications !== false} onChange={(v) => set('desktopNotifications', v)} />
        </Row>
        <Row title={t('set.backgroundNotify')} desc={t('set.backgroundNotifyDesc')}>
          <Toggle checked={s.backgroundNotifications === true} onChange={(v) => set('backgroundNotifications', v)} />
        </Row>
      </Section>

      <Section title={t('set.advanced')}>
        <Row
          title={lang() === 'en' ? 'Automatic Error Fixer' : 'Otomatik Hata Çözücü'}
          desc={lang() === 'en'
            ? 'Automatically repairs broken Java (jvm.cfg), corrupt natives, half-downloaded files, options.txt, and incompatible Forge mods in Fabric profiles.'
            : 'Bozuk/yarım Java (jvm.cfg), eski natives, 0 baytlık indirmeler, bozuk options.txt ve Fabric profilindeki yanlış Forge modlarını tek tıkla onarır.'}
        >
          <button
            type="button"
            onClick={runAutoRepair}
            disabled={repairBusy}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 transition hover:brightness-110 disabled:opacity-50"
          >
            {repairBusy ? <Loader2 size={14} className="animate-spin" /> : <Wrench size={14} />}
            {repairBusy
              ? (lang() === 'en' ? 'Scanning...' : 'Taranıyor...')
              : (lang() === 'en' ? 'Scan & Auto-Fix' : 'Tara ve Otomatik Onar')}
          </button>
        </Row>
        {repairReport && (
          <div className="py-3">
            {!repairReport.ok ? (
              <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {repairReport.error}
              </p>
            ) : repairReport.fixed.length > 0 ? (
              <ul className="space-y-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-xs text-emerald-100">
                {repairReport.fixed.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Check size={13} className="mt-0.5 shrink-0 text-emerald-300" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                <Check size={14} className="shrink-0 text-emerald-300" />
                {lang() === 'en'
                  ? `All ${repairReport.checked} checks passed — no broken files found!`
                  : `${repairReport.checked} kontrol tamamlandı — bozuk dosya bulunmadı!`}
              </p>
            )}
          </div>
        )}
        <Row title={t('set.autoUpdate')} desc={t('set.autoUpdateDesc')}>
          <Toggle checked={s.autoUpdate !== false} onChange={(v) => set('autoUpdate', v)} />
        </Row>
        <Row title={t('set.silentUpdate')} desc={t('set.silentUpdateDesc')}>
          <Toggle checked={s.silentUpdate === true} onChange={(v) => set('silentUpdate', v)} />
        </Row>
        <Row title={t('set.dpapiTitle')} desc={t('set.dpapiDesc')}>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {t('set.dpapiActive')}
          </span>
        </Row>
        <Row title={t('set.fullscreen')}>
          <Toggle checked={s.fullscreen} onChange={(v) => set('fullscreen', v)} />
        </Row>
        <Row title={t('set.windowSize')} desc={t('set.windowSizeDesc')}>
          <input
            type="number"
            min={640}
            value={s.width}
            onChange={(e) => set('width', Number(e.target.value) || DEFAULTS.width)}
            className={`${input} w-24`}
          />
          <span className="text-zinc-500">×</span>
          <input
            type="number"
            min={480}
            value={s.height}
            onChange={(e) => set('height', Number(e.target.value) || DEFAULTS.height)}
            className={`${input} w-24`}
          />
        </Row>
        <Row title={t('set.jvm')} desc={t('set.jvmDesc')}>
          <input
            value={s.jvmArgs}
            onChange={(e) => set('jvmArgs', e.target.value)}
            placeholder="-XX:+UseG1GC"
            className={`${input} w-56 max-w-[70vw]`}
          />
        </Row>
      </Section>

      </div>

      <p className="pt-2 text-center text-xs text-zinc-500">ATEMINGO LAUNCHER · {version ? `v${version}` : ''}</p>
    </div>
  );
}
