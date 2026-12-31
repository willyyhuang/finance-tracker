export const currencies: string[] = Intl.supportedValuesOf('currency');

const formatters = new Map<string, Intl.NumberFormat>();
function formatter(locale: string | undefined, options: Intl.NumberFormatOptions) {
  const key = `${locale}${JSON.stringify(options)}`;
  let cached = formatters.get(key);
  if (!cached) formatters.set(key, cached = new Intl.NumberFormat(locale, options));
  return cached;
}

export const decimals = (currency: string) =>
  formatter('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;

export function parseNumber(text: string) {
  let s = text.trim();
  const negative = /^\(.*\)$/.test(s) || s.includes('-');
  s = s.replace(/[^\d.,]/g, '');
  const decimalComma = /,\d{1,2}$/.test(s) && !/\.\d*$/.test(s.slice(s.lastIndexOf(',')));
  s = decimalComma ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  return (negative ? -1 : 1) * Number(s);
}

export const toMinor = (value: number, currency: string) => Math.round(value * 10 ** decimals(currency));
export const toMajor = (minor: number, currency: string) => minor / 10 ** decimals(currency);
export const toInput = (minor: number, currency: string) => toMajor(minor, currency).toFixed(decimals(currency));

export const formatMoney = (minor: number, currency: string) =>
  formatter(undefined, { style: 'currency', currency }).format(toMajor(minor, currency));

export const formatCompact = (minor: number, currency: string) =>
  formatter(undefined, {
    style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1, minimumFractionDigits: 0,
  }).format(toMajor(minor, currency));
