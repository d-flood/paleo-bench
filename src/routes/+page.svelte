<script lang="ts">
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import CaretDownIcon from 'phosphor-svelte/lib/CaretDownIcon';
  import CaretUpIcon from 'phosphor-svelte/lib/CaretUpIcon';
  import MagnifyingGlassIcon from 'phosphor-svelte/lib/MagnifyingGlassIcon';
  import Mark from '#lib/components/Mark.svelte';
  import Meta from '#lib/components/Meta.svelte';
  import {
    PROVIDERS,
    buildRows,
    fmt0,
    fmt1,
    fmtCost,
    fmtTime,
    mean,
    pct,
    rank,
    scriptHash,
    store,
    who,
    type Row,
    type Sample
  } from '#lib/bench.js';

  let { data } = $props();

  const KEY = 'paleo-bench:results';
  const st = $state({ q: '', prov: 'all', kind: 'all', zero: false, sort: 'mark', dir: -1 });
  let restored = $state(false);

  onMount(() => {
    Object.assign(st, store.get(KEY) ?? {});
    restored = true;
  });

  $effect(() => {
    if (restored) store.set(KEY, $state.snapshot(st));
  });

  const inKind = (s: Sample) => st.kind === 'all' || s.lectionary === (st.kind === 'lectionary');
  const samples = $derived(data.summary.samples.filter(inKind));
  const total = $derived(samples.length);
  const papers = (microfilm: boolean) =>
    data.summary.samples.flatMap((s, p) => (inKind(s) && s.microfilm === microfilm ? [p + 1] : []));

  const ranges = (ns: number[]) =>
    ns
      .reduce<number[][]>((acc, n) => {
        const last = acc.at(-1);
        if (last && n === last[last.length - 1] + 1) last.push(n);
        else acc.push([n]);
        return acc;
      }, [])
      .map((r) => (r.length > 1 ? `${r[0]}–${r[r.length - 1]}` : `${r[0]}`))
      .join(', ');
  const colourPapers = $derived(ranges(papers(false)));
  const microfilmPapers = $derived(ranges(papers(true)));
  const rows = $derived(buildRows({ ...data.summary, samples }));
  const ranking = $derived(rank(rows, st.zero));
  const v = (r: Row) => (st.zero ? r.zero : r.std);
  const firstPaper = $derived(Math.max(0, data.summary.samples.findIndex(inKind)));
  const href = (r: Row) => resolve('transcriptions') + scriptHash(r, firstPaper);
  const costPerImage = (r: Row) => {
    const costs = r.res.flatMap((res) => (res?.cost != null && res.cost > 0 ? [res.cost] : []));
    if (costs.length) return mean(costs);
    return r.m.cost > 0 && r.attempted > 0 ? r.m.cost / r.attempted : null;
  };
  const timePerImage = (r: Row) =>
    mean(r.res.flatMap((res) => (res?.latency != null ? [res.latency] : [])));

  const highlights = $derived.by(() => {
    const ok = rows
      .filter((r) => v(r).mark != null)
      .sort(
        (a, b) =>
          v(b).mark! - v(a).mark! ||
          (v(a).cer ?? 1) - (v(b).cer ?? 1) ||
          a.m.label.localeCompare(b.m.label)
      );
    const top = ok[0] ?? null;
    const topMark = top ? v(top).mark! : 0;
    const nearTop = top ? ok.filter((r) => v(r).mark! >= topMark - 1) : [];
    const bestValue =
      nearTop
        .filter((r) => costPerImage(r) != null)
        .sort(
          (a, b) => costPerImage(a)! - costPerImage(b)! || (v(a).cer ?? 1) - (v(b).cer ?? 1)
        )[0] ?? null;
    const fastest =
      nearTop
        .filter((r) => timePerImage(r) != null)
        .sort(
          (a, b) => timePerImage(a)! - timePerImage(b)! || (v(a).cer ?? 1) - (v(b).cer ?? 1)
        )[0] ?? null;
    const threshold = topMark >= 95 ? 95 : topMark >= 90 ? 90 : 80;
    const aboveThreshold = ok.filter((r) => v(r).mark! >= threshold).length;
    const colourCount = samples.filter((s) => !s.microfilm).length;
    const microCount = samples.filter((s) => s.microfilm).length;
    const folioMix =
      colourCount && microCount
        ? `${colourCount} colour · ${microCount} microfilm`
        : `${samples.length} ${colourCount ? 'colour' : 'microfilm'} folio${samples.length === 1 ? '' : 's'}`;
    return { top, bestValue, fastest, threshold, aboveThreshold, folioMix };
  });

  const COLS = [
    { k: 'pos', name: 'Position', cls: 'pos' },
    { k: 'cand', name: 'Model', cls: 'tl', dir: 1 },
    { k: 'mark', name: 'Score', cls: 'mark', dir: -1 },
    { k: 'cer', name: 'Character error', cls: 'c-cer', dir: 1 },
    { k: 'wer', name: 'Word error', cls: 'c-wer', dir: 1 },
    { k: 'col', name: 'Colour images', cls: 'c-col grp', dir: -1 },
    { k: 'mic', name: 'Microfilm', cls: 'c-mic', dir: -1 },
    { k: 'sat', name: 'Folios run', cls: 'c-sat', dir: -1 },
    { k: 'cost', name: 'Cost', cls: '', dir: 1 },
    { k: 'time', name: 'Time', cls: 'c-time', dir: 1 }
  ];

  const sub = (k: string) =>
    ({
      mark: st.zero ? 'failed folios count 0' : 'mean of folios run',
      col: colourPapers && `folios ${colourPapers}`,
      mic: microfilmPapers && `folios ${microfilmPapers}`,
      cost: 'per image',
      time: 'all folios'
    })[k] ?? '';

  function val(r: Row, k: string): number | string | null {
    switch (k) {
      case 'cand':
        return r.m.label;
      case 'cer':
        return v(r).cer;
      case 'wer':
        return v(r).wer;
      case 'col':
        return v(r).colour;
      case 'mic':
        return v(r).micro;
      case 'sat':
        return r.sat;
      case 'cost':
        return costPerImage(r);
      case 'time':
        return r.m.latency;
      default:
        return v(r).mark;
    }
  }

  const shown = $derived.by(() => {
    const q = st.q.trim().toLowerCase();
    const posOf = (r: Row) => ranking.pos.get(r.i) ?? 999;
    return rows
      .filter(
        (r) =>
          (!q || r.m.label.toLowerCase().includes(q)) &&
          (st.prov === 'all' || r.m.provider === st.prov)
      )
      .sort((a, b) => {
        const x = val(a, st.sort);
        const y = val(b, st.sort);
        if (x == null && y == null) return posOf(a) - posOf(b);
        if (x == null) return 1;
        if (y == null) return -1;
        const d = typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number);
        return d * st.dir || posOf(a) - posOf(b);
      });
  });

  function sortBy(k: string, dir: number) {
    st.dir = st.sort === k ? -st.dir : dir;
    st.sort = k;
  }
