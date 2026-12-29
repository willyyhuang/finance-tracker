import type { WidgetSize } from './types';

export const COLUMNS = 4;
export const WIDE_UNITS: Record<WidgetSize, number> = { quarter: 1, half: 2, full: 4 };
export const MEDIUM_UNITS: Record<WidgetSize, number> = { quarter: 2, half: 2, full: 4 };

function stretch(row: number[]) {
  const spans = [...row];
  for (let free = COLUMNS - spans.reduce((a, b) => a + b, 0); free > 0; free--) {
    spans[spans.lastIndexOf(Math.min(...spans))] += 1;
  }
  return spans;
}

export function fillRows(units: number[]) {
  const spans: number[] = [];
  let row: number[] = [];
  let used = 0;
  for (const unit of units) {
    if (used + unit > COLUMNS) {
      spans.push(...stretch(row));
      row = [];
      used = 0;
    }
    row.push(unit);
    used += unit;
  }
  return row.length ? [...spans, ...stretch(row)] : spans;
}
