import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award, Check, ChevronDown, ChevronRight, Compass, Home, Images, Layers, Loader2, MessagesSquare, Play, Plus, Puzzle,
  Search, Server, Settings as SettingsIcon, Shirt, UserRound,
} from 'lucide-react';
import { t } from '../lib/i18n';
import { api } from '../lib/api';
import { saveOwnAvatar, useOwnAvatar } from '../lib/avatarCache';
import { getSettings } from '../lib/settings';
import { isTauri } from '../lib/tauri';
import ProfileAvatar from './ProfileAvatar';

export const NAV_ORDER = ['home', 'versions', 'servers', 'mods', 'discover', 'friends', 'cape', 'screenshots', 'card', 'settings'];

const shortcutOf = (id) => (NAV_ORDER.indexOf(id) + 1) % 10;

const items = () => [
  { id: 'home', label: t('nav.home'), Icon: Home },
  { id: 'versions', label: t('nav.profiles'), Icon: Layers },
  { id: 'servers', label: t('nav.serversShort'), Icon: Server },
  { id: 'mods', label: t('nav.content'), Icon: Puzzle },
  { id: 'discover', label: t('nav.modrinth'), Icon: Compass },
  { id: 'friends', label: t('nav.friends'), Icon: MessagesSquare },
  { id: 'cape', label: t('nav.cape'), Icon: Shirt },
  { id: 'screenshots', label: t('nav.screenshotsShort'), Icon: Images },
  { id: 'card', label: t('nav.card'), Icon: Award },
  { id: 'settings', label: t('nav.settings'), Icon: SettingsIcon },
];

function DockTab({ id, label, Icon, page, onNavigate }) {
  const active = page === id;
  return (
    <motion.button
      type="button"
      onClick={() => onNavigate(id)}
      title={`${label} · Ctrl+${shortcutOf(id)}`}
      aria-current={active ? 'page' : undefined}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.94 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
      className={`group relative flex h-[60px] w-[44px] shrink-0 flex-col items-center justify-center gap-1 rounded-2xl transition-colors xl:w-[48px] ${
        active ? 'text-white' : 'text-zinc-400 hover:bg-white/[.05] hover:text-white'
      }`}
    >
      {active && (
        <motion.span
          layoutId="dock-active"
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          className="dock-active absolute inset-x-0.5 inset-y-1 rounded-[14px]"
        />
      )}
      <span className={`relative grid h-7 w-7 place-items-center transition-transform duration-200 group-hover:scale-110 ${active ? '-translate-y-0.5' : ''}`}>
        <Icon size={19} strokeWidth={active ? 2.1 : 1.8} style={{ color: active ? 'var(--accent-b)' : undefined }} />
        {active && <span className="absolute -bottom-1 h-1 w-1 rounded-full bg-[var(--accent-b)] shadow-[0_0_8px_2px_var(--accent-glow)]" />}
      </span>
      <span className={`relative w-full truncate px-0.5 text-center text-[8.5px] font-semibold leading-none ${active ? 'text-white' : 'text-zinc-500 group-hover:text-zinc-200'}`}>
        {label}
      </span>
    </motion.button>
  );
}

const Divider = () => <span className="mx-1 h-8 w-px shrink-0 bg-gradient-to-b from-transparent via-white/15 to-transparent" />;

const loaderName = (p) => (p?.loader === 'fabric' ? 'Fabric' : 'Vanilla');
const initials = (name) => (name || '?').slice(0, 2).toUpperCase();

