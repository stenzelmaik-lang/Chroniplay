"use client";
/* eslint-disable @next/next/no-img-element -- Lokales Szenenbild mit gezeichneter Ersatzkulisse. */
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import type { QuestLook, Scenery as SceneryId, Weather } from '@/domain/quests/presentation';
import css from './scenery.module.css';

/**
 * Kulisse der Nachtgeschäfte: gemaltes Szenenbild, solange keins da ist eine gezeichnete Parallax-Kulisse
 * (Ferne, Mitte, Nähe) je Ortstyp, darüber Wetter als Partikel, Nebel, Licht und Vignette.
 * Alles ist aus dem Seed der Quest abgeleitet: dieselbe Quest sieht immer gleich aus.
 */

const W = 1600, H = 900, HORIZON = 600;
type Rng = () => number;
function rng(seed: number): Rng { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const between = (r: Rng, a: number, b: number) => a + r() * (b - a);

const FAR = '#26364e', MID = '#111a28', NEAR = '#04070c';
const LIT = '#f2c16a', COLD = '#cfe3f2';

/** Fenster: ein paar warm erleuchtet, der Rest dunkel. */
function windows(r: Rng, x: number, y: number, w: number, h: number, key: string, { cols = 0, rows = 0, lit = .28, color = LIT } = {}): ReactNode[] {
  const c = cols || Math.max(1, Math.floor(w / 34)), rr = rows || Math.max(1, Math.floor(h / 48)), out: ReactNode[] = [];
  const gx = w / c, gy = h / rr, ww = Math.min(16, gx * .45), wh = Math.min(24, gy * .5);
  for (let i = 0; i < c; i++) for (let j = 0; j < rr; j++) {
    const on = r() < lit, wx = x + gx * i + (gx - ww) / 2, wy = y + gy * j + (gy - wh) / 2;
    out.push(<rect key={`${key}-${i}-${j}`} x={wx} y={wy} width={ww} height={wh} rx={1} fill={on ? color : '#0a0f18'} opacity={on ? between(r, .55, .95) : .8} className={on && r() < .12 ? css.flicker : undefined} filter={on ? 'url(#cp-glow)' : undefined} />);
  }
  return out;
}

/** Niederrheinisches Giebelhaus (Treppen- oder Spitzgiebel). */
function house(r: Rng, x: number, base: number, w: number, h: number, fill: string, key: string, lit = .3): ReactNode {
  const top = base - h, roof = between(r, .35, .7) * w, stepped = r() < .35;
  const gable = stepped
    ? `M${x},${top} L${x},${top - roof * .3} L${x + w * .2},${top - roof * .3} L${x + w * .2},${top - roof * .6} L${x + w * .4},${top - roof * .6} L${x + w * .4},${top - roof} L${x + w * .6},${top - roof} L${x + w * .6},${top - roof * .6} L${x + w * .8},${top - roof * .6} L${x + w * .8},${top - roof * .3} L${x + w},${top - roof * .3} L${x + w},${top} Z`
    : `M${x - 4},${top} L${x + w / 2},${top - roof} L${x + w + 4},${top} Z`;
  const chimney = r() < .5 ? <rect x={x + w * between(r, .15, .7)} y={top - roof * .8} width={10} height={roof * .5} fill={fill} /> : null;
  return <g key={key}>{chimney}<path d={gable} fill={fill} /><rect x={x} y={top} width={w} height={h} fill={fill} />{windows(r, x + 6, top + 14, w - 12, h - 40, key, { lit })}</g>;
}

function moon(r: Rng, key = 'moon'): ReactNode {
  const x = between(r, 1000, 1400), y = between(r, 110, 190);
  return <g key={key} className={css.moon}><circle cx={x} cy={y} r={120} fill="url(#cp-moonhalo)" /><circle cx={x} cy={y} r={38} fill="#e9e2cf" opacity={.92} /><circle cx={x + 12} cy={y - 8} r={34} fill="#cfc6ae" opacity={.35} /></g>;
}
function stars(r: Rng): ReactNode[] { return Array.from({ length: 70 }, (_, i) => <circle key={'s' + i} cx={r() * W} cy={r() * 380} r={r() < .1 ? 1.6 : .9} fill="#dfe8f5" opacity={between(r, .15, .7)} className={r() < .2 ? css.twinkle : undefined} style={{ animationDelay: `${r() * 4}s` }} />); }

function skyline(r: Rng, base: number, minH: number, maxH: number, fill: string, key: string, lit = .12): ReactNode[] {
  const out: ReactNode[] = []; let x = -40, i = 0;
  while (x < W + 40) { const w = between(r, 50, 130); out.push(house(r, x, base, w, between(r, minH, maxH), fill, `${key}${i++}`, lit)); x += w + between(r, -6, 4); }
  return out;
}
/** Die Schwanenburg als Wahrzeichen am Horizont. */
function castle(x: number, base: number, fill: string): ReactNode {
  return <g key="castle"><rect x={x} y={base - 210} width={56} height={210} fill={fill} /><path d={`M${x - 6},${base - 210} L${x + 28},${base - 290} L${x + 62},${base - 210} Z`} fill={fill} />
    <rect x={x + 56} y={base - 120} width={160} height={120} fill={fill} /><path d={`M${x + 56},${base - 120} L${x + 136},${base - 165} L${x + 216},${base - 120} Z`} fill={fill} />
    <rect x={x + 22} y={base - 180} width={10} height={16} fill={LIT} opacity={.7} filter="url(#cp-glow)" /></g>;
}
function spire(x: number, base: number, fill: string): ReactNode { return <g key={'sp' + x}><rect x={x} y={base - 170} width={40} height={170} fill={fill} /><path d={`M${x - 4},${base - 170} L${x + 20},${base - 300} L${x + 44},${base - 170} Z`} fill={fill} /></g>; }

function pine(x: number, base: number, h: number, fill: string, key: string): ReactNode {
  const w = h * .38, tiers = 4, parts: string[] = [];
  for (let t = 0; t < tiers; t++) { const y = base - h * (t / tiers) - h * .1, tw = w * (1 - t / tiers * .75); parts.push(`M${x - tw},${y} L${x},${y - h * .42} L${x + tw},${y} Z`); }
  return <path key={key} d={parts.join(' ') + ` M${x - 4},${base} h8 v${-h * .14} h-8 Z`} fill={fill} />;
}
function bareTree(r: Rng, x: number, base: number, h: number, fill: string, key: string, depth = 5): ReactNode {
  const segs: string[] = [];
  const grow = (px: number, py: number, len: number, ang: number, d: number, wdt: number) => {
    const nx = px + Math.cos(ang) * len, ny = py + Math.sin(ang) * len;
    segs.push(`<path d="M${px.toFixed(1)},${py.toFixed(1)} L${nx.toFixed(1)},${ny.toFixed(1)}" stroke-width="${wdt.toFixed(1)}"/>`);
    if (d <= 0) return;
    const n = d > 3 ? 2 : 2 + (r() < .4 ? 1 : 0);
    for (let i = 0; i < n; i++) grow(nx, ny, len * between(r, .62, .8), ang + between(r, -.65, .65), d - 1, wdt * .62);
  };
  grow(x, base, h * .32, -Math.PI / 2 + between(r, -.08, .08), depth, h * .05);
  return <g key={key} stroke={fill} strokeLinecap="round" fill="none" dangerouslySetInnerHTML={{ __html: segs.join('') }} />;
}

function lamp(x: number, base: number, h: number, key: string, color = '#f3b562'): ReactNode {
  return <g key={key}><path d={`M${x},${base - h} L${x - 210},${base + 40} L${x + 210},${base + 40} Z`} fill="url(#cp-cone)" opacity={.55} className={css.lampCone} />
    <rect x={x - 3} y={base - h} width={6} height={h} fill={NEAR} /><path d={`M${x - 16},${base - h} h32 l-6,-18 h-20 Z`} fill={NEAR} />
    <circle cx={x} cy={base - h + 4} r={9} fill={color} filter="url(#cp-glow-strong)" className={css.lampBulb} /></g>;
}

/** Ferne, Mitte, Nähe je Ortstyp. */
function layers(id: SceneryId, seed: number): { far: ReactNode[]; mid: ReactNode[]; near: ReactNode[]; sky: ReactNode[] } {
  const r = rng(seed), outdoors = id !== 'parkhaus';
  const sky = outdoors ? [<ellipse key="glow" cx={between(r, 500, 1100)} cy={HORIZON - 30} rx={900} ry={160} fill="url(#cp-horizon)" />, ...stars(r), moon(r)] : [];
  const far: ReactNode[] = [], mid: ReactNode[] = [], near: ReactNode[] = [];
  switch (id) {
    case 'gasse': {
      far.push(...skyline(r, HORIZON - 40, 90, 170, FAR, 'f'), castle(between(r, 200, 500), HORIZON - 40, FAR), spire(between(r, 900, 1300), HORIZON - 40, FAR));
      mid.push(...skyline(r, HORIZON + 30, 180, 300, MID, 'm', .35));
      near.push(lamp(between(r, 260, 420), HORIZON + 130, 330, 'l1'), lamp(between(r, 1180, 1360), HORIZON + 130, 330, 'l2'),
        <path key="esc" d={`M1500,${HORIZON - 260} h-120 v12 h120 M1500,${HORIZON - 150} h-120 v12 h120 M1390,${HORIZON - 248} l100,98 M1500,${HORIZON - 40} h-120 v12 h120 M1390,${HORIZON - 138} l100,98`} stroke={NEAR} strokeWidth={6} fill="none" />,
        <rect key="wall" x={1490} y={HORIZON - 420} width={130} height={560} fill={NEAR} />);
      break;
    }
    case 'kirmes': {
      far.push(...skyline(r, HORIZON - 20, 60, 120, FAR, 'f', .08));
      const cx = between(r, 1050, 1250), cy = HORIZON - 230, rad = 200, bulbs: ReactNode[] = [], spokes: string[] = [];
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, x2 = Math.cos(a) * rad, y2 = Math.sin(a) * rad; spokes.push(`M0,0 L${x2.toFixed(1)},${y2.toFixed(1)}`);
        bulbs.push(<circle key={'b' + i} cx={x2} cy={y2} r={5} fill={['#ffd27a', '#ff6a7a', '#7ad8ff'][i % 3]} filter="url(#cp-glow)" className={css.bulb} style={{ animationDelay: `${i * .12}s` }} />); }
      mid.push(<g key="wheel" transform={`translate(${cx},${cy})`}><g className={css.wheel}><circle r={rad} fill="none" stroke={MID} strokeWidth={8} /><circle r={rad * .55} fill="none" stroke={MID} strokeWidth={4} /><path d={spokes.join(' ')} stroke={MID} strokeWidth={3} />{bulbs}</g>
        <path d={`M0,0 L-120,${HORIZON + 60 - cy} M0,0 L120,${HORIZON + 60 - cy}`} stroke={MID} strokeWidth={14} /></g>);
      for (let i = 0; i < 5; i++) { const x = 60 + i * 190 + between(r, -20, 20), w = between(r, 140, 170), y = HORIZON + 60;
        mid.push(<g key={'booth' + i}><rect x={x} y={y - 120} width={w} height={120} fill={MID} /><rect x={x + 12} y={y - 90} width={w - 24} height={50} fill={['#e8a24a', '#d65a5a', '#6ab0d8'][i % 3]} opacity={.35} filter="url(#cp-glow)" />
          <path d={`M${x - 10},${y - 120} L${x + w / 2},${y - 170} L${x + w + 10},${y - 120} Z`} fill={i % 2 ? '#3a1820' : '#1d2a3a'} /></g>); }
      const garland = (y0: number, sag: number, k: string) => { const pts: ReactNode[] = []; for (let i = 0; i <= 24; i++) { const t = i / 24, x = t * W, y = y0 + Math.sin(t * Math.PI * 3) * 0 + sag * 4 * (t * 3 % 1) * (1 - t * 3 % 1);
        pts.push(<circle key={k + i} cx={x} cy={y} r={4} fill={['#ffe6a0', '#ff8a8a', '#a0e4ff'][i % 3]} filter="url(#cp-glow)" className={css.bulb} style={{ animationDelay: `${i * .2}s` }} />); }
        return <g key={k}><path d={`M0,${y0} Q${W / 6},${y0 + sag * 2} ${W / 3},${y0} T${W * 2 / 3},${y0} T${W},${y0}`} stroke="#05070b" strokeWidth={2} fill="none" />{pts}</g>; };
      near.push(garland(120, 40, 'g1'), garland(60, 30, 'g2'));
      break;
    }
    case 'friedhof': {
      for (let i = 0; i < 26; i++) far.push(pine(i * 66 + between(r, -10, 10), HORIZON - 10, between(r, 120, 200), FAR, 'fp' + i));
      const cx = between(r, 950, 1200);
      far.push(<g key="chapel"><rect x={cx} y={HORIZON - 170} width={140} height={160} fill={FAR} /><path d={`M${cx - 10},${HORIZON - 170} L${cx + 70},${HORIZON - 240} L${cx + 150},${HORIZON - 170} Z`} fill={FAR} />
        <rect x={cx + 55} y={HORIZON - 320} width={30} height={90} fill={FAR} /><path d={`M${cx + 52},${HORIZON - 320} L${cx + 70},${HORIZON - 370} L${cx + 88},${HORIZON - 320} Z`} fill={FAR} /><path d={`M${cx + 60},${HORIZON - 120} a10,14 0 0 1 20,0 v30 h-20 Z`} fill={LIT} opacity={.6} filter="url(#cp-glow)" /></g>);
      for (let i = 0; i < 18; i++) { const x = between(r, 20, 1580), y = HORIZON + between(r, 20, 120), s = between(r, .7, 1.3), k = 'gr' + i;
        mid.push(r() < .4 ? <path key={k} d={`M${x - 6 * s},${y} v${-56 * s} h${-16 * s} v${-12 * s} h${16 * s} v${-16 * s} h${12 * s} v${16 * s} h${16 * s} v${12 * s} h${-16 * s} v${56 * s} Z`} fill={MID} transform={`rotate(${between(r, -8, 8)} ${x} ${y})`} />
          : <path key={k} d={`M${x - 22 * s},${y} v${-50 * s} a${22 * s},${22 * s} 0 0 1 ${44 * s},0 v${50 * s} Z`} fill={MID} transform={`rotate(${between(r, -6, 6)} ${x} ${y})`} />); }
      const fence: string[] = []; for (let x = 0; x < W; x += 26) fence.push(`M${x},${HORIZON + 230} v-120 l4,-14 l4,14 v120`);
      near.push(<path key="fence" d={fence.join(' ') + ` M0,${HORIZON + 130} H${W} M0,${HORIZON + 200} H${W}`} stroke={NEAR} strokeWidth={5} fill="none" />, bareTree(r, 120, HORIZON + 300, 900, NEAR, 'bt1', 6));
      break;
    }
    case 'wald': {
      for (let i = 0; i < 30; i++) far.push(pine(i * 56 + between(r, -10, 10), HORIZON - 30, between(r, 140, 230), FAR, 'fp' + i));
      for (let i = 0; i < 18; i++) mid.push(pine(i * 95 + between(r, -20, 20), HORIZON + 60, between(r, 260, 380), MID, 'mp' + i));
      near.push(<rect key="t1" x={40} y={0} width={90} height={H} fill={NEAR} />, <rect key="t2" x={1430} y={0} width={120} height={H} fill={NEAR} />, bareTree(r, 1300, HORIZON + 300, 700, NEAR, 'bt', 5),
        ...Array.from({ length: 14 }, (_, i) => <path key={'fern' + i} d={`M${i * 120 + between(r, 0, 60)},${H} q20,-90 60,-120 q-10,60 -30,120 Z`} fill={NEAR} />));
      break;
    }
    case 'hafen': {
      far.push(...skyline(r, HORIZON - 30, 60, 110, FAR, 'f', .06));
      for (let c = 0; c < 3; c++) { const x = 200 + c * 480 + between(r, -60, 60), top = HORIZON - between(r, 330, 400), lattice: string[] = [];
        for (let y = top; y < HORIZON; y += 30) lattice.push(`M${x},${y} l30,30 M${x + 30},${y} l-30,30`);
        far.push(<g key={'crane' + c}><path d={`M${x},${top} V${HORIZON} M${x + 30},${top} V${HORIZON} ${lattice.join(' ')} M${x - 160},${top} H${x + 260} M${x + 15},${top} V${top - 60} L${x - 150},${top} M${x + 15},${top - 60} L${x + 250},${top}`} stroke={FAR} strokeWidth={5} fill="none" />
          <circle cx={x + 15} cy={top - 62} r={4} fill="#ff4040" className={css.blink} filter="url(#cp-glow)" /></g>); }
      const tones = ['#2a1d1d', '#1d2a33', '#2b2716', '#162420'];
      for (let i = 0; i < 12; i++) { const x = i * 140 + between(r, -10, 10), stack = 1 + Math.floor(r() * 3);
        for (let s = 0; s < stack; s++) { const y = HORIZON + 80 - (s + 1) * 70, ribs: string[] = []; for (let k = 8; k < 128; k += 12) ribs.push(`M${x + k},${y + 6} v58`);
          mid.push(<g key={`ct${i}-${s}`}><rect x={x} y={y} width={136} height={68} fill={tones[(i + s) % 4]} stroke={MID} strokeWidth={3} /><path d={ribs.join(' ')} stroke="#0008" strokeWidth={2} /></g>); } }
      near.push(lamp(between(r, 600, 900), HORIZON + 120, 360, 'hl', '#f7a649'), <path key="bol" d={`M120,${H} v-120 a30,18 0 0 1 60,0 v120 Z M1380,${H} v-80 h140 v80 Z`} fill={NEAR} />,
        <path key="chain" d={`M180,${HORIZON + 200} Q500,${HORIZON + 300} 820,${HORIZON + 230}`} stroke={NEAR} strokeWidth={8} strokeDasharray="14 6" fill="none" />);
      break;
    }
    case 'bar': {
      far.push(...skyline(r, HORIZON - 120, 60, 160, FAR, 'f', .1));
      const bricks: string[] = []; for (let y = 120; y < HORIZON + 160; y += 22) for (let x = (y / 22) % 2 ? 0 : 30; x < W; x += 60) bricks.push(`M${x},${y} h56`);
      mid.push(<rect key="wall" x={0} y={100} width={W} height={HORIZON + 200} fill="#141017" />, <path key="bricks" d={bricks.join(' ')} stroke="#1d161c" strokeWidth={18} />,
        <g key="door"><rect x={640} y={HORIZON - 260} width={170} height={300} fill="#2a1a10" /><rect x={652} y={HORIZON - 248} width={146} height={288} fill="url(#cp-door)" filter="url(#cp-glow)" className={css.flicker} /><rect x={690} y={HORIZON - 150} width={40} height={190} fill="#120a06" opacity={.75} />
          <path d={`M640,${HORIZON + 40} L540,${HORIZON + 300} L910,${HORIZON + 300} L810,${HORIZON + 40} Z`} fill="#f0a65a" opacity={.12} /></g>,
        <g key="neon" className={css.neon}><path d="M980,180 l-50,90 h40 l-30,80 l90,-110 h-44 l40,-60 Z" fill="none" stroke="#ff3fa4" strokeWidth={7} filter="url(#cp-glow-strong)" /><rect x={1080} y={210} width={300} height={80} rx={14} fill="none" stroke="#3fe0ff" strokeWidth={6} filter="url(#cp-glow-strong)" />
          <path d="M1200,228 h60 l-30,30 Z M1230,258 v20 M1212,278 h36" stroke="#3fe0ff" strokeWidth={4} fill="none" filter="url(#cp-glow)" /></g>,
        <path key="esc" d={`M120,140 h300 v10 h-300 M120,320 h300 v10 h-300 M150,150 l240,170 M120,140 v360 M420,140 v360`} stroke="#07060a" strokeWidth={7} fill="none" />);
      near.push(<g key="dump"><rect x={1150} y={HORIZON + 30} width={300} height={170} rx={6} fill={NEAR} /><path d={`M1140,${HORIZON + 30} l20,-40 h280 l20,40 Z`} fill="#0b1018" /></g>,
        <g key="barrels"><rect x={160} y={HORIZON + 60} width={90} height={130} rx={10} fill={NEAR} /><rect x={260} y={HORIZON + 80} width={90} height={110} rx={10} fill={NEAR} /><path d={`M150,${HORIZON + 60} q50,-30 110,0`} stroke="#ff7a2a" strokeWidth={0} /></g>);
      break;
    }
    case 'villa': {
      for (let i = 0; i < 16; i++) far.push(bareTree(r, i * 110 + between(r, -20, 20), HORIZON - 20, between(r, 260, 360), FAR, 'ft' + i, 5));
      const x = between(r, 420, 620), w = 760, base = HORIZON + 40;
      mid.push(<g key="villa"><path d={`M${x - 20},${base - 300} L${x + 80},${base - 400} H${x + w - 80} L${x + w + 20},${base - 300} Z`} fill={MID} /><rect x={x} y={base - 300} width={w} height={300} fill={MID} />
        <rect x={x + w / 2 - 90} y={base - 460} width={180} height={170} fill={MID} /><path d={`M${x + w / 2 - 110},${base - 460} L${x + w / 2},${base - 540} L${x + w / 2 + 110},${base - 460} Z`} fill={MID} />
        {windows(r, x + 30, base - 280, w - 60, 240, 'vw', { cols: 9, rows: 2, lit: .3 })}{windows(r, x + w / 2 - 70, base - 440, 140, 120, 'vt', { cols: 2, rows: 1, lit: .6 })}</g>);
      const bars: string[] = []; for (let bx = 0; bx < W; bx += 30) bars.push(`M${bx},${H} V${HORIZON + 150} l-6,-14 M${bx},${HORIZON + 136} l6,-14`);
      near.push(<rect key="hedge" x={0} y={HORIZON + 180} width={W} height={160} fill={NEAR} rx={30} />, <path key="fence" d={bars.join(' ') + ` M0,${HORIZON + 170} H${W} M0,${HORIZON + 230} H${W}`} stroke={NEAR} strokeWidth={5} fill="none" />,
        lamp(between(r, 150, 300), HORIZON + 160, 300, 'vl'));
      break;
    }
    case 'museum': {
      for (let i = 0; i < 16; i++) far.push(bareTree(r, i * 110, HORIZON - 30, between(r, 220, 320), FAR, 'ft' + i, 5));
      const x = 160, w = 1280, base = HORIZON + 40, cols: ReactNode[] = [];
      for (let i = 0; i < 8; i++) { const cx = x + w / 2 - 280 + i * 80; cols.push(<rect key={'col' + i} x={cx} y={base - 300} width={34} height={260} fill="#151e2c" />); }
      mid.push(<g key="museum"><rect x={x} y={base - 260} width={w} height={260} fill={MID} />{windows(r, x + 20, base - 230, 330, 180, 'mw1', { cols: 5, rows: 2, lit: .2, color: COLD })}{windows(r, x + w - 350, base - 230, 330, 180, 'mw2', { cols: 5, rows: 2, lit: .2, color: COLD })}
        <rect x={x + w / 2 - 320} y={base - 340} width={640} height={340} fill="#0c1320" /><path d={`M${x + w / 2 - 340},${base - 340} L${x + w / 2},${base - 430} L${x + w / 2 + 340},${base - 340} Z`} fill={MID} />{cols}
        <rect x={x + w / 2 - 50} y={base - 130} width={100} height={130} fill={LIT} opacity={.35} filter="url(#cp-glow-strong)" /></g>);
      near.push(<path key="steps" d={`M300,${HORIZON + 40} H1300 l40,40 H260 Z M240,${HORIZON + 80} H1360 l40,40 H200 Z`} fill="#0a101a" />, lamp(220, HORIZON + 200, 320, 'ml1'), lamp(1380, HORIZON + 200, 320, 'ml2'));
      break;
    }
    case 'klinik': {
      far.push(...skyline(r, HORIZON - 40, 60, 120, FAR, 'f', .08));
      const x = 260, w = 1080, base = HORIZON + 50;
      mid.push(<g key="klinik"><rect x={x} y={base - 440} width={w} height={440} fill={MID} />{windows(r, x + 20, base - 420, w - 40, 340, 'kw', { cols: 18, rows: 7, lit: .35, color: COLD })}
        <rect x={x + w / 2 - 180} y={base - 90} width={360} height={90} fill="#0b1320" /><rect x={x + w / 2 - 210} y={base - 110} width={420} height={22} fill="#1b2738" />
        <g className={css.flicker}><rect x={x + w - 120} y={base - 520} width={80} height={80} rx={8} fill="#0b1018" /><path d={`M${x + w - 92},${base - 508} h24 v20 h20 v24 h-20 v20 h-24 v-20 h-20 v-24 h20 Z`} fill="#ff3a3a" filter="url(#cp-glow-strong)" /></g></g>);
      near.push(<path key="barrier" d={`M140,${HORIZON + 160} h30 v-90 h-30 Z M170,${HORIZON + 90} L640,${HORIZON + 80}`} stroke={NEAR} strokeWidth={12} fill={NEAR} />, lamp(1450, HORIZON + 180, 340, 'kl', '#dfefff'));
      break;
    }
    case 'parkhaus': {
      const decks: ReactNode[] = [];
      for (let i = 0; i < 4; i++) { const y = 80 + i * 40; decks.push(<path key={'ceil' + i} d={`M0,${y} H${W} L${W - 240 + i * 50},${y + 60} H${240 - i * 50} Z`} fill={i % 2 ? '#141a22' : '#10151c'} />); }
      far.push(<rect key="back" x={0} y={0} width={W} height={H} fill="#0b0f15" />, <rect key="exit" x={720} y={HORIZON - 160} width={160} height={110} fill="#173a26" opacity={.8} filter="url(#cp-glow)" />);
      for (let i = 0; i < 5; i++) { const x = 330 + i * 235; far.push(<rect key={'fl' + i} x={x} y={250} width={150} height={8} fill={COLD} filter="url(#cp-glow-strong)" className={i === 3 ? css.flickerHard : undefined} />); }
      mid.push(...decks, ...[0, 1, 2, 3].map(i => <rect key={'pillar' + i} x={180 + i * 400} y={200} width={70} height={HORIZON + 80 - 200} fill="#1a2029" />),
        <path key="car1" d={`M260,${HORIZON + 60} q20,-70 110,-80 h160 q70,0 110,60 l40,20 v40 H260 Z`} fill="#0d1218" />, <path key="car2" d={`M1080,${HORIZON + 60} q20,-60 100,-70 h150 q60,0 100,50 l40,20 v40 H1080 Z`} fill="#0d1218" />,
        <text key="p" x={1460} y={260} fill="#d8e6f0" opacity={.25} fontSize={90} fontFamily="system-ui" fontWeight={800}>P2</text>);
      near.push(<rect key="pl" x={0} y={0} width={110} height={H} fill={NEAR} />, <rect key="pr" x={1500} y={0} width={100} height={H} fill={NEAR} />, <path key="lines" d={`M200,${H} L600,${HORIZON + 80} M1400,${H} L1000,${HORIZON + 80}`} stroke="#c9b25a" strokeWidth={6} opacity={.35} />);
      break;
    }
    case 'land': {
      far.push(<path key="hz" d={`M0,${HORIZON - 30} Q400,${HORIZON - 60} 800,${HORIZON - 35} T${W},${HORIZON - 40} V${H} H0 Z`} fill={FAR} />);
      for (let i = 0; i < 4; i++) { const x = 150 + i * 380 + between(r, -40, 40), y = HORIZON - 40, hh = between(r, 160, 220);
        far.push(<g key={'wt' + i}><path d={`M${x - 3},${y} L${x - 1},${y - hh} h2 L${x + 3},${y} Z`} fill={FAR} /><g className={css.rotor} style={{ transformOrigin: `${x}px ${y - hh}px`, animationDuration: `${between(r, 8, 14)}s` }}>
          <path d={`M${x},${y - hh} l-2,-70 h4 Z M${x},${y - hh} l60,36 l-2,4 Z M${x},${y - hh} l-60,36 l2,4 Z`} fill={FAR} /></g><circle cx={x} cy={y - hh} r={3} fill="#ff4040" className={css.blink} filter="url(#cp-glow)" /></g>); }
      const bx = between(r, 850, 1100);
      mid.push(<path key="field" d={`M0,${HORIZON + 10} Q600,${HORIZON - 20} ${W},${HORIZON + 20} V${H} H0 Z`} fill={MID} />,
        <g key="barn"><path d={`M${bx},${HORIZON} v-160 l140,-90 l140,90 v160 Z`} fill="#0c121c" /><rect x={bx + 100} y={HORIZON - 120} width={80} height={120} fill={LIT} opacity={.4} filter="url(#cp-glow-strong)" className={css.flicker} /></g>);
      const posts: string[] = []; for (let x = 0; x < W; x += 90) posts.push(`M${x},${HORIZON + 260} v-110`);
      near.push(<path key="road" d={`M560,${H} L760,${HORIZON + 20} H840 L1120,${H} Z`} fill="#0a0e15" />, <path key="mark" d={`M800,${HORIZON + 40} L800,${H}`} stroke="#d8d0b0" strokeWidth={4} strokeDasharray="30 30" opacity={.25} />,
        <path key="posts" d={posts.join(' ') + ` M0,${HORIZON + 170} H${W} M0,${HORIZON + 210} H${W}`} stroke={NEAR} strokeWidth={6} fill="none" />);
      break;
    }
  }
  return { sky, far, mid, near };
}

