import { diffArrays } from 'diff';

export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .replace(/\p{P}/gu, '')
    .replace(/[^\S\r\n]+/g, ' ')
    .replace(/[ \t]+(?=\r?\n|$)/g, '')
    .normalize('NFC');
}

const LOOKALIKES: Record<string, string> = {
  A: 'Α',
  B: 'Β',
  C: 'Ϲ',
  E: 'Ε',
  H: 'Η',
  I: 'Ι',
  K: 'Κ',
  M: 'Μ',
  N: 'Ν',
  O: 'Ο',
  P: 'Ρ',
  T: 'Τ',
  X: 'Χ',
  Y: 'Υ',
  Z: 'Ζ',
  a: 'α',
  c: 'ϲ',
  i: 'ι',
  k: 'κ',
  o: 'ο',
  p: 'ρ',
  u: 'υ',
  v: 'ν',
  x: 'χ',
  А: 'Α',
  В: 'Β',
  Г: 'Γ',
  Е: 'Ε',
  К: 'Κ',
  Л: 'Λ',
  М: 'Μ',
  Н: 'Η',
  О: 'Ο',
  П: 'Π',
  Р: 'Ρ',
  С: 'Ϲ',
  Т: 'Τ',
  Ф: 'Φ',
  Х: 'Χ',
  а: 'α',
  к: 'κ',
  о: 'ο',
  п: 'π',
  р: 'ρ',
  с: 'ϲ',
  т: 'τ',
  ф: 'φ',
  х: 'χ'
};
const LETTER_FORMS: Record<string, string> = { ς: 'σ', ϛ: 'στ', ȣ: 'ου', ϗ: 'και' };
const greekLetter = /[Ͱ-Ͽἀ-῿]/;

export function scoringKey(text: string): string {
  return text
    .replace(/\S+/g, (w) =>
      greekLetter.test(w) ? w.replace(/./gu, (ch) => LOOKALIKES[ch] ?? ch) : w
    )
    .replace(/[\p{Sk}\p{Lm}]/gu, '')
    .normalize('NFKD')
    .replace(/\p{Mn}/gu, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[ςϛȣϗ]/g, (ch) => LETTER_FORMS[ch]);
}

export interface CharPart {
  type: 'eq' | 'sub' | 'extra' | 'missing';
  pred: string;
  gt: string;
}

export interface WordDifferences {
  words: number[];
  gaps: number[];
  count: number;
}

export function wordDifferences(parts: CharPart[]): WordDifferences {
  const text = parts.map((part) => part.gt).join('');
  const words = new Set<number>();
  const gaps = new Set<number>();
  let word = 0;
  let offset = 0;
  for (const { type, gt, pred } of parts) {
    if (type !== 'eq' && !gt) {
      const before = text[offset - 1]?.trim();
      const after = text[offset]?.trim();
      if ((!before || !after) && pred.includes(' ')) {
        gaps.add(after ? word : word + 1);
      } else {
        words.add(word);
      }
    }
    for (const char of gt) {
      if (char === ' ') {
        word++;
        if (type !== 'eq' && gt === ' ') gaps.add(word);
      } else if (type !== 'eq') {
        words.add(word);
      }
    }
    offset += gt.length;
  }
  return { words: [...words], gaps: [...gaps], count: word + 1 };
}

interface KeyChar {
  d: string;
  k: string;
}

function keyChars(text: string): KeyChar[] {
  const out: KeyChar[] = [];
  for (const [seg] of text.matchAll(/\S+|\s+/g)) {
    if (/^\s/.test(seg)) {
      out.push({ d: ' ', k: ' ' });
      continue;
    }
    const greek = greekLetter.test(seg);
    for (const ch of seg) {
      const key = scoringKey(greek ? (LOOKALIKES[ch] ?? ch) : ch);
      [...key].forEach((k, i) => out.push({ d: i ? '' : ch, k }));
    }
  }
  return out;
}

function charDiff(pred: string, gt: string): CharPart[] {
  const a = keyChars(pred);
  const b = keyChars(gt);
  const text = (list: KeyChar[]) => list.map((c) => c.d).join('');
  const parts: CharPart[] = [];
  let ai = 0;
  let bi = 0;
  for (const p of diffArrays(a, b, { comparator: (x, y) => x.k === y.k })) {
    const n = p.count ?? p.value.length;
    if (p.removed) {
      parts.push({ type: 'extra', pred: text(a.slice(ai, ai + n)), gt: '' });
      ai += n;
    } else if (p.added) {
      const gtText = text(b.slice(bi, bi + n));
      bi += n;
      const last = parts.at(-1);
      if (last?.type === 'extra') {
        last.type = 'sub';
        last.gt = gtText;
      } else parts.push({ type: 'missing', pred: '', gt: gtText });
    } else {
      parts.push({ type: 'eq', pred: text(a.slice(ai, ai + n)), gt: text(b.slice(bi, bi + n)) });
      ai += n;
      bi += n;
    }
  }
  return parts;
}

function alignLines(lines: string[], output: string[]) {
  const words = output.join(' ').split(/\s+/).filter(Boolean);
  const tokens = lines.flatMap((line, index) =>
    line.split(/\s+/).map((word) => ({ index, key: scoringKey(word) }))
  );
  const keys = tokens.map((t) => t.key);
  const predicted = words.map(scoringKey);
  const edits = diffArrays(keys, predicted, { timeout: 150 }) ?? [
    { removed: true, added: false, count: keys.length },
    { removed: false, added: true, count: predicted.length }
  ];
  const groups = lines.map(() => [] as string[]);
  let ref = 0;
  let pred = 0;
  let removed = 0;
  for (const edit of edits) {
    if (edit.removed) {
      removed = edit.count;
      ref += removed;
      continue;
    }
    for (let i = 0; i < edit.count; i++) {
      // Distribute replacements across the lost span, anchoring pure insertions to the preceding word.
      const token = edit.added
        ? ref - (removed || 1) + Math.floor((i * removed) / edit.count)
        : ref + i;
      const line = tokens[Math.max(0, token)].index;
      groups[line].push(words[pred++]);
    }
    if (!edit.added) ref += edit.count;
    removed = 0;
  }
  return groups.map((words) => words.join(' '));
}

function textLines(text: string) {
  return normalize(text)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !/^Column \d+$/.test(line));
}

export function compareLines(reference: string, output: string) {
  const gt = textLines(reference);
  const model = textLines(output);
  const approximate = model.length !== gt.length;
  const pred = approximate && gt.length ? alignLines(gt, model) : model;
  const lines = gt.map((text, index) => {
    const parts = charDiff(pred[index], text);
    const changes = parts.filter((p) => p.type !== 'eq').length;
    return { index, parts, changes };
  });
  const columnBreak = reference.includes('Column 2')
    ? textLines(reference.split('Column 2')[0]).length
    : null;
  return { lines, approximate, columnBreak };
}
