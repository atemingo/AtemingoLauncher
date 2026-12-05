import { Component } from 'react';
import { t } from '../lib/i18n';

// Tek bir bileşendeki hata tüm launcher'ı boş bırakmasın: okunabilir bir kart göster.
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="glass w-full max-w-lg rounded-2xl p-6">
          <p className="eyebrow">{t('err.crashEyebrow')}</p>
          <h1 className="mt-2 text-lg font-bold">{t('err.crashTitle')}</h1>
          <p className="mt-2 text-sm text-[color:var(--muted)]">{t('err.crashDesc')}</p>
          <pre className="mt-4 max-h-44 overflow-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-black/25 p-3 text-[11px] leading-relaxed text-zinc-400">
            {String(error.stack || error.message || error)}
          </pre>
          <button type="button" onClick={() => location.reload()} className="btn btn-primary mt-5 w-full justify-center">
            {t('err.reload')}
          </button>
        </div>
      </div>
    );
  }
}
