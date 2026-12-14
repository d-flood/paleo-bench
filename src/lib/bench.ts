import { asset } from '$app/paths';
import type { AssetPath } from '$app/types';

export type Thinking = 'low' | 'medium' | 'high' | 'thinking' | 'no thinking' | 'multi-step' | null;

export interface Model {
  label: string;
  slug: string;
  provider: string;
  openWeights: boolean;
  thinking: Thinking;
  cer: number | null;
  wer: number | null;
  read: number;
  failed: number;
  cost: number;
  latency: number;
  outTokens: number;
}

export interface Result {
  cer: number | null;
  wer: number | null;
  cost: number | null;
  latency: number | null;
  outTokens: number | null;
  error: string | null;
}

export interface Sample {
  id: string;
  group: string;
  label: string;
  ms: string;
  folio: string;
  passage: string;
  microfilm: boolean;
  lectionary: boolean;
  side: 'verso' | 'recto' | null;
  image: string;
  chars: number | null;
  results: Record<string, Result>;
}

export interface Summary {
  name: string;
  timestamp: string;
  groups: string[];
  models: Model[];
  samples: Sample[];
}

export interface Folio {
  id: string;
  gt: string;
  texts: Record<string, string>;
}

export interface Row {
  i: number;
  m: Model;
  res: (Result | undefined)[];
  sat: number;
  absent: number;
  cer: number | null;
  wer: number | null;
  accuracy: number | null;
  colourCer: number | null;
  microfilmCer: number | null;
  cost: number;
  latency: number;
  costPerImage: number | null;
  timePerImage: number | null;
}

export const PROVIDERS = ['Anthropic', 'OpenAI', 'Google', 'OpenRouter'];
export const FAMILIES = [...PROVIDERS, 'Open weight'];
export const family = (m: Model) => (m.openWeights ? 'Open weight' : m.provider);
export const familyColor = (f: string) => `var(--fam-${f.toLowerCase().replace(' ', '-')})`;

const THINK: Record<string, string> = {
  low: 'low thinking',
  medium: 'medium thinking',
  high: 'high thinking',
  thinking: 'thinking on',
  'no thinking': 'thinking off',
  'multi-step': 'low-thinking draft, medium-thinking checks'
};
export const accuracy = (cer: number | null) => (cer == null ? null : Math.max(0, 1 - cer));

export const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export function median(a: number[]): number | null {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const k = s.length >> 1;
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
}

export const fmt1 = (v: number | null) => (v == null ? '–' : (Math.round(v * 10) / 10).toFixed(1));
export const pct = (c: number | null | undefined, digits = 1) =>
  c == null ? '–' : (c * 100).toFixed(digits) + '%';

export function fmtCost(c: number | null | undefined): string {
  if (!c || c <= 0) return 'no cost recorded';
  if (c < 0.01) return '$' + c.toFixed(4);
  if (c < 0.1) return '$' + c.toFixed(3);
  return '$' + c.toFixed(2);
}

export function fmtTime(s: number | null | undefined, long = false): string {
  if (s == null) return '–';
  if (s < 90) {
    const v = Math.round(s);
    return long ? `${v} seconds` : `${v} s`;
  }
  const m = s / 60;
  if (m < 60) {
    const v = m < 10 ? Math.round(m * 10) / 10 : Math.round(m);
    return long ? `${v} minutes` : `${v} min`;
  }
  const h = Math.floor(m / 60);
  const r = Math.round(m % 60);
  return long ? `${h} hour${h > 1 ? 's' : ''}${r ? ` ${r} minutes` : ''}` : `${h} h ${r} min`;
}

export const passage = (s: Sample) => s.passage.replace(/^Rom\b/, 'Romans');
export const who = (m: Model) =>
  `${m.provider}, ${(m.thinking && THINK[m.thinking]) ?? 'default settings'}`;

export function buildRows(summary: Summary, countFailures = false): Row[] {
  return summary.models.map((m, i) => {
    const res = summary.samples.map((s) => s.results[m.label]);
    const colour: number[] = [];
    const microfilm: number[] = [];
    const words: number[] = [];
    const costs: number[] = [];
    const times: number[] = [];
    let sat = 0;
    let absent = 0;
    res.forEach((result, index) => {
      if (!result) return;
      if (result.cost != null) costs.push(result.cost);
      if (result.latency != null) times.push(result.latency);
      const bucket = summary.samples[index].microfilm ? microfilm : colour;
      if (result.error || result.cer == null) {
        absent++;
        if (countFailures) {
          bucket.push(1);
          words.push(1);
        }
      } else {
        sat++;
        bucket.push(result.cer);
        if (result.wer != null) words.push(result.wer);
      }
    });
    const cer = mean([...colour, ...microfilm]);
    return {
      i,
      m,
      res,
      sat,
      absent,
      cer,
      wer: mean(words),
      accuracy: accuracy(cer),
      colourCer: mean(colour),
      microfilmCer: mean(microfilm),
      cost: costs.reduce((a, b) => a + b, 0),
      latency: times.reduce((a, b) => a + b, 0),
      costPerImage: mean(costs),
      timePerImage: mean(times)
    };
  });
}

export function scriptHash(row: Row, paper: number) {
  return `#${row.m.slug}.${paper + 1}`;
}

const folios = new Map<string, Promise<Folio>>();

export function loadFolio(id: string): Promise<Folio> {
  if (!folios.has(id)) {
    folios.set(
      id,
      fetch(asset(`site-data/folio/${id}.json` as AssetPath)).then((r) => {
        if (!r.ok) throw new Error(`Folio ${id} returned ${r.status}`);
        return r.json();
      })
    );
  }
  return folios.get(id)!;
}

export const store = {
  get<T>(key: string): T | null {
    try {
      return JSON.parse(localStorage.getItem(key) || 'null');
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      return;
    }
  }
};

export function rankFolio(rows: Row[], index: number) {
  const sorted = rows
    .map((row) => {
      const result = row.res[index];
      return { row, result, accuracy: result?.error ? null : accuracy(result?.cer ?? null) };
    })
    .sort(
      (a, b) =>
        (b.accuracy ?? -1) - (a.accuracy ?? -1) || a.row.m.label.localeCompare(b.row.m.label)
    );
  let rank = 1;
  return sorted.map((entry, i) => {
    if (i && entry.accuracy !== sorted[i - 1].accuracy) rank = i + 1;
    return { ...entry, rank: entry.accuracy == null ? null : rank };
  });
}
