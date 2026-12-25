export function formatCurrency(value: number | null | undefined) {
  return `${Number(value ?? 0).toLocaleString('fr-FR')} FCFA`;
}

function shortNumber(value: number, rounded: boolean) {
  return value.toLocaleString('fr-FR', { maximumFractionDigits: rounded ? 0 : 1 });
}

export function formatShortCurrency(value: number | null | undefined) {
  const amount = Number(value ?? 0);
  if (amount >= 1000000) {
    return `${shortNumber(amount / 1000000, amount >= 10000000)} M FCFA`;
  }
  if (amount >= 1000) {
    return `${shortNumber(amount / 1000, amount >= 100000)} k FCFA`;
  }
  return formatCurrency(amount);
}

export function formatDate(value: string | null | undefined, options?: Intl.DateTimeFormatOptions) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('fr-FR', options);
}

export function formatDateTime(value: string | null | undefined, options?: Intl.DateTimeFormatOptions) {
  if (!value) return '-';
  return new Date(value).toLocaleString('fr-FR', options);
}

export function formatPercent(value: number | null | undefined) {
  return `${Math.round(Number(value ?? 0))}%`;
}

/**
 * French pluralisation for UI labels written with `(s)`, `(x)` or `(es)` markers.
 *   plural(1, 'facture(s) liée(s)') -> '1 facture liée'
 *   plural(3, 'facture(s) liée(s)') -> '3 factures liées'
 *   plural(2, 'Projet(s) suivi(s)', { withCount: false }) -> 'Projets suivis'
 * In French, 0 and 1 take the singular.
 */
export function plural(count: number | null | undefined, phrase: string, options: { withCount?: boolean } = {}) {
  const value = Number.isFinite(Number(count)) ? Number(count) : 0;
  const many = Math.abs(value) >= 2;
  const words = phrase.replace(/\((s|x|es)\)/g, (_marker, suffix: string) => (many ? suffix : ''));
  return options.withCount === false ? words : `${formatCount(value)} ${words}`;
}

/** Formats an integer the French way: 1 235 (no-break space), not 1,235. */
export function formatCount(value: number) {
  // fr-FR groups with a narrow no-break space (U+202F), nearly invisible in bold Inter: use U+00A0.
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value).replace(/\u202f/g, '\u00a0');
}

/** Date lisible : « 25 déc. 2026 ». Un texte qui n’est pas une date ISO est rendu tel quel. */
export function dateLabel(value: string | null | undefined) {
  const raw = String(value ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(raw) || Number.isNaN(Date.parse(raw))) return raw;
  return formatDate(raw.slice(0, 10));
}