const Defs = () => <defs>
  <filter id="cp-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
  <filter id="cp-glow-strong" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="9" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
  <radialGradient id="cp-horizon"><stop offset="0" stopColor="#f3a55a" stopOpacity=".22" /><stop offset=".5" stopColor="#c0705a" stopOpacity=".08" /><stop offset="1" stopColor="#c0705a" stopOpacity="0" /></radialGradient>
  <radialGradient id="cp-moonhalo"><stop offset="0" stopColor="#e9e2cf" stopOpacity=".35" /><stop offset="1" stopColor="#e9e2cf" stopOpacity="0" /></radialGradient>
  <linearGradient id="cp-door" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f0a65a" stopOpacity=".35" /><stop offset=".7" stopColor="#f0a65a" stopOpacity=".6" /><stop offset="1" stopColor="#ffd08a" stopOpacity=".8" /></linearGradient>
  <linearGradient id="cp-cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f3b562" stopOpacity=".7" /><stop offset="1" stopColor="#f3b562" stopOpacity="0" /></linearGradient>
</defs>;

const Layer = memo(function Layer({ nodes, depth, className }: { nodes: ReactNode[]; depth: number; className?: string }) {
  return <svg className={`${css.layer} ${className ?? ''}`} style={{ ['--depth' as string]: depth }} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true"><Defs />{nodes}</svg>;
});

