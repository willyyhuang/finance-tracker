export const currencies: string[] = Intl.supportedValuesOf('currency');

export const decimals = (currency: string) =>
  new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;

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
  new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(toMajor(minor, currency));

export const formatCompact = (minor: number, currency: string) =>
  new Intl.NumberFormat(undefined, {
    style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1, minimumFractionDigits: 0,
  }).format(toMajor(minor, currency));
