import { useEffect, useRef, useState } from 'react';
import { formatCompact, formatMoney } from '../lib/money';

export interface Series { name: string; className: string; values: number[] }

const HEIGHT = 200;
const PAD = { left: 52, right: 8, top: 8, bottom: 22 };

function useWidth() {
  const ref = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => entry.contentRect.width && setWidth(entry.contentRect.width));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function scale(values: number[]) {
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const y = (v: number) => PAD.top + (HEIGHT - PAD.top - PAD.bottom) * (1 - (v - min) / span);
  return { y, ticks: [min, min + span / 2, min + span] };
}

export function Chart({ type, labels, series, format, currency }: {
  type: 'bar' | 'line'; labels: string[]; series: Series[]; currency?: string; format?: (v: number) => string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [ref, WIDTH] = useWidth();
  const { y, ticks } = scale(series.flatMap(s => s.values));
  const step = (WIDTH - PAD.left - PAD.right) / Math.max(labels.length, 1);
  const x = (i: number) => PAD.left + step * (i + 0.5);
  const full = format ?? ((v: number) => formatMoney(v, currency!));
  const short = format ?? ((v: number) => formatCompact(v, currency!));
  const empty = series.every(s => s.values.every(v => !v));
  const barWidth = Math.min(18, (step * 0.7) / series.length);
  const labelEvery = Math.ceil((labels.length * 30) / (WIDTH - PAD.left - PAD.right));
  return (
    <figure className={empty ? 'chart no-data' : 'chart'} ref={ref}>
      <figcaption className="legend">
        {active === null
          ? series.map(s => <span key={s.name} className={s.className}>{s.name}</span>)
          : <>
              <strong>{labels[active]}</strong>
              {series.map(s => s.values[active] !== undefined && (
                <span key={s.name} className={s.className}>{full(s.values[active])}</span>
              ))}
            </>}
      </figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={series.map(s => s.name).join(' and ')}
        onMouseLeave={() => setActive(null)}>
        {ticks.map(t => (
          <g key={t} className="grid-line">
            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(t)} y2={y(t)} />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end">{short(t)}</text>
          </g>
        ))}
        {series.map((s, n) => type === 'bar'
          ? s.values.map((v, i) => (
            <rect key={`${s.name}${i}`} className={s.className} rx={3} width={barWidth}
              x={x(i) - (barWidth * series.length) / 2 + n * barWidth + 1}
              y={Math.min(y(v), y(0))} height={Math.abs(y(v) - y(0))} />
          ))
          : <g key={s.name} className={s.className}>
              <polyline points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
              {s.values.map((v, i) => (active === i || s.values.length === 1) && <circle key={i} cx={x(i)} cy={y(v)} r={4} />)}
            </g>)}
        {labels.map((label, i) => (
          <g key={i} onMouseEnter={() => setActive(i)} onClick={() => setActive(i)}>
            <rect className="hit" x={x(i) - step / 2} y={0} width={step} height={HEIGHT} />
            {i % labelEvery === 0 && <text className="axis-label" x={x(i)} y={HEIGHT - 6} textAnchor="middle">{label}</text>}
          </g>
        ))}
        {empty && <text className="empty-label" x={(WIDTH + PAD.left) / 2} y={HEIGHT / 2} textAnchor="middle">No data in this range</text>}
      </svg>
    </figure>
  );
}

export function Donut({ slices, total, label, active, onHover, onLeave, onSelect }: {
  slices: { key: string; value: number; color: string }[]; total: string; label: string; active?: string;
  onHover: (key: string, anchor: Element) => void; onLeave: () => void; onSelect: (key: string, anchor: Element) => void;
}) {
  const sum = slices.reduce((t, s) => t + s.value, 0) || 1;
  const shares = slices.map(s => (s.value / sum) * 100);
  const offsets = shares.map((_, i) => 25 - shares.slice(0, i).reduce((t, share) => t + share, 0));
  return (
    <svg className="donut" viewBox="0 0 42 42" role="img" aria-label={`${label}: ${total}`}>
      <circle className="track" cx="21" cy="21" r="15.915" />
      {slices.map((s, i) => {
        const share = shares[i];
        return (
          <circle key={s.key} cx="21" cy="21" r="15.915" stroke={s.color}
            className={active ? (active === s.key ? 'slice active' : 'slice dimmed') : 'slice'}
            onMouseEnter={e => onHover(s.key, e.currentTarget.ownerSVGElement!)} onMouseLeave={onLeave}
            onClick={e => onSelect(s.key, e.currentTarget.ownerSVGElement!)}
            strokeDasharray={`${Math.max(share - 0.6, 0.2)} ${100 - Math.max(share - 0.6, 0.2)}`} strokeDashoffset={offsets[i]} />
        );
      })}
      <text x="21" y="20.5" className="donut-total">{total}</text>
      <text x="21" y="25.5" className="donut-label">{label}</text>
    </svg>
  );
}

export function Progress({ ratio, color }: { ratio: number; color?: string }) {
  return (
    <svg className="progress" viewBox="0 0 100 4" preserveAspectRatio="none" role="img" aria-label={`${Math.round(ratio * 100)}%`}>
      <rect className="track" width="100" height="4" />
      <rect className={ratio > 1 ? 'over' : 'fill'} width={Math.min(ratio, 1) * 100} height="4" fill={ratio > 1 ? undefined : color} />
    </svg>
  );
}