// Dock'taki profil seçici: tarayıcının düz açılır listesi yerine launcher'a uygun
// cam menü. Fare, klavye (↑ ↓ Enter Esc) ve dışarı tıklayınca kapanma desteklenir.
function ProfilePicker({ profiles, selected, onSelect, onManage, layer }) {
  const list = profiles ?? [];
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const itemRefs = useRef([]);
  const activeRef = useRef(0);
  activeRef.current = active;

  const place = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.max(rect.width, 264);
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 8);
    setPos({ left, width, bottom: window.innerHeight - rect.top + 12 });
  }, []);

  const close = useCallback((focusButton = false) => {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  }, []);

  const choose = useCallback((profile) => {
    if (profile) onSelect?.(profile.id);
    close(true);
  }, [onSelect, close]);

  const toggle = () => {
    if (!list.length) return;
    if (open) return close();
    place();
    setActive(Math.max(0, list.findIndex((p) => p.id === selected?.id)));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (menuRef.current?.contains(e.target) || buttonRef.current?.contains(e.target)) return;
      close();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close(true);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        choose(list[activeRef.current]);
      }
    };
    const onResize = () => close();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.addEventListener('blur', onResize);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('blur', onResize);
    };
  }, [open, list, close, choose]);

  // Klavyeyle gezinirken seçili satır görünür kalsın.
  useEffect(() => {
    if (open) itemRefs.current[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const menu = (
    <AnimatePresence>
      {open && pos && (
        <motion.div
          ref={menuRef}
          role="listbox"
          aria-label={t('nav.profiles')}
          initial={{ opacity: 0, y: 10, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.98 }}
          transition={{ duration: 0.16, ease: [0.22, 0.8, 0.24, 1] }}
          style={{ left: pos.left, bottom: pos.bottom, width: pos.width, transformOrigin: 'bottom center' }}
          className="profile-menu pointer-events-auto fixed z-[70] overflow-hidden rounded-2xl p-1.5"
        >
          <div className="flex items-center justify-between px-2.5 pb-1.5 pt-1">
            <span className="text-[9px] font-black uppercase tracking-[.22em] text-zinc-400">{t('nav.profiles')}</span>
            <span className="rounded-full bg-white/[.07] px-1.5 py-0.5 text-[9px] font-bold text-zinc-400">{list.length}</span>
          </div>
          <div className="profile-menu-list max-h-[min(320px,50vh)] overflow-y-auto pr-0.5">
            {list.map((profile, index) => {
              const isSelected = profile.id === selected?.id;
              const isActive = index === active;
              return (
                <button
                  key={profile.id}
                  ref={(el) => (itemRefs.current[index] = el)}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(profile)}
                  className={`profile-menu-item flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left ${isActive ? 'is-active' : ''} ${isSelected ? 'is-selected' : ''}`}
                >
                  <ProfileAvatar
                    id={profile.id}
                    className="profile-menu-badge h-8 w-8 rounded-lg text-[10px] font-black text-white"
                    fallback={initials(profile.name)}
                  />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-[12px] font-bold text-white">{profile.name}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[9.5px] font-semibold text-zinc-400">
                      <span>{profile.mc_version}</span>
                      <span className="h-0.5 w-0.5 rounded-full bg-zinc-500" />
                      <span className={profile.loader === 'fabric' ? 'text-amber-200/80' : 'text-emerald-200/80'}>{loaderName(profile)}</span>
                    </span>
                  </span>
                  {isSelected && (
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[color:var(--accent-a)] text-[color:var(--accent-ink)]">
                      <Check size={11} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-1 border-t border-white/[.07] pt-1">
            <button
              type="button"
              onClick={() => {
                close();
                onManage?.();
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-[11px] font-bold text-zinc-300 transition-colors hover:bg-white/[.06] hover:text-white"
            >
              <Plus size={13} /> {t('prof.new')}
              <ChevronRight size={13} className="ml-auto text-zinc-500" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        disabled={!list.length}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('nav.profiles')}
        className={`profile-trigger group relative hidden h-[46px] w-[122px] shrink-0 items-center gap-2 rounded-xl border pl-2 pr-7 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:flex lg:w-[150px] xl:w-[186px] ${
          open ? 'border-white/25 bg-white/[.1]' : 'border-white/10 bg-white/[.05] hover:border-white/20 hover:bg-white/[.08]'
        }`}
      >
        <ProfileAvatar
          id={selected?.id}
          className="h-6 w-6 rounded-md bg-[linear-gradient(135deg,color-mix(in_srgb,var(--accent-a)_45%,transparent),color-mix(in_srgb,var(--accent-b)_28%,transparent))] text-[9px] font-black text-white ring-1 ring-white/15"
          fallback={initials(selected?.name)}
        />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[10px] font-bold text-zinc-100">{selected?.name ?? t('dash.noProfile')}</span>
          <span className="block truncate text-[8px] uppercase tracking-[.12em] text-zinc-500">
            {selected ? `${selected.mc_version} · ${loaderName(selected)}` : '—'}
          </span>
        </span>
        <ChevronDown size={12} className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 transition-transform duration-200 ${open ? 'rotate-180 text-white' : ''}`} />
      </button>
      {layer ? createPortal(menu, layer) : null}
    </>
  );
}

function DockCapeMini({ bytes }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!bytes?.length || !ref.current) return undefined;
    let alive = true;
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const img = new Image();
    img.onload = () => {
      if (alive && ref.current) {
        const ctx = ref.current.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, 20, 32);
        ctx.drawImage(img, 1, 1, 10, 16, 0, 0, 20, 32);
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
    return () => { alive = false; };
  }, [bytes]);
  return <canvas ref={ref} width={20} height={32} className="h-8 w-5 shrink-0 rounded-[3px] [image-rendering:pixelated]" />;
}

function QuickCapePicker({ onOpenCatalog, layer }) {
  const [open, setOpen] = useState(false);
  const [capes, setCapes] = useState([]);
  const [busy, setBusy] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const toggle = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      setAnchor({ right: Math.max(12, window.innerWidth - rect.right), bottom: window.innerHeight - rect.top + 10 });
    }
    setOpen(true);
    if (isTauri()) {
      try {
        const list = await api.listSavedCapes();
        setCapes(Array.isArray(list) ? list : []);
      } catch {}
    }
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (btnRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const equip = async (cape) => {
    if (busy) return;
    setBusy(true);
    try {
      const bytes = await api.equipSavedCape(cape.id);
      const serverUrl = String(getSettings().friendServer || '').trim();
      if (serverUrl && bytes?.length) {
        api.publishCosmetic(serverUrl, 'cape', Array.from(bytes)).catch(() => {});
      }
      setCapes((prev) => prev.map((c) => ({ ...c, active: c.id === cape.id })));
      setOpen(false);
    } catch {} finally {
      setBusy(false);
    }
  };

  const menu = (
    <AnimatePresence>
      {open && anchor && (
        <motion.div
          ref={menuRef}
          initial={{ opacity: 0, y: 8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.96 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          style={{ right: anchor.right, bottom: anchor.bottom }}
          className="profile-menu fixed z-[90] w-[248px] overflow-hidden rounded-2xl border border-white/15 bg-[#161922]/95 p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,.95)] backdrop-blur-2xl"
        >
          <p className="px-2 pb-1.5 pt-1 text-[9px] font-black uppercase tracking-[.2em] text-zinc-400">
            {t('dock.quickCape')}
          </p>
          {capes.length === 0 ? (
            <p className="px-2 py-4 text-center text-[11px] text-zinc-400">
              {t('dock.noCapes')}
            </p>
          ) : (
            <div className="max-h-[240px] space-y-1 overflow-y-auto pr-0.5">
              {capes.map((cape) => (
                <button
                  key={cape.id}
                  type="button"
                  disabled={busy}
                  onClick={() => equip(cape)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition ${
                    cape.active ? 'bg-white/[.1] ring-1 ring-[color:var(--accent-a)]/50' : 'hover:bg-white/[.06]'
                  }`}
                >
                  <DockCapeMini bytes={cape.bytes} />
                  <span className="min-w-0 flex-1 truncate text-[11.5px] font-bold text-white">{cape.name}</span>
                  {cape.active && (
                    <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[color:var(--accent-a)] text-[color:var(--accent-ink)]">
                      <Check size={10} strokeWidth={3} />
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          <div className="mt-1.5 border-t border-white/[.08] pt-1.5">
            <button
              type="button"
              onClick={() => { setOpen(false); onOpenCatalog?.(); }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-[11px] font-bold text-zinc-300 transition hover:bg-white/[.06] hover:text-white"
            >
              <Shirt size={13} /> {t('dock.openCatalog')}
              <ChevronRight size={13} className="ml-auto text-zinc-500" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        title={t('dock.quickCapeTip')}
        aria-label={t('dock.quickCape')}
        className={`hidden h-[46px] w-[42px] shrink-0 place-items-center rounded-xl border transition-colors sm:grid ${
          open
            ? 'border-[color:var(--accent-a)]/60 bg-[color:var(--accent-a)]/15 text-[color:var(--accent-b)]'
            : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25 hover:bg-white/10 hover:text-white'
        }`}
      >
        <Shirt size={16} />
      </button>
      {layer ? createPortal(menu, layer) : null}
    </>
  );
}

// Alt komuta dock'u: tüm gezinme, arama, profil seçimi ve oyun başlatma tek panelde.
export default function Dock({
  page, onNavigate, onSearch, account, onAccountClick,
  profiles, selected, onSelect, onPlay, running, loading, appVersion, hasUpdate, updating,
}) {
  const profileName = selected?.name ?? t('dash.noProfile');
  // Profil menüsü nav'ın dışındaki bu katmana çizilir: nav kaydırılabilir olduğu
  // için içindeki açılır menüleri keserdi. Katman kış teması içinde kalır.
  const [layer, setLayer] = useState(null);
  const ownAvatar = useOwnAvatar(account?.name);

  useEffect(() => {
    const serverUrl = String(getSettings().friendServer || '').trim().replace(/\/+$/, '');
    if (!serverUrl) return;
    let alive = true;
    api.friendsState(serverUrl).then((st) => {
      if (!alive || !st?.me) return;
      if (st.meAvatar) saveOwnAvatar(st.me, st.meAvatar);
      else if (!st.meAvatarVer) saveOwnAvatar(st.me, '');
    }).catch(() => {});
    return () => { alive = false; };
  }, [account?.name]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-4">
      <div ref={setLayer} className="contents" />
      <div className="dock-glow pointer-events-none absolute bottom-2 left-1/2 h-24 w-[74%] max-w-[920px] -translate-x-1/2 rounded-full blur-3xl" />

      <motion.div
        initial={{ y: 96, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 190, damping: 22, delay: 0.18 }}
        className="dock-shell pointer-events-auto relative max-w-full"
      >
      <nav
        aria-label="Launcher navigation"
        className="dock-glass dock-scroll relative flex max-w-full items-center gap-0.5 overflow-x-auto px-2.5 py-2"
      >
        <button
          type="button"
          onClick={() => onNavigate('home')}
          title={appVersion ? `ATEMINGO · v${appVersion}` : 'ATEMINGO'}
          className="group relative grid h-[58px] w-12 shrink-0 place-items-center rounded-2xl transition-colors hover:bg-white/[.05] xl:w-[52px]"
        >
          <span className="relative transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105">
            <span className="absolute -inset-1 rounded-[14px] bg-[var(--accent-a)] opacity-25 blur-md transition-opacity group-hover:opacity-40" />
            <img src="/icon.png" alt="ATEMINGO Launcher" className="relative h-9 w-9 rounded-xl ring-1 ring-white/20" draggable={false} />
            <span
              title={updating ? t('upd.installing') : hasUpdate ? t('side.updateReady') : undefined}
              className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0d0d0d] ${
                updating ? 'animate-pulse bg-[color:var(--accent-b)]' : hasUpdate ? 'animate-pulse bg-amber-300' : 'bg-emerald-400'
              }`}
            />
          </span>
        </button>

        <motion.button
          type="button"
          onClick={onSearch}
          title={`${t('side.search')} · Ctrl K`}
          whileHover={{ y: -3 }}
          whileTap={{ scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 420, damping: 26 }}
          className="group flex h-[60px] w-[44px] shrink-0 flex-col items-center justify-center gap-1 rounded-2xl text-zinc-400 transition-colors hover:bg-white/[.05] hover:text-white xl:w-[48px]"
        >
          <span className="grid h-7 w-7 place-items-center transition-transform duration-200 group-hover:scale-110">
            <Search size={19} strokeWidth={1.8} />
          </span>
          <span className="w-full truncate px-0.5 text-center text-[8.5px] font-semibold leading-none text-zinc-500 group-hover:text-zinc-200">
            {t('dock.search')}
          </span>
        </motion.button>

        <Divider />

        {items().map(({ id, label, Icon }, index) => (
          <Fragment key={id}>
            {(index === 3 || index === 8) && <Divider />}
            <DockTab id={id} label={label} Icon={Icon} page={page} onNavigate={onNavigate} />
          </Fragment>
        ))}

        <Divider />

        <div className="flex shrink-0 items-center gap-2 pl-1">
          <ProfilePicker
            profiles={profiles}
            selected={selected}
            onSelect={onSelect}
            onManage={() => onNavigate('versions')}
            layer={layer}
          />

          <motion.button
            type="button"
            onClick={() => onPlay(selected?.id)}
            disabled={running || loading || !selected}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.96 }}
            title={selected ? `${selected.name} · ${selected.mc_version}` : t('dash.noProfile')}
            className={`winter-cap winter-dock-play relative flex h-[46px] w-[96px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl bg-gradient-to-b from-accent-300 to-cyan-400 text-[#06211c] ring-1 ring-inset ring-white/25 shadow-[0_10px_28px_-8px_var(--accent-glow)] transition-shadow hover:shadow-[0_14px_36px_-6px_var(--accent-glow)] disabled:cursor-not-allowed disabled:opacity-50 xl:w-[102px] ${running ? 'ring-2 ring-emerald-200/80' : ''}`}
          >
            {running && <span className="absolute right-2 top-2 h-1.5 w-1.5 animate-ping rounded-full bg-emerald-900/60" />}
            <span className="flex items-center gap-1 text-[11px] font-black tracking-[.14em]">
              {loading ? <Loader2 size={12} className="animate-spin" /> : !running && <Play size={12} fill="currentColor" />}
              {running ? t('play.inGame') : loading ? t('play.starting') : t('play.play')}
            </span>
            <span className="w-[86px] truncate text-center text-[8px] font-bold opacity-70 xl:w-[92px]">{profileName}</span>
          </motion.button>
        </div>

        <Divider />

        <QuickCapePicker onOpenCatalog={() => onNavigate('cape')} layer={layer} />

        <button
          type="button"
          onClick={onAccountClick}
          title={account?.name ?? t('acc.pick')}
          aria-label={account?.name ?? t('acc.pick')}
          className="grid h-[46px] w-[46px] shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-white/5 text-xs font-bold text-white transition-colors hover:border-white/25 hover:bg-white/10"
        >
          {ownAvatar ? (
            <img
              src={ownAvatar}
              alt=""
              className="h-full w-full object-cover"
              draggable={false}
            />
          ) : account?.kind === 'microsoft' && account.name ? (
            <img
              src={`https://mc-heads.net/avatar/${encodeURIComponent(account.name)}/64`}
              alt=""
              className="h-full w-full"
              style={{ imageRendering: 'pixelated' }}
              draggable={false}
            />
          ) : account?.name ? (
            account.name[0].toUpperCase()
          ) : (
            <UserRound size={17} />
          )}
        </button>
      </nav>
      {/* Donmuş dock süsleri: yalnızca yeni yıl temasında CSS ile görünür. */}
      <span aria-hidden className="dock-frost" />
      <span aria-hidden className="dock-snowcap" />
      <span aria-hidden className="dock-icicles" />
      <i aria-hidden className="ice-drop" style={{ left: '23%' }} />
      <i aria-hidden className="ice-drop" style={{ left: '71%', animationDelay: '3.4s' }} />
      </motion.div>
    </div>
  );
}
