/**
 * Собственная иллюстрация: абстрактный медицинский мотив (крест, линия ЭКГ, круги).
 * Линия ЭКГ «рисуется» один раз, круги плавно «дышат»; при prefers-reduced-motion всё статично.
 */
export function HeroArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 320"
      className={className}
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* круги */}
      <circle cx="205" cy="160" r="128" fill="none" strokeWidth="1.5" className="stroke-border" />
      <circle cx="205" cy="160" r="96" fill="none" strokeWidth="1.5" strokeDasharray="4 8" className="breathe stroke-cat-violet/60" style={{ animationDelay: "-1.5s" }} />
      <circle cx="205" cy="160" r="64" className="breathe fill-cat-blue/15" />
      <circle cx="318" cy="64" r="22" className="breathe fill-cat-pink/25" style={{ animationDelay: "-1s" }} />
      <circle cx="78" cy="238" r="16" className="breathe fill-cat-orange/30" style={{ animationDelay: "-2.5s" }} />
      <circle cx="338" cy="248" r="10" className="breathe fill-cat-emerald/35" style={{ animationDelay: "-4s" }} />

      {/* крест */}
      <g>
        <rect x="170" y="108" width="70" height="104" rx="16" className="fill-primary" />
        <rect x="153" y="125" width="104" height="70" rx="16" className="fill-primary" />
        <rect x="190" y="128" width="30" height="64" rx="8" className="fill-primary-foreground" />
        <rect x="173" y="145" width="64" height="30" rx="8" className="fill-primary-foreground" />
      </g>

      {/* линия ЭКГ */}
      <path
        pathLength={1}
        d="M12 262 H110 L130 262 L146 226 L168 296 L192 190 L214 282 L232 262 H290 L306 244 L322 262 H388"
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="ecg-line stroke-cat-emerald"
      />
    </svg>
  );
}
