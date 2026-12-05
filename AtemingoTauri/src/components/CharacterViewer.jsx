import { useEffect, useRef, useState } from 'react';
import { t } from '../lib/i18n';
import { styleCapeTexture, flattenCape } from '../lib/cape';

function addWinterHat(viewer, three) {
  const head = viewer.playerObject?.skin?.head;
  if (!head) return () => {};

  const hat = new three.Group();
  const red = new three.MeshStandardMaterial({ color: 0xc52c37, roughness: 0.92 });
  const white = new three.MeshStandardMaterial({ color: 0xf4eee5, roughness: 0.92 });
  const addBlock = (width, height, depth, x, y, material) => {
    const block = new three.Mesh(new three.BoxGeometry(width, height, depth), material);
    block.position.set(x, y, 0);
    hat.add(block);
  };

  // Dış kafa katmanıyla (y=8.5) z-fighting olmasın diye şapkayı +0.62 birim yukarı oturt.
  addBlock(9.4, 1.15, 9.4, 0, 9.05, white);
  addBlock(8.1, 1, 8.1, 0, 10.1, red);
  addBlock(6.6, 1, 6.6, 0.35, 11.05, red);
  addBlock(4.8, 1, 4.8, 0.9, 12.0, red);
  addBlock(2.8, 0.9, 2.8, 1.55, 12.9, red);
  addBlock(1.7, 1.6, 1.7, 2.1, 14.04, white);
  hat.rotation.z = -0.12;
  head.add(hat);

  return () => {
    head.remove(hat);
    const geometries = new Set();
    const materials = new Set();
    hat.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (Array.isArray(object.material)) object.material.forEach((material) => materials.add(material));
      else if (object.material) materials.add(object.material);
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
  };
}

