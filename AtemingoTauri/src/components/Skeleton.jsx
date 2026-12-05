// Liste yüklenirken gösterilen parıldayan iskelet kartlar.
export function SkeletonCards({ count = 6, className = 'h-40' }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className={`skeleton rounded-2xl ${className}`} />
  ));
}
