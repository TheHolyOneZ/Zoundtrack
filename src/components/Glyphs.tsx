export function SlidersGlyph({ size = 19 }: { size?: number }) {
  return (
    <svg
      className="glyph-sliders"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
    >
      <path d="M3.5 7.5H20.5M3.5 16.5H20.5" />
      <circle cx="9" cy="7.5" r="2.4" />
      <circle cx="15" cy="16.5" r="2.4" />
    </svg>
  );
}