export default function CharacterViewer({ username, hint = true, skinUrl, capeUrl, autoRotate = true, showCape = true, winterHat = false, zoom = 0.76, perfMode = false }) {
  const canvasRef = useRef(null);
  const viewerRef = useRef(null);
  const threeRef = useRef(null);
  const removeHatRef = useRef(null);
  const [viewerReady, setViewerReady] = useState(false);
  const [status, setStatus] = useState('loading');

  // WebGL sahnesini yalnızca bir kez oluştur (skin/pelerin geldiğinde sahne baştan yıkılıp titremesin).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let viewer;
    let fitObserver;
    let rafId = 0;
    let disposed = false;
    setViewerReady(false);

    const createViewer = async () => {
      try {
        const [{ IdleAnimation, SkinViewer }, three] = await Promise.all([import('skinview3d'), import('three')]);
        if (disposed) return;
        threeRef.current = three;
        const box = canvas.parentElement;
        const initW = Math.max(1, Math.round(box?.clientWidth || 240));
        const initH = Math.max(1, Math.round(box?.clientHeight || 360));

        viewer = new SkinViewer({
          canvas,
          width: initW,
          height: initH,
          fov: 36,
          zoom,
          enableControls: true,
          renderPaused: perfMode,
        });
        viewer.controls.enableRotate = true;
        viewer.controls.enableZoom = false;
        viewer.controls.enablePan = false;
        viewer.controls.enableDamping = true;
        viewer.controls.dampingFactor = 0.08;
        viewer.controls.minPolarAngle = 1.15;
        viewer.controls.maxPolarAngle = 1.95;
        viewer.controls.rotateSpeed = 0.72;
        viewer.autoRotate = autoRotate && !perfMode;
        viewer.autoRotateSpeed = 0.52;
        viewer.pixelRatio = perfMode
          ? 1
          : Math.min(2, Math.max(1.25, window.devicePixelRatio || 1));
        viewer.animation = perfMode ? null : new IdleAnimation();
        if (viewer.animation) viewer.animation.speed = 0.85;

        const renderPausedViewer = () => {
          if (perfMode && !disposed) viewer.render();
        };
        if (perfMode) viewer.controls.addEventListener('change', renderPausedViewer);

        // ResizeObserver'ı rAF ile hizala: boyut değişiminde tek karelik siyah/uzama glitch'i olmasın.
        const scheduleFit = () => {
          if (rafId || disposed) return;
          rafId = requestAnimationFrame(() => {
            rafId = 0;
            if (disposed || !canvas.parentElement) return;
            const width = Math.max(1, Math.round(canvas.parentElement.clientWidth));
            const height = Math.max(1, Math.round(canvas.parentElement.clientHeight));
            if (width !== viewer.width || height !== viewer.height) {
              viewer.setSize(width, height);
              renderPausedViewer();
            }
          });
        };
        fitObserver = new ResizeObserver(scheduleFit);
        if (box) fitObserver.observe(box);

        const onVisibility = () => {
          if (disposed || perfMode) return;
          viewer.renderPaused = document.hidden;
        };
        document.addEventListener('visibilitychange', onVisibility);

        viewerRef.current = viewer;
        setViewerReady(true);

        viewer._cleanupExtra = () => {
          document.removeEventListener('visibilitychange', onVisibility);
        };
      } catch {
        if (!disposed) setStatus('unavailable');
      }
    };

    createViewer();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      fitObserver?.disconnect();
      removeHatRef.current?.();
      removeHatRef.current = null;
      viewer?._cleanupExtra?.();
      viewer?.dispose();
      viewerRef.current = null;
      setViewerReady(false);
    };
  }, [perfMode]);

  // Döndürme ve yakınlaştırmayı sahneyi yeniden kurmadan yerinde güncelle.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewerReady || !viewer) return;
    viewer.zoom = zoom;
    viewer.autoRotate = autoRotate && !perfMode;
    if (perfMode) viewer.render();
  }, [viewerReady, zoom, autoRotate, perfMode]);

  // Kış şapkasını sahneyi yeniden kurmadan ekle/kaldır.
  useEffect(() => {
    const viewer = viewerRef.current;
    const three = threeRef.current;
    if (!viewerReady || !viewer || !three) return undefined;
    removeHatRef.current?.();
    removeHatRef.current = winterHat ? addWinterHat(viewer, three) : null;
    if (perfMode) viewer.render();
    return () => {
      removeHatRef.current?.();
      removeHatRef.current = null;
    };
  }, [viewerReady, winterHat, perfMode]);

  // Skin güncellemesi: sahneyi sıfırlamadan sadece dokuyu değiştir.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewerReady || !viewer || !username) return undefined;
    let cancelled = false;
    Promise.resolve(
      viewer.loadSkin({
        src: skinUrl || `https://minotar.net/skin/${encodeURIComponent(username)}`,
        crossOrigin: 'anonymous',
      })
    )
      .then(() => {
        if (cancelled) return;
        if (perfMode) viewer.render();
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('unavailable');
      });
    return () => { cancelled = true; };
  }, [viewerReady, username, skinUrl, perfMode]);

  // Pelerin güncellemesi: sahneyi sıfırlamadan sadece pelerin dokusunu değiştir.
  useEffect(() => {
    const viewer = viewerRef.current;
    const three = threeRef.current;
    if (!viewerReady || !viewer || !three) return undefined;
    let cancelled = false;
    if (showCape && capeUrl) {
      Promise.resolve(viewer.loadCape(capeUrl))
        .then(() => {
          if (cancelled || !viewer.capeTexture) return;
          styleCapeTexture(viewer.capeTexture, three);
          flattenCape(viewer, three);
          if (perfMode) viewer.render();
        })
        .catch(() => {});
    } else {
      try {
        Promise.resolve(viewer.loadCape(null)).catch(() => {});
      } catch {}
      if (perfMode) viewer.render();
    }
    return () => { cancelled = true; };
  }, [viewerReady, showCape, capeUrl, perfMode]);

  return (
    <div className="relative flex h-full w-full items-end justify-center">
      <canvas
        ref={canvasRef}
        aria-label={t('viewer.aria', { name: username })}
        className={`h-full w-full touch-none transition-opacity duration-300 ${status === 'ready' ? 'cursor-grab opacity-100 active:cursor-grabbing' : 'pointer-events-none opacity-0'}`}
      />
      {status === 'loading' && (
        <div className="absolute inset-0 grid place-items-center text-xs text-white/65">{t('cape.profileLoading')}</div>
      )}
      {status === 'unavailable' && (
        <div className="absolute inset-0 grid place-items-center text-center text-xs text-white/65">
          {t('viewer.failed')}
        </div>
      )}
      {hint && status === 'ready' && (
        <div className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-white/10 bg-[#161616]/75 px-3 py-1 text-[9px] text-white/75 backdrop-blur">
          {t('cape.dragHint')}
        </div>
      )}
    </div>
  );
}
