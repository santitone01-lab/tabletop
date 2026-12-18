/**
 * Arte SVG inline ligero y estilizado para las cartas y dorsos de mazo.
 * Permite que cada carta tenga ilustración nítida sin depender de imágenes externas.
 */

const ART_BY_KEY = {
  // Monstruos
  'mon-fly': `<svg viewBox="0 0 80 60" fill="none"><ellipse cx="26" cy="24" rx="14" ry="8" transform="rotate(-25 26 24)" fill="#cbd5e1" opacity="0.65"/><ellipse cx="54" cy="24" rx="14" ry="8" transform="rotate(25 54 24)" fill="#cbd5e1" opacity="0.65"/><ellipse cx="40" cy="34" rx="14" ry="12" fill="#334155" stroke="#94a3b8" stroke-width="2"/><circle cx="34" cy="31" r="4" fill="#ef4444"/><circle cx="46" cy="31" r="4" fill="#ef4444"/></svg>`,
  'mon-duke': `<svg viewBox="0 0 80 60" fill="none"><circle cx="40" cy="33" r="18" fill="#475569" stroke="#f87171" stroke-width="2"/><path d="M26 16 L32 8 L40 15 L48 8 L54 16 Z" fill="#eab308"/><circle cx="33" cy="30" r="4" fill="#0f172a"/><circle cx="47" cy="30" r="4" fill="#0f172a"/><path d="M32 42 Q40 37 48 42" stroke="#fca5a5" stroke-width="2.5" stroke-linecap="round"/></svg>`,
  'mon-monstro': `<svg viewBox="0 0 80 60" fill="none"><path d="M20 44 Q20 14 40 14 Q60 14 60 44 Q50 50 40 48 Q30 50 20 44 Z" fill="#e2a79c" stroke="#7f1d1d" stroke-width="2"/><circle cx="33" cy="27" r="3.5" fill="#111"/><circle cx="47" cy="27" r="3" fill="#111"/><path d="M28 38 Q40 45 52 38" stroke="#7f1d1d" stroke-width="3" stroke-linecap="round"/></svg>`,
  // Subtipos de Loot
  coins: `<svg viewBox="0 0 80 60" fill="none"><circle cx="33" cy="33" r="13" fill="#eab308" stroke="#fef08a" stroke-width="2"/><circle cx="47" cy="27" r="13" fill="#f59e0b" stroke="#fde047" stroke-width="2"/><text x="47" y="32" text-anchor="middle" fill="#451a03" font-size="14" font-weight="bold">$</text></svg>`,
  damage: `<svg viewBox="0 0 80 60" fill="none"><circle cx="38" cy="35" r="14" fill="#1e293b" stroke="#94a3b8" stroke-width="2"/><path d="M46 23 L54 14" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/><circle cx="56" cy="12" r="4" fill="#f97316"/><circle cx="56" cy="12" r="2" fill="#fef08a"/></svg>`,
  heal: `<svg viewBox="0 0 80 60" fill="none"><path d="M40 48 C22 36 16 25 22 17 C27 11 35 13 40 20 C45 13 53 11 58 17 C64 25 58 36 40 48 Z" fill="#ef4444" stroke="#fecaca" stroke-width="2"/></svg>`,
  dice: `<svg viewBox="0 0 80 60" fill="none"><rect x="24" y="14" width="32" height="32" rx="6" fill="#f8fafc" stroke="#64748b" stroke-width="2"/><circle cx="33" cy="23" r="2.5" fill="#0f172a"/><circle cx="47" cy="23" r="2.5" fill="#0f172a"/><circle cx="40" cy="30" r="2.5" fill="#0f172a"/><circle cx="33" cy="37" r="2.5" fill="#0f172a"/><circle cx="47" cy="37" r="2.5" fill="#0f172a"/></svg>`,
  soul: `<svg viewBox="0 0 80 60" fill="none"><path d="M40 10 C27 10 22 22 22 36 L22 48 L29 43 L35 48 L40 43 L45 48 L51 43 L58 48 L58 36 C58 22 53 10 40 10 Z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2"/><circle cx="34" cy="27" r="3" fill="#0c4a6e"/><circle cx="46" cy="27" r="3" fill="#0c4a6e"/></svg>`,
  tarot: `<svg viewBox="0 0 80 60" fill="none"><rect x="25" y="10" width="30" height="40" rx="4" fill="#312e81" stroke="#c4b5fd" stroke-width="2"/><circle cx="40" cy="30" r="8" stroke="#eab308" stroke-width="2"/><path d="M40 17 L40 43 M28 30 L52 30" stroke="#eab308" stroke-width="1.5"/></svg>`,
  buff: `<svg viewBox="0 0 80 60" fill="none"><rect x="26" y="22" width="28" height="16" rx="8" transform="rotate(-25 40 30)" fill="#ef4444" stroke="#fecaca" stroke-width="2"/><path d="M40 30 L52 24" stroke="#fff" stroke-width="2" opacity="0.5"/></svg>`,
  draw: `<svg viewBox="0 0 80 60" fill="none"><rect x="22" y="16" width="22" height="30" rx="3" fill="#1d4ed8" stroke="#93c5fd" stroke-width="2"/><rect x="34" y="12" width="22" height="30" rx="3" fill="#2563eb" stroke="#bfdbfe" stroke-width="2"/></svg>`,
  // Defaults por tipo
  monster: `<svg viewBox="0 0 80 60" fill="none"><path d="M22 44 C22 22 30 14 40 14 C50 14 58 22 58 44 Z" fill="#991b1b" stroke="#fca5a5" stroke-width="2"/><circle cx="33" cy="28" r="3.5" fill="#fef08a"/><circle cx="47" cy="28" r="3.5" fill="#fef08a"/><path d="M31 39 L36 35 L40 39 L44 35 L49 39" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`,
  treasure: `<svg viewBox="0 0 80 60" fill="none"><rect x="20" y="22" width="40" height="24" rx="4" fill="#92400e" stroke="#fbbf24" stroke-width="2"/><path d="M20 30 L60 30" stroke="#fbbf24" stroke-width="2"/><rect x="36" y="26" width="8" height="9" rx="2" fill="#fde047"/></svg>`,
  loot: `<svg viewBox="0 0 80 60" fill="none"><polygon points="40,12 58,28 40,48 22,28" fill="#1d4ed8" stroke="#93c5fd" stroke-width="2"/><polygon points="40,12 49,28 40,48 31,28" fill="#3b82f6" opacity="0.6"/></svg>`,
  character: `<svg viewBox="0 0 80 60" fill="none"><circle cx="40" cy="25" r="12" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/><circle cx="35" cy="24" r="2.2" fill="#0f172a"/><circle cx="45" cy="24" r="2.2" fill="#0f172a"/><path d="M24 50 C24 39 56 39 56 50" fill="#475569" stroke="#94a3b8" stroke-width="2"/></svg>`,
};

export function getCardArtSvg(card) {
  if (!card) return ART_BY_KEY.loot;
  if (ART_BY_KEY[card.id]) return ART_BY_KEY[card.id];
  if (card.subtype && ART_BY_KEY[card.subtype]) return ART_BY_KEY[card.subtype];
  if (card.type && ART_BY_KEY[card.type]) return ART_BY_KEY[card.type];
  return ART_BY_KEY.loot;
}