/** Wetter als Partikel auf einer Leinwand (Regen, Glut, Staub, Lichterketten-Bokeh). */
function Particles({ weather, seed }: { weather: Weather; seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || weather === 'clear' || weather === 'fog' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = rng(seed ^ 0x9e3779b9);
    let w = 0, h = 0, raf = 0, last = performance.now();
    const resize = () => { const b = canvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); w = b.width; h = b.height; canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize(); const ro = new ResizeObserver(resize); ro.observe(canvas);
    const count = weather === 'rain' ? 180 : weather === 'lights' ? 34 : 70;
    const ps = Array.from({ length: count }, () => ({ x: r(), y: r(), z: between(r, .3, 1), p: r() * Math.PI * 2, hue: r() }));
    const frame = (now: number) => {
      const dt = Math.min(50, now - last) / 1000; last = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of ps) {
        if (weather === 'rain') {
          p.y += dt * (1.6 + p.z * 1.4); p.x -= dt * .18 * p.z; if (p.y > 1) { p.y = -.05; p.x = r() * 1.1; }
          ctx.strokeStyle = `rgba(170,195,225,${.12 + p.z * .22})`; ctx.lineWidth = p.z * 1.3; ctx.beginPath(); ctx.moveTo(p.x * w, p.y * h); ctx.lineTo(p.x * w - 4 * p.z, p.y * h + 22 * p.z); ctx.stroke();
        } else if (weather === 'embers') {
          p.y -= dt * (.04 + p.z * .06); p.p += dt * 2; p.x += Math.sin(p.p) * dt * .02; if (p.y < -.02) { p.y = 1.02; p.x = r(); }
          const a = .35 + Math.sin(p.p * 3) * .25; ctx.fillStyle = `rgba(255,${130 + p.hue * 60 | 0},60,${a})`; ctx.shadowColor = 'rgba(255,120,40,.9)'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(p.x * w, p.y * h, 1 + p.z * 1.6, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        } else if (weather === 'dust') {
          p.p += dt * .4; p.x += Math.cos(p.p) * dt * .006; p.y += Math.sin(p.p * .7) * dt * .006 + dt * .004; if (p.y > 1) p.y = 0;
          ctx.fillStyle = `rgba(240,225,190,${.08 + p.z * .18})`; ctx.beginPath(); ctx.arc(p.x * w, p.y * h, .6 + p.z * 1.4, 0, 7); ctx.fill();
        } else if (weather === 'lights') {
          p.p += dt * .6; const a = .025 + (Math.sin(p.p) + 1) * .03, rad = 8 + p.z * 22, col = p.hue < .33 ? '255,210,120' : p.hue < .66 ? '255,120,140' : '120,210,255';
          const g = ctx.createRadialGradient(p.x * w, p.y * h * .6, 0, p.x * w, p.y * h * .6, rad); g.addColorStop(0, `rgba(${col},${a * 2})`); g.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x * w, p.y * h * .6, rad, 0, 7); ctx.fill();
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const vis = () => { cancelAnimationFrame(raf); if (document.visibilityState === 'visible') { last = performance.now(); raf = requestAnimationFrame(frame); } };
    document.addEventListener('visibilitychange', vis);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis); };
  }, [weather, seed]);
  return <canvas ref={ref} className={css.particles} aria-hidden="true" />;
}

