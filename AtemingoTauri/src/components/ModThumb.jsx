import { useState } from 'react';

// JAR'ında ikon bulunmayan modlar için ada göre üretilen soyut kapak görseli.
const artCache = new Map();
const ART_TONES = [
  ['#b3a496', '#77685a', '#383838'],
  ['#a29385', '#6a5c50', '#312a24'],
  ['#b3a68a', '#7a6d55', '#2e2a23'],
  ['#8fa79a', '#566b60', '#242c28'],
];

function artFor(name) {
  const cached = artCache.get(name);
  if (cached) return cached;

  let seed = 0;
  for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) % 100000;
  const tone = ART_TONES[seed % ART_TONES.length];
  const x = 26 + (seed % 44);
  const y = 24 + ((seed * 7) % 40);
  const r = 9 + (seed % 10);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
    <defs>
      <linearGradient id="a" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${tone[0]}"/>
        <stop offset="0.55" stop-color="${tone[1]}"/>
        <stop offset="1" stop-color="${tone[2]}"/>
      </linearGradient>
      <radialGradient id="b" cx="0.22" cy="0.16" r="0.9">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.28"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="96" height="96" fill="url(#a)"/>
    <rect width="96" height="96" fill="url(#b)"/>
    <circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" fill-opacity="0.14"/>
    <circle cx="${96 - x}" cy="${96 - y}" r="${r * 0.7}" fill="#000000" fill-opacity="0.14"/>
    <g fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M48 25 L67 36 L67 59 L48 70 L29 59 L29 36 Z"/>
      <path d="M29 36 L48 47 L67 36 M48 47 L48 70"/>
    </g>
  </svg>`;

  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  artCache.set(name, url);
  return url;
}

export default function ModThumb({ mod, className = 'h-12 w-12' }) {
  const [broken, setBroken] = useState(false);
  const src = mod.icon && !broken ? mod.icon : artFor(mod.name);

  return (
    <span className={`relative block shrink-0 overflow-hidden rounded-xl ring-1 ring-inset ring-white/15 ${className}`}>
      <img
        src={src}
        alt=""
        loading="lazy"
        draggable={false}
        onError={() => setBroken(true)}
        className="h-full w-full object-cover"
      />
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-white/10" />
    </span>
  );
}
