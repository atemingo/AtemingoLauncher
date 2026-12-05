import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/*
  Launcher genelinde ipucu (tooltip) katmanı.
  Bileşenlerdeki `title` özniteliklerini değiştirmeden çalışır: fare bir `title`
  taşıyan öğenin üzerine gelince yazı geçici olarak alınır (Windows'un düz sarı
  kutusu çıkmasın diye), kısa bir gecikmeyle launcher temasında bir ipucu
  gösterilir; fare ayrılınca `title` geri yazılır. Tek bir dinleyici ve tek bir
  öğe kullanılır, boştayken hiçbir şey çalışmaz.
*/

const DELAY = 380;
const GAP = 8;
const EDGE = 6;

export default function TooltipLayer() {
  const [tip, setTip] = useState(null);
  const boxRef = useRef(null);

  useEffect(() => {
    let timer = 0;
    let current = null;
    let saved = '';

    const restore = () => {
      if (current && saved && !current.hasAttribute('title')) current.setAttribute('title', saved);
      current = null;
      saved = '';
    };

    const hide = () => {
      clearTimeout(timer);
      restore();
      setTip(null);
    };

    const onOver = (event) => {
      const el = event.target instanceof Element ? event.target.closest('[title]') : null;
      if (!el || el === current) return;
      const text = (el.getAttribute('title') || '').trim();
      if (!text) return;
      hide();
      current = el;
      saved = el.getAttribute('title');
      el.removeAttribute('title');
      // Yalnızca simgeden oluşan düğmeler erişilebilir adını kaybetmesin.
      if (!el.hasAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', text);
      timer = setTimeout(() => {
        if (current !== el || !el.isConnected) return;
        setTip({ text, el });
      }, DELAY);
    };

    const onOut = (event) => {
      if (!current) return;
      if (event.relatedTarget instanceof Node && current.contains(event.relatedTarget)) return;
      hide();
    };

    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerout', onOut);
    document.addEventListener('pointerdown', hide, true);
    document.addEventListener('keydown', hide, true);
    document.addEventListener('scroll', hide, true);
    window.addEventListener('wheel', hide, { passive: true });
    window.addEventListener('blur', hide);
    window.addEventListener('resize', hide);
    return () => {
      hide();
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerout', onOut);
      document.removeEventListener('pointerdown', hide, true);
      document.removeEventListener('keydown', hide, true);
      document.removeEventListener('scroll', hide, true);
      window.removeEventListener('wheel', hide);
      window.removeEventListener('blur', hide);
      window.removeEventListener('resize', hide);
    };
  }, []);

  // Konum: öğenin üstüne ortalanır; yer yoksa altına geçer, ekran kenarına taşmaz.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!tip || !box) return;
    // Ölçüm gösterim anında yapılır; arada sayfa kaydıysa konum yine doğru olur.
    const rect = tip.el.getBoundingClientRect();
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    let top = rect.top - h - GAP;
    let below = false;
    if (top < EDGE) {
      top = rect.bottom + GAP;
      below = true;
    }
    const left = Math.min(Math.max(EDGE, rect.left + rect.width / 2 - w / 2), window.innerWidth - w - EDGE);
    box.style.left = `${Math.round(left)}px`;
    box.style.top = `${Math.round(top)}px`;
    box.dataset.below = below ? '1' : '0';
    box.style.setProperty('--tip-arrow', `${Math.round(rect.left + rect.width / 2 - left)}px`);
    box.dataset.ready = '1';
  }, [tip]);

  if (!tip) return null;
  return (
    <div ref={boxRef} role="tooltip" className="app-tooltip" data-ready="0">
      {tip.text}
    </div>
  );
}
