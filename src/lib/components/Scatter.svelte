<script lang="ts">
  import { family, familyColor, pct, fmtCost, fmtTime, who, type Row } from '#lib/bench.js';

  interface Props {
    rows: Row[];
    kind: 'cost' | 'time';
    total: number;
    cerLimit?: number;
    fam: string;
    line: boolean;
    pin: number | null;
    hov: number | null;
    onpick: (i: number) => void;
  }

  let { rows, kind, cerLimit, total, fam, line, pin, hov = $bindable(), onpick }: Props = $props();

  let width = $state(600);
  const W = $derived(Math.max(240, Math.round(width)));
  const H = $derived(Math.round(Math.min(520, Math.max(cerLimit ? 480 : 300, W * 0.45))));
  const M = { l: 48, r: 18, t: 32, b: 52 };
  const PW = $derived(W - M.l - M.r);
  const PH = $derived(H - M.t - M.b);
  const AXES = {
    cost: {
      ticks: [
        [0.001, '$0.001'],
        [0.01, '$0.01'],
        [0.03, '$0.03'],
        [0.1, '$0.10'],
        [0.2, '$0.20'],
        [0.3, '$0.30'],
        [0.5, '$0.50'],
        [1, '$1.00'],
        [2, '$2.00'],
        [3, '$3.00'],
        [10, '$10']
      ],
      title: 'Total cost, log scale',
      low: '← cheaper',
      high: 'pricier →',
      get: (r: Row) => (r.m.cost > 0 ? r.m.cost : null)
    },
    time: {
      ticks: [
        [10, '10 s'],
        [60, '1 min'],
        [180, '3 min'],
        [600, '10 min'],
        [1800, '30 min'],
        [3600, '1 h'],
        [7200, '2 h']
      ],
      title: 'Total time, log scale',
      low: '← faster',
      high: 'slower →',
      get: (r: Row) => (r.m.latency > 0 ? r.m.latency : null)
    }
  } as const;

  const ax = $derived(AXES[kind]);
  const horizontal = $derived.by(() => {
    const vals = rows.flatMap((r) => (r.std.cer == null ? [] : (ax.get(r) ?? [])));
    const lo = vals.length ? Math.min(...vals) / 1.5 : 1;
    const hi = vals.length ? Math.max(...vals) * 1.5 : 10;
    const pixelsPerDecade = PW / Math.log10(hi / lo);
    return {
      ticks: ax.ticks.filter(([v]) => {
        if (v < lo || v > hi) return false;
        if (kind !== 'cost') return true;
        if (pixelsPerDecade < 100) return Number.isInteger(Math.log10(v));
        return pixelsPerDecade >= 300 || ![0.2, 0.5, 2].includes(v);
      }),
      fraction: (v: number) => Math.log10(v / lo) / Math.log10(hi / lo)
    };
  });
  const vertical = $derived.by(() => {
    const rates = rows.flatMap((r) => r.std.cer ?? []);
    const high = cerLimit ?? Math.max(1, ...rates);
    const low = Math.min(cerLimit ? 0.015 : 0.01, ...rates);
    if (low === 0) {
      const cap = cerLimit ?? Math.ceil(high * 4) / 4;
      return {
        ticks: [0, 0.25, 0.5, 0.75, 1].map((n) => cap * n),
        scale: 'linear',
        fraction: (v: number) => v / cap
      };
    }
    if (cerLimit) {
      const floor = low >= 0.015 ? 0.015 : 10 ** Math.floor(Math.log10(low));
      const ticks = [0.01, 0.015, 0.02, 0.025, 0.03, 0.04, 0.05].filter(
        (v) => v > floor && v < high
      );
      return {
        ticks: [floor, ...ticks, high],
        scale: 'log',
        fraction: (v: number) => Math.log10(v / floor) / Math.log10(high / floor)
      };
    }
    const start = Math.floor(Math.log10(low));
    const stop = Math.ceil(Math.log10(high));
    const ticks: number[] = [];
    for (let n = start; n < stop; n++) {
      for (const v of [1, 2, 5]) ticks.push(v * 10 ** n);
    }
    ticks.push(10 ** stop);
    return {
      ticks,
      scale: 'log',
      fraction: (v: number) => (Math.log10(v) - start) / (stop - start)
    };
  });
  const Y = (v: number) => M.t + (1 - vertical.fraction(v)) * PH;
  const X = (v: number) => M.l + horizontal.fraction(v) * PW;

  interface Point {
    r: Row;
    x: number;
    y: number;
    front: boolean;
  }

  const dim = (r: Row) => fam !== 'all' && family(r.m) !== fam;

  const pts = $derived.by(() => {
    const list: Point[] = rows
      .filter((r) => r.std.cer != null && ax.get(r) != null)
      .map((r) => ({ r, x: X(ax.get(r)!), y: Y(r.std.cer!), front: false }))
      .sort((a, b) => ax.get(a.r)! - ax.get(b.r)! || a.r.std.cer! - b.r.std.cer!);
    let best = Infinity;
    for (const p of list) {
      p.front = p.r.std.cer! < best;
      if (p.front) best = p.r.std.cer!;
    }
    return list;
  });
  const front = $derived(pts.filter((p) => p.front));
  const at = $derived(new Map(pts.map((p) => [p.r.i, p])));
  const drawn = $derived(
    [...pts].sort(
      (a, b) =>
        Number(!dim(a.r)) - Number(!dim(b.r)) || Number(line && a.front) - Number(line && b.front)
    )
  );
  const step = $derived.by(() => {
    if (!front.length) return '';
    let d = `M${front[0].x},${front[0].y}`;
    for (const p of front.slice(1)) d += ` H${p.x} V${p.y}`;
    return d + ` H${W - M.r}`;
  });

  interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
  }

  const shortName = (l: string) =>
    l.replace(' 1017', '').replace('Nemotron 3.5 Super VL', 'Nemotron 3.5');

  const labels = $derived.by(() => {
    const placed: Box[] = [];
    if (line)
      front.forEach((a, k) => {
        const nx = k + 1 < front.length ? front[k + 1].x : W - M.r;
        placed.push({ x: a.x, y: a.y - 2, w: nx - a.x, h: 4 });
        if (k + 1 < front.length) {
          const b = front[k + 1];
          placed.push({ x: b.x - 2, y: a.y, w: 4, h: b.y - a.y });
        }
      });
    const dots = pts.map((p) => ({ p, x: p.x - 5, y: p.y - 5, w: 10, h: 10 }));
    const hit = (a: Box, b: Box) =>
      a.x < b.x + b.w + 2 && a.x + a.w + 2 > b.x && a.y < b.y + b.h + 1 && a.y + a.h + 1 > b.y;
    const inside = (b: Box) =>
      b.x >= M.l + 2 && b.x + b.w <= W - 2 && b.y >= M.t - 6 && b.y + b.h <= M.t + PH + 2;
    const tries: [number, number, 'start' | 'end' | 'middle'][] = [
      [12, 4, 'start'],
      [-12, 4, 'end'],
      [7, -9, 'start'],
      [-7, -9, 'end'],
      [7, 17, 'start'],
      [-7, 17, 'end'],
      [0, -12, 'middle'],
      [0, 21, 'middle'],
      [7, -21, 'start'],
      [-7, -21, 'end'],
      [7, 29, 'start'],
      [-7, 29, 'end']
    ];
    const pinned = pin == null ? null : at.get(pin);
    const wanted = (cerLimit ? pts : front)
      .filter((p) => p !== pinned)
      .sort((a, b) => a.r.std.cer! - b.r.std.cer!);
    if (pinned) wanted.unshift(pinned);
    const out: { i: number; text: string; x: number; y: number; anchor: string }[] = [];
    for (const p of wanted) {
      let text = shortName(p.r.m.label);
      if (cerLimit && W >= 900) text += ' · ' + pct(p.r.std.cer, 2);
      if (cerLimit && W < 540)
        text = text
          .replace(/^(Gemini|GPT)[ -][\d.]+ /, '')
          .replace(/ [\d.]+ \(/, ' (')
          .replace('(medium)', '(med)');
      const w = text.length * 6.5 + 4;
      const box = (dx: number, dy: number, a: string): Box => {
        const x = p.x + dx;
        return {
          x: a === 'start' ? x : a === 'end' ? x - w : x - w / 2,
          y: p.y + dy - 11,
          w,
          h: 14
        };
      };
      for (const [dx, dy, anchor] of tries) {
        const b = box(dx, dy, anchor);
        if (!inside(b) || placed.some((q) => hit(b, q)) || dots.some((q) => q.p !== p && hit(b, q)))
          continue;
        placed.push(b);
        out.push({ i: p.r.i, text, x: p.x + dx, y: p.y + dy, anchor });
        break;
      }
    }
    return out;
  });

  const amount = (r: Row) => (kind === 'cost' ? fmtCost(r.m.cost) : fmtTime(r.m.latency, true));
  const tipPoint = $derived(hov == null ? null : (at.get(hov) ?? null));
</script>

<div class="chart" bind:clientWidth={width}>
  <svg
    width={W}
    height={H}
    viewBox="0 0 {W} {H}"
    role="group"
    aria-label="Mean character error rate against {kind}{cerLimit
      ? ', up to ' + pct(cerLimit, 0) + ' CER'
      : ''}"
  >
    {#each vertical.ticks as v (v)}
      <line class="gr" x1={M.l} x2={W - M.r} y1={Y(v)} y2={Y(v)} />
      <text class="ax" x={M.l - 8} y={Y(v) + 4} text-anchor="end"
        >{Number((100 * v).toPrecision(4))}%</text
      >
    {/each}
    {#each horizontal.ticks as [v, t] (v)}
      <line class="gr" x1={X(v)} x2={X(v)} y1={M.t} y2={M.t + PH} />
      <text class="ax" x={X(v)} y={M.t + PH + 18} text-anchor="middle">{t}</text>
    {/each}
    <text class="ax" x={M.l - 8} y={M.t - 14}>Mean CER, {vertical.scale} scale</text>
    {#if cerLimit && W >= 320}
      <text class="ax" x={W - M.r} y={M.t - 14} text-anchor="end"
        >{pts.length} configurations ≤ {pct(cerLimit, 0)}</text
      >
    {/if}
    <text class="ax hint" x={M.l} y={H - 8}>{ax.low}</text>
    <text class="ax" x={M.l + PW / 2} y={H - 8} text-anchor="middle">{ax.title}</text>
    <text class="ax hint" x={W - M.r} y={H - 8} text-anchor="end">{ax.high}</text>
    {#if line}
      <path class="step" d={step} />
    {/if}
    {#each drawn as p (p.r.i)}
      <circle
        class="dot"
        class:fr={line && p.front}
        class:hollow={p.r.absent > 0}
        class:dim={dim(p.r)}
        style:--c={familyColor(family(p.r.m))}
        cx={p.x}
        cy={p.y}
        r={(line && p.front ? 0.8 : 0) + (W > 700 ? 5 : 4.2)}
      />
    {/each}
    {#each labels as l (l.i)}
      <text class="lb" class:dim={dim(at.get(l.i)!.r)} x={l.x} y={l.y} text-anchor={l.anchor}
        >{l.text}</text
      >
    {/each}
    {#each [pin, hov !== pin ? hov : null] as i, k (k)}
      {@const p = i == null ? null : at.get(i)}
      {#if p}
        <circle class="ring" class:hov={k === 1} cx={p.x} cy={p.y} r="9" />
      {/if}
    {/each}
    {#each pts as p (p.r.i)}
      <circle
        class="hit"
        cx={p.x}
        cy={p.y}
        r="12"
        tabindex="0"
        role="button"
        aria-label="{p.r.m.label}, {family(p.r.m)}, mean CER {pct(p.r.std.cer, 2)}, {amount(
          p.r
        )} for all folios"
        onpointerenter={() => (hov = p.r.i)}
        onpointerleave={() => (hov = null)}
        onfocus={() => (hov = p.r.i)}
        onblur={() => (hov = null)}
        onclick={() => onpick(p.r.i)}
        onkeydown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onpick(p.r.i);
          }
        }}
      />
    {/each}
  </svg>
  {#if tipPoint}
    {@const r = tipPoint.r}
    <div
      class="tip"
      style:left="{Math.min(Math.max(tipPoint.x - 115, 0), W - 230)}px"
      style:top="{Math.max(0, tipPoint.y - 96)}px"
    >
      <b>{r.m.label}</b><br />
      {who(r.m)}{r.m.openWeights ? ', open weight' : ''}<br />
      Mean CER {pct(r.std.cer, 2)}, {r.sat} of {total} run<br />
      {r.m.cost > 0 ? fmtCost(r.m.cost) : 'No cost recorded'}, {fmtTime(r.m.latency, true)}
    </div>
  {/if}
</div>

<style>
  .chart {
    position: relative;
    margin-top: 8px;
  }

  svg {
    display: block;
    overflow: visible;
  }

  .gr {
    stroke: var(--rule);
    stroke-width: 1;
    fill: none;
  }

  .ax {
    fill: var(--pencil);
    font: 12px var(--f-ui);
  }

  @media (max-width: 540px) {
    .hint {
      display: none;
    }
  }
  .hint {
    fill: var(--faint);
  }

  .dot {
    fill: var(--c);
    stroke: var(--paper);
    stroke-width: 1.2;
  }

  .dot.hollow {
    fill: var(--paper);
    stroke: var(--c);
    stroke-width: 1.8;
  }

  .dot.fr {
    stroke: var(--ink);
    stroke-width: 1.6;
  }

  .step {
    fill: none;
    stroke: var(--accent);
    stroke-width: 1.5;
  }

  .lb {
    fill: var(--ink);
    font: 12px var(--f-ui);
    paint-order: stroke;
    stroke: var(--paper);
    stroke-width: 3px;
    stroke-linejoin: round;
  }

  .ring {
    fill: none;
    stroke: var(--ink);
    stroke-width: 1.8;
    pointer-events: none;
  }

  .ring.hov {
    stroke-dasharray: 2 2;
  }

  .hit {
    fill: var(--paper);
    fill-opacity: 0;
    cursor: pointer;
  }

  .hit:focus {
    outline: none;
  }

  .hit:focus-visible {
    stroke: var(--ink);
    stroke-width: 2;
  }

  .dim {
    opacity: 0.15;
  }

  .tip {
    border-radius: 7px;
    width: 230px;
    white-space: normal;
  }
</style>