/**
 * Die ganze Kulisse. `image` ist das gemalte Szenenbild; lädt es, tritt die gezeichnete Kulisse zurück.
 * `mood` färbt das Licht (Kampf rot, Sieg golden).
 */
export function Scenery({ look, image, mood = 'calm', still = false }: { look: QuestLook; image: string | null; mood?: 'calm' | 'fight' | 'won' | 'lost'; still?: boolean }) {
  const [painted, setPainted] = useState<'none' | 'loading' | 'ok'>(image ? 'loading' : 'none');
  const [l] = useState(() => layers(look.scenery, look.seed));
  const host = useRef<HTMLDivElement>(null);
  // Parallax: Zeiger bewegt die Ebenen gegeneinander (ohne React-Neuzeichnen).
  useEffect(() => {
    const el = host.current?.parentElement; if (!el || still || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => { const b = el.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width - .5) * 2, y = ((e.clientY - b.top) / b.height - .5) * 2;
      cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { host.current?.style.setProperty('--px', x.toFixed(3)); host.current?.style.setProperty('--py', y.toFixed(3)); }); };
    el.addEventListener('pointermove', move);
    return () => { el.removeEventListener('pointermove', move); cancelAnimationFrame(raf); };
  }, [still]);
  return <div ref={host} className={css.scenery} data-scenery={look.scenery} data-weather={look.weather} data-mood={mood} data-painted={painted} data-still={still || undefined} aria-hidden="true">
    <div className={css.sky} />
    <Layer nodes={l.sky} depth={.15} className={css.skyLayer} />
    {painted !== 'ok' && <><Layer nodes={l.far} depth={.3} className={css.far} /><Layer nodes={l.mid} depth={.6} className={css.mid} /></>}
    {image && <img className={css.painting} src={image} alt="" decoding="async" onLoad={() => setPainted('ok')} onError={() => setPainted('none')} />}
    <div className={css.fogBack} />
    {painted !== 'ok' && <Layer nodes={l.near} depth={1.1} className={css.near} />}
    <div className={css.ground} />
    <Particles weather={look.weather} seed={look.seed} />
    <div className={css.fogFront} />
    <div className={css.moodLight} />
    <div className={css.grain} />
    <div className={css.vignette} />
  </div>;
}
