import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, FolderOpen, Image, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import { lang, t } from '../lib/i18n';

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function makeThumbnail(base64) {
  return new Promise((resolve, reject) => {
    const source = new window.Image();
    source.onload = () => {
      const scale = Math.min(1, 960 / Math.max(source.naturalWidth, source.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error(t('screenshots.thumbnailFailed')));
        return;
      }
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    source.onerror = () => reject(new Error(t('screenshots.invalidImage')));
    source.src = `data:image/png;base64,${base64}`;
  });
}

function ScreenshotCard({ screenshot, rootDir, baseDir }) {
  const cardRef = useRef(null);
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    let active = true;
    let observer;
    const load = () => {
      api.readScreenshot(rootDir, baseDir, screenshot.source, screenshot.name)
        .then((data) => active ? makeThumbnail(data) : '')
        .then((thumbnail) => {
          if (active && thumbnail) setImage(thumbnail);
        })
        .catch((e) => {
          if (active) setError(String(e));
        });
    };

    if (typeof IntersectionObserver === 'undefined') {
      load();
    } else {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          load();
        }
      }, { rootMargin: '160px' });
      if (cardRef.current) observer.observe(cardRef.current);
    }

    return () => {
      active = false;
      observer?.disconnect();
    };
  }, [baseDir, rootDir, screenshot.name, screenshot.source]);
  async function reveal() {
    setOpening(true);
    setError('');
    try {
      await api.revealScreenshot(rootDir, baseDir, screenshot.source, screenshot.name);
    } catch (e) {
      setError(String(e));
    } finally {
      setOpening(false);
    }
  }

  const locale = lang() === 'en' ? 'en-US' : 'tr-TR';
  const date = screenshot.modified
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(screenshot.modified * 1000))
    : '';

  return (
    <article className="glass group overflow-hidden rounded-2xl">
      <div ref={(node) => { cardRef.current = node; }} className="relative grid aspect-[4/3] place-items-center overflow-hidden bg-white/[.04]">
        {image ? (
          <img src={image} alt={screenshot.name} loading="lazy" className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]" />
        ) : (
          <div className="flex flex-col items-center gap-2 px-4 text-center text-xs text-zinc-500">
            {error ? <AlertTriangle size={20} className="text-amber-300" /> : <Image size={22} className="animate-pulse text-white/20" />}
            <span>{error || t('screenshots.loading')}</span>
          </div>
        )}
      </div>
      <div className="flex items-center gap-3 p-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold" title={screenshot.name}>{screenshot.name}</p>
          <p className="mt-1 truncate text-[10px] text-zinc-500">
            {date} · {formatSize(screenshot.size)} · {t(screenshot.source === 'profile' ? 'screenshots.profile' : 'screenshots.minecraft')}
          </p>
        </div>
        <button
          type="button"
          onClick={reveal}
          disabled={opening}
          title={t('screenshots.showInFolder')}
          aria-label={t('screenshots.showInFolder')}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5 text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
        >
          <FolderOpen size={15} />
        </button>
      </div>
      {error && image && <p role="status" className="px-3 pb-3 text-[10px] text-amber-200">{error}</p>}
    </article>
  );
}

export default function Screenshots({ rootDir, baseDir }) {
  const requestId = useRef(0);
  const [screenshots, setScreenshots] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    const currentRequest = requestId.current + 1;
    requestId.current = currentRequest;
    if (!rootDir || !baseDir) {
      setScreenshots([]);
      setError('');
      setRefreshing(false);
      return;
    }
    setRefreshing(true);
    setError('');
    try {
      const result = await api.screenshots(rootDir, baseDir);
      if (requestId.current === currentRequest) setScreenshots(result);
    } catch (e) {
      if (requestId.current === currentRequest) {
        setError(String(e));
        setScreenshots([]);
      }
    } finally {
      if (requestId.current === currentRequest) setRefreshing(false);
    }
  }

  useEffect(() => {
    refresh();
    return () => { requestId.current += 1; };
  }, [rootDir, baseDir]);

  return (
    <div className="space-y-4 pb-4">
      <header className="relative overflow-hidden rounded-2xl border border-white/10 hero-panel px-5 py-5">
        <div className="absolute -right-8 -top-20 h-48 w-48 rounded-full border border-white/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-cyan-200/80">{t('screenshots.eyebrow')}</p>
            <h2 className="mt-1 flex items-center gap-2 text-2xl font-black"><Camera size={22} /> {t('nav.screenshots')}</h2>
            <p className="mt-1 max-w-2xl text-sm text-zinc-400">{t('screenshots.description')}</p>
          </div>
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            {t('screenshots.refresh')}
          </button>
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-300/15 bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</p>}

      {screenshots?.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {screenshots.map((screenshot) => (
            <ScreenshotCard
              key={`${screenshot.source}:${screenshot.name}`}
              screenshot={screenshot}
              rootDir={rootDir}
              baseDir={baseDir}
            />
          ))}
        </div>
      ) : screenshots && !error ? (
        <div className="glass rounded-2xl px-6 py-12 text-center">
          <Camera size={28} className="mx-auto text-zinc-500" />
          <p className="mt-3 font-semibold text-zinc-300">{t('screenshots.emptyTitle')}</p>
          <p className="mt-1 text-sm text-zinc-500">{t('screenshots.emptyDescription')}</p>
        </div>
      ) : null}
    </div>
  );
}
