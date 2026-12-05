import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageSquare, X } from 'lucide-react';
import { api } from '../lib/api';
import { t, lang } from '../lib/i18n';
import { getSettings, OFFICIAL_SERVER } from '../lib/settings';
import { getActiveChat, isPeerMessageRead, loadSeenMessageIds, markMessagesSeen } from '../lib/chatPresence';
import { isTauri } from '../lib/tauri';

const avatarOf = (name) => `https://mc-heads.net/avatar/${encodeURIComponent(name)}/64`;
const POLL_MS = 2500;
const TOAST_MS = 9000;

// Launcher açıkken gelen arkadaş mesajları sağ altta kısa bir kart olarak
// çıkar; karta tıklamak sohbeti açar. Aynı sohbet ekranda açıkken ve kendi
// mesajlarımızda balon gösterilmez.
export default function ChatNotifier({ page, onOpen }) {
  const [items, setItems] = useState([]);
  const pageRef = useRef(page);
  pageRef.current = page;
  // İmleç yerel saate değil sunucunun mesaj zamanlarına göre ilerler; saat
  // kayması olan bilgisayarlarda bildirimlerin hiç düşmemesini engeller.
  const cursorRef = useRef(0);
  const primedRef = useRef(false);
  const seenRef = useRef(null);
  if (!seenRef.current) seenRef.current = loadSeenMessageIds();

  useEffect(() => {
    if (!isTauri()) return undefined;
    let alive = true;
    let busy = false;
    const poll = async () => {
      if (busy || !alive) return;
      busy = true;
      try {
        const server = getSettings().friendServer || OFFICIAL_SERVER;
        const before = cursorRef.current;
        const result = await api.chatInbox(server, Math.max(0, before - 1000));
        if (!alive) return;
        const me = String(result?.me || '').toLowerCase();
        const list = Array.isArray(result?.messages) ? result.messages : [];
        const fresh = [];
        const newlySeen = [];
        for (const message of list) {
          const at = Number(message?.at) || 0;
          if (at > cursorRef.current) cursorRef.current = at;
          const from = String(message?.from || '');
          if (!me || !from || String(message?.to || '').toLowerCase() !== me) continue;
          if (from.toLowerCase() === me) continue;
          const id = `${at}|${from}|${message?.text ?? ''}`;
          if (at <= 0 || seenRef.current.has(id)) continue;
          seenRef.current.add(id);
          newlySeen.push(id);
          // İlk açılışta geçmiş/görülmüş mesajlar tekrar balon olarak düşmesin.
          if (!primedRef.current || isPeerMessageRead(from, at)) continue;
          fresh.push({ id, from, text: String(message?.text ?? ''), at });
        }
        primedRef.current = true;
        if (newlySeen.length) markMessagesSeen(newlySeen);
        if (seenRef.current.size > 400) {
          seenRef.current = loadSeenMessageIds();
        }
        const visible = fresh.filter((message) =>
          !(pageRef.current === 'friends' && getActiveChat() === message.from.toLowerCase()));
        if (!visible.length) return;
        setItems((current) => [...current.slice(-2), ...visible.slice(-2)]);
      } catch {
        // Sohbet hesabı yok ya da sunucu kapalı: bildirim sessizce atlanır.
      } finally {
        busy = false;
      }
    };
    poll();
    const timer = setInterval(poll, POLL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!items.length) return undefined;
    const timer = setTimeout(() => setItems((current) => current.slice(1)), TOAST_MS);
    return () => clearTimeout(timer);
  }, [items]);

  const dismiss = (id) => setItems((current) => current.filter((message) => message.id !== id));
  const open = () => {
    setItems([]);
    onOpen?.('friends');
  };

  return (
    <div className="pointer-events-none fixed bottom-24 right-4 z-[66] flex w-[280px] flex-col gap-2">
      <AnimatePresence initial={false}>
        {items.map((message) => (
          <motion.div
            key={message.id}
            role="button"
            tabIndex={0}
            initial={{ opacity: 0, x: 32, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 32, scale: 0.96 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            onClick={open}
            onKeyDown={(event) => { if (event.key === 'Enter') open(); }}
            className="pointer-events-auto flex w-full cursor-pointer items-start gap-2.5 rounded-2xl border border-white/12 bg-[#1b1b1b]/95 px-3 py-2.5 text-left shadow-[0_18px_50px_rgba(0,0,0,0.5)] backdrop-blur-xl transition hover:border-white/25 hover:bg-[#222]/95"
          >
            <img
              src={avatarOf(message.from)}
              alt=""
              width={34}
              height={34}
              className="mt-0.5 h-[34px] w-[34px] shrink-0 rounded-lg border border-white/10 bg-black/40"
              draggable={false}
            />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <MessageSquare size={11} className="shrink-0 text-[color:var(--accent-b)]" />
                <span className="truncate text-[12px] font-bold text-white">{message.from}</span>
              </span>
              <span
                className="mt-0.5 block break-words text-[11px] leading-snug text-zinc-300"
                style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
              >
                {message.text}
              </span>
              <span className="mt-1 block text-[9.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                {new Date(message.at).toLocaleTimeString(lang() === 'en' ? 'en-GB' : 'tr-TR', { hour: '2-digit', minute: '2-digit' })}
                <span className="mx-1">·</span>
                {t('chat.open')}
              </span>
            </span>
            <button
              type="button"
              aria-label={t('chat.close')}
              onClick={(event) => { event.stopPropagation(); dismiss(message.id); }}
              className="mt-0.5 rounded-md p-0.5 text-zinc-500 transition hover:bg-white/10 hover:text-white"
            >
              <X size={12} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