</script>

<Meta
  title="Paleo Bench"
  description="Compare how well {rows.length} model configurations transcribe Byzantine Greek manuscripts against a human committee transcription."
/>

<section class="lead">
  <h1>{data.summary.groups.join(' and ')} transcription</h1>
  {#if highlights.top}
    <dl aria-label="Benchmark highlights">
      <div>
        <dt>Top score</dt>
        <dd>
          {fmt1(v(highlights.top).mark)}<span class="unit">{pct(v(highlights.top).cer)} CER</span>
        </dd>
        <dd class="sub">
          <a href={href(highlights.top)}>{highlights.top.m.label}</a>
        </dd>
      </div>
      {#if highlights.bestValue}
        <div>
          <dt title="Cheapest model within 1 point of the top score">Best value</dt>
          <dd>{fmtCost(costPerImage(highlights.bestValue))}<span class="unit">/img</span></dd>
          <dd class="sub">
            <a href={href(highlights.bestValue)}>{highlights.bestValue.m.label}</a>
            <span class="meta">· {fmt1(v(highlights.bestValue).mark)}</span>
          </dd>
        </div>
      {/if}
      {#if highlights.fastest}
        <div>
          <dt title="Fastest model within 1 point of the top score">Fastest near top</dt>
          <dd>{fmtTime(timePerImage(highlights.fastest))}<span class="unit">/img</span></dd>
          <dd class="sub">
            <a href={href(highlights.fastest)}>{highlights.fastest.m.label}</a>
            <span class="meta">· {fmt1(v(highlights.fastest).mark)}</span>
          </dd>
        </div>
      {/if}
      <div>
        <dt>Score {highlights.threshold}+</dt>
        <dd>{highlights.aboveThreshold}<span class="unit">of {rows.length}</span></dd>
        <dd class="sub">{highlights.folioMix}</dd>
      </div>
    </dl>
  {/if}
</section>

<div class="controls" role="group" aria-label="Filter the models">
  <label class="vh" for="q">Find a model</label>
  <span class="search">
    <MagnifyingGlassIcon aria-hidden="true" />
    <input
      class="inp q"
      type="search"
      id="q"
      placeholder="Find a model"
      autocomplete="off"
      bind:value={st.q}
    />
  </span>
  <label class="vh" for="prov">Provider</label>
  <select class="sel" id="prov" bind:value={st.prov}>
    <option value="all">All providers</option>
    {#each PROVIDERS as p (p)}<option>{p}</option>{/each}
  </select>
  <label class="vh" for="kind">Manuscripts</label>
  <select class="sel" id="kind" bind:value={st.kind}>
    <option value="all">All manuscripts</option>
    <option value="continuous">Continuous text</option>
    <option value="lectionary">Lectionaries</option>
  </select>
  <label class="check"
    ><input type="checkbox" bind:checked={st.zero} /> Count failed folios as 0</label
  >
</div>

<div class="sheet">
  <div class="tbl-x">
    <table class="board">
      <thead>
        <tr>
          {#each COLS as c (c.k)}
            <th
              scope="col"
              class={c.cls}
              aria-sort={c.k !== 'pos' && st.sort === c.k
                ? st.dir > 0
                  ? 'ascending'
                  : 'descending'
                : undefined}
            >
              {#if c.k === 'pos'}
                {c.name}
              {:else}
                <button type="button" class="sortb" onclick={() => sortBy(c.k, c.dir ?? -1)}>
                  {c.name}{#if st.sort === c.k}{' '}{#if st.dir > 0}<CaretUpIcon
                        class="ico"
                        aria-hidden="true"
                      />{:else}<CaretDownIcon
                        class="ico"
                        aria-hidden="true"
                      />{/if}{/if}{#if sub(c.k)}<span>{sub(c.k)}</span>{/if}
                </button>
              {/if}
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each shown as r (r.i)}
          {@const x = v(r)}
          {@const cost = costPerImage(r)}
          <tr>
            <td class="pos">{ranking.label(r.i)}</td>
            <td class="cand tl">
              <a class="row-link" href={href(r)}>{r.m.label}</a>
              <span class="who">{who(r.m)}</span>
              <span class="mob">
                {x.mark == null
                  ? `No folios run, ${r.absent} failed`
                  : `Character error ${pct(x.cer)}, colour ${fmt0(x.colour)}, microfilm ${fmt0(x.micro)}, ${r.sat} of ${total} run, ${fmtTime(r.m.latency)}`}
              </span>
            </td>
            <td class="mark">
              {#if x.mark == null}
                <span class="ab">failed</span>
              {:else}
                <span class="mv">{fmt1(x.mark)}</span>
                <span class="mbar" aria-hidden="true" style:width="{x.mark}%"></span>
              {/if}
            </td>
            <td class="c-cer">{pct(x.cer)}</td>
            <td class="c-wer">{pct(x.wer)}</td>
            <td class="c-col grp"><Mark value={x.colour} /></td>
            <td class="c-mic"><Mark value={x.micro} /></td>
            <td class="c-sat sat">
              {#if r.sat === total}{total}{:else}{r.sat} of {total}{#if r.absent}<small
                    >{r.absent} failed</small
                  >{/if}{/if}
            </td>
            <td
              >{#if cost != null}{fmtCost(cost)}{:else}<span class="mk na" title="No cost recorded"
                  >–</span
                >{/if}</td
            >
            <td class="c-time">{fmtTime(r.m.latency)}</td>
          </tr>
        {:else}
          <tr>
            <td colspan={COLS.length} class="tl">
              <p class="empty">No match. Clear the search or change a filter.</p>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>
<p class="count">
  {shown.length} of {rows.length} models
</p>

<style>
  .lead {
    max-width: none;
    margin-bottom: 18px;
  }
  .lead h1 {
    margin: 0;
  }
  dl {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin: 16px 0 0;
    border-block: 1px solid var(--edge);
    padding: 16px 0;
  }
  dl div {
    min-width: 0;
  }
  dl div:not(:last-child) {
    padding-right: 16px;
  }
  dl div + div {
    border-left: 1px solid var(--edge);
    padding-left: clamp(16px, 2.5vw, 36px);
  }
  dt {
    color: var(--pencil);
    font: 500 0.72rem var(--f-mono);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  dd {
    font-size: clamp(1.35rem, 2.1vw, 2rem);
    font-weight: 500;
    letter-spacing: -0.04em;
    line-height: 1.15;
    font-variant-numeric: tabular-nums;
    margin: 4px 0 0;
  }
  .unit {
    font-size: 0.85rem;
    font-weight: 400;
    letter-spacing: 0;
    color: var(--pencil);
    margin-left: 0.35rem;
  }
  dd.sub {
    font-size: 0.84rem;
    font-weight: 400;
    letter-spacing: 0;
    line-height: 1.35;
    color: var(--pencil);
    margin: 4px 0 0;
  }
  dd.sub a {
    color: var(--ink);
    font-weight: 500;
    text-decoration: none;
  }
  dd.sub a:hover {
    color: var(--accent);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .meta {
    white-space: nowrap;
  }
  @media (max-width: 760px) {
    .lead {
      margin-bottom: 14px;
    }
    dl {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      row-gap: 14px;
      padding: 12px 0;
      margin-top: 12px;
    }
    dl div:nth-child(odd) {
      border-left: 0;
      padding-left: 0;
      padding-right: 12px;
    }
    dl div:nth-child(even) {
      padding-left: 14px;
      padding-right: 0;
    }
    dt {
      font-size: 0.66rem;
      letter-spacing: 0.02em;
    }
    .unit {
      font-size: 0.75rem;
      margin-left: 0.25rem;
    }
    dd.sub {
      font-size: 0.78rem;
    }
  }

  .search {
    position: relative;
    display: flex;
    align-items: center;
  }

  .search :global(svg) {
    position: absolute;
    left: 0.55rem;
    color: var(--pencil);
    pointer-events: none;
  }

  .q {
    width: 15rem;
    padding-left: 1.9rem;
  }

  .tbl-x {
    overflow-x: auto;
  }

  .board {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }

  .board th {
    font-weight: 500;
    font-size: 0.84rem;
    color: var(--pencil);
    text-align: right;
    padding: 0.7rem 0.7rem 0.45rem;
    border-bottom: 1.5px solid var(--ink);
    vertical-align: bottom;
    white-space: nowrap;
  }

  .board td {
    padding: 0.5rem 0.7rem;
    border-bottom: 1px solid var(--rule);
    text-align: right;
    vertical-align: middle;
    white-space: nowrap;
  }

  .board tbody tr {
    position: relative;
  }

  .board tbody tr:hover td,
  .board tbody tr:focus-within td {
    background: var(--tint);
  }

  .tl {
    text-align: left !important;
  }

  .pos {
    width: 3.4rem;
    padding-right: 0.9rem !important;
    border-right: 1.5px solid var(--margin);
  }

  td.pos {
    font-family: var(--f-script);
    font-size: 1.1rem;
    color: var(--pencil);
  }

  .cand {
    white-space: normal !important;
    min-width: 12rem;
  }

  .row-link {
    font-weight: 500;
    font-size: 1.02rem;
    text-decoration: none;
  }

  .row-link::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  .row-link:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .who {
    display: block;
    font-size: 0.82rem;
    color: var(--pencil);
  }

  .mob {
    display: none;
  }

  .mark {
    min-width: 7rem;
  }

  .mv {
    font-family: var(--f-script);
    font-weight: 500;
    font-size: 1.5rem;
    line-height: 1;
  }

  .mbar {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 3px;
    background: var(--bar);
    pointer-events: none;
  }

  .sat small {
    display: block;
    font-size: 0.76rem;
    color: var(--pencil);
  }

  .grp {
    border-left: 1px solid var(--rule);
  }

  .sortb {
    background: none;
    border: 0;
    padding: 0;
    cursor: pointer;
    color: inherit;
    font: inherit;
    text-align: inherit;
  }

  th[aria-sort] .sortb {
    color: var(--ink);
  }

  th[aria-sort] .sortb :global(.ico) {
    color: var(--bar);
  }

  .sortb span {
    display: block;
    font-size: 0.74rem;
    color: var(--faint);
  }

  .count {
    color: var(--pencil);
    font-size: 0.9rem;
    margin: 10px 2px 0;
  }

  @media (max-width: 760px) {
    .c-cer,
    .c-wer,
    .c-col,
    .c-mic,
    .c-sat,
    .c-time {
      display: none;
    }

    .mob {
      display: block;
      font-size: 0.8rem;
      color: var(--pencil);
      margin-top: 2px;
    }

    .board th,
    .board td {
      padding-left: 0.45rem;
      padding-right: 0.45rem;
    }

    .pos {
      width: 2.6rem;
      padding-right: 0.6rem !important;
    }

    .cand {
      min-width: 0;
    }

    .mark {
      min-width: 4.2rem;
    }

    .mv {
      font-size: 1.3rem;
    }

    .search,
    .q {
      width: 100%;
    }
  }
</style>
