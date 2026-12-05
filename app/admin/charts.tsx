"use client";
/* Small dependency-free SVG charts for the Betreiber-Dashboard: one series each, recessive grid, hover tooltip,
   table view. Colors come from the ChroniPlay tokens (gold for data, blood for errors as a labelled status). */
import { useId, useState } from "react";
import styles from "./admin.module.css";

type Point = { label: string; value: number; detail?: string };
const W = 640, H = 200, PAD = { top: 16, right: 12, bottom: 28, left: 44 };
const fmt = (n: number) => n.toLocaleString("de-DE");
function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v)), m = v / p;
  return (m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

export function Chart({ title, description, points, kind = "bar", tone = "gold", unit = "" }: {
  title: string; description: string; points: Point[]; kind?: "bar" | "line"; tone?: "gold" | "alert"; unit?: string;
}) {
  const id = useId(), [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...points.map(p => p.value)));
  const iw = W - PAD.left - PAD.right, ih = H - PAD.top - PAD.bottom, step = iw / Math.max(points.length, 1);
  const x = (i: number) => PAD.left + step * i + step / 2, y = (v: number) => PAD.top + ih - (v / max) * ih;
  const ticks = [0, max / 2, max];
  const labelEvery = Math.ceil(points.length / 6);
  const total = points.reduce((t, p) => t + p.value, 0);
  const active = hover === null ? null : points[hover];
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  return <figure className={styles.chart} data-tone={tone} aria-labelledby={id + "-t"} aria-describedby={id + "-d"}>
    <figcaption><strong id={id + "-t"}>{title}</strong><span id={id + "-d"}>{description} · gesamt {fmt(total)}{unit}</span></figcaption>
    <div className={styles.plot} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${points.map(p => `${p.label} ${fmt(p.value)}`).join(", ")}`} preserveAspectRatio="none">
        {ticks.map(t => <g key={t}>
          <line className={styles.grid} x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
          <text className={styles.axis} x={PAD.left - 8} y={y(t) + 4} textAnchor="end">{fmt(Math.round(t))}</text>
        </g>)}
        {kind === "bar" ? points.map((p, i) => {
          const bw = Math.max(2, step - 2), h = Math.max(p.value ? 2 : 0, ih - (y(p.value) - PAD.top));
          return <rect key={p.label} className={styles.mark} data-active={hover === i || undefined} x={x(i) - bw / 2} y={PAD.top + ih - h} width={bw} height={h} rx={Math.min(4, bw / 2)} />;
        }) : <>
          <path className={styles.area} d={`${path}L${x(points.length - 1)},${PAD.top + ih}L${x(0)},${PAD.top + ih}Z`} />
          <path className={styles.line} d={path} />
          {hover !== null && <><line className={styles.crosshair} x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + ih} /><circle className={styles.dot} cx={x(hover)} cy={y(points[hover].value)} r={5} /></>}
        </>}
        {points.map((p, i) => i % labelEvery === 0 && <text key={"l" + p.label} className={styles.axis} x={x(i)} y={H - 8} textAnchor="middle">{p.label}</text>)}
        {points.map((p, i) => <rect key={"h" + p.label} x={PAD.left + step * i} y={PAD.top} width={step} height={ih} fill="transparent"
          onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={-1} />)}
      </svg>
      {active && hover !== null && <div className={styles.tooltip} style={{ left: `${(x(hover) / W) * 100}%` }} role="status">
        <strong>{fmt(active.value)}{unit}</strong><span>{active.detail ?? active.label}</span>
      </div>}
    </div>
    <details className={styles.tableView}><summary>Als Tabelle</summary>
      <table><thead><tr><th scope="col">Zeitpunkt</th><th scope="col">Wert</th></tr></thead>
        <tbody>{points.map(p => <tr key={p.label}><td>{p.detail ?? p.label}</td><td>{fmt(p.value)}{unit}</td></tr>)}</tbody></table>
    </details>
  </figure>;
}

/** Share of a total as a thin meter with the numbers written out (never color alone). */
export function Meter({ label, value, max, hint }: { label: string; value: number; max: number; hint?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return <div className={styles.meter}>
    <div><span>{label}</span><strong>{fmt(value)} / {fmt(max)}</strong></div>
    <div className={styles.meterTrack} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}><span style={{ width: pct + "%" }} /></div>
    {hint && <small>{hint}</small>}
  </div>;
}
