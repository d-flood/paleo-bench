<script lang="ts">
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import ArrowDownIcon from 'phosphor-svelte/lib/ArrowDownIcon';
  import MagnifyingGlassIcon from 'phosphor-svelte/lib/MagnifyingGlassIcon';
  import ColumnsIcon from 'phosphor-svelte/lib/ColumnsIcon';
  import Meta from '#lib/components/Meta.svelte';
  import Leaderboard from '#lib/components/Leaderboard.svelte';
  import Tradeoffs from '#lib/components/Tradeoffs.svelte';
  import {
    FAMILIES,
    buildRows,
    family,
    familyColor,
    fmtCost,
    fmtTime,
    pct,
    scriptHash,
    store,
    type Row,
    type Sample
  } from '#lib/bench.js';

  let { data } = $props();

  const KEY = 'paleo-bench:results';
  const selectionKey = 'paleo-bench:graphs';
  const st = $state({ q: '', prov: 'all', kind: 'all', zero: false, details: false });
  let restored = $state(false);
  let selected = $state('');

  function fromHash() {
    const slug = location.hash.slice(1);
    const match = rows.find((r) => r.m.slug === slug);
    if (!match) return;
    if (!visible.includes(match)) {
      st.q = '';
      st.prov = 'all';
    }
    selected = slug;
  }

  onMount(() => {
    const saved = store.get<typeof st>(KEY);
    if (saved) Object.assign(st, saved);
    selected = store.get<string>(selectionKey) ?? '';
    fromHash();
    restored = true;
  });

  $effect(() => {
    if (restored) store.set(KEY, $state.snapshot(st));
  });

  const inKind = (s: Sample) => st.kind === 'all' || s.lectionary === (st.kind === 'lectionary');
  const samples = $derived(data.summary.samples.filter(inKind));
  const total = $derived(samples.length);
  const rows = $derived(buildRows({ ...data.summary, samples }, st.zero));
  const firstPaper = $derived(Math.max(0, data.summary.samples.findIndex(inKind)));
  const href = (r: Row) => resolve('transcriptions') + scriptHash(r, firstPaper);
  const families = $derived(FAMILIES.filter((f) => rows.some((row) => family(row.m) === f)));
  const ranked = $derived(
    [...rows].sort(
      (a, b) => (a.cer ?? Infinity) - (b.cer ?? Infinity) || a.m.label.localeCompare(b.m.label)
    )
  );
  const visible = $derived.by(() => {
    const query = st.q.trim().toLowerCase();
    return ranked.filter(
      (r) =>
        (st.prov === 'all' || family(r.m) === st.prov) && r.m.label.toLowerCase().includes(query)
    );
  });
  const pinned = $derived(visible.find((r) => r.m.slug === selected) ?? visible[0]);

  function choose(i: number) {
    selected = rows[i].m.slug;
    store.set(selectionKey, selected);
    goto(`#${selected}`, { shallow: true, replace: true });
  }

  const highlights = $derived.by(() => {
    const top = ranked.find((r) => r.cer != null);
    const nearTop = top ? ranked.filter((r) => r.cer != null && r.cer <= top.cer! + 0.01) : [];
    const bestValue = nearTop
      .filter((r) => r.costPerImage != null && r.costPerImage > 0)
      .sort((a, b) => a.costPerImage! - b.costPerImage!)[0];
    const fastest = nearTop
      .filter((r) => r.timePerImage != null)
      .sort((a, b) => a.timePerImage! - b.timePerImage!)[0];
    const best = (top?.accuracy ?? 0) * 100;
    const threshold = best >= 95 ? 95 : best >= 90 ? 90 : 80;
    const aboveThreshold = ranked.filter((r) => (r.accuracy ?? 0) * 100 >= threshold).length;
    const colourCount = samples.filter((s) => !s.microfilm).length;
    const microCount = samples.filter((s) => s.microfilm).length;
    const folioMix =
      colourCount && microCount
        ? `${colourCount} colour · ${microCount} microfilm`
        : `${samples.length} ${colourCount ? 'colour' : 'microfilm'} folio${samples.length === 1 ? '' : 's'}`;
    return { top, bestValue, fastest, threshold, aboveThreshold, folioMix };
  });
</script>

<Meta
  title="Paleo Bench"
  description="Compare how well {rows.length} model configurations transcribe Byzantine Greek manuscripts against a human committee transcription."
/>

<svelte:window onhashchange={fromHash} />

<section class="lead">
  <div class="lead-title">
    <h1>{data.summary.groups.join(' and ')} transcription</h1>
    {#if pinned}<a class="jump" href="#tradeoffs"
        >Cost and time <ArrowDownIcon aria-hidden="true" /></a
      >{/if}
  </div>
  {#if highlights.top}
    <dl aria-label="Benchmark highlights">
      <div>
        <dt>Top accuracy</dt>
        <dd>
          {pct(highlights.top.accuracy, 2)}<span class="unit">{pct(highlights.top.cer, 2)} CER</span
          >
        </dd>
        <dd class="sub">
          <a href={href(highlights.top)}>{highlights.top.m.label}</a>
        </dd>
      </div>
      {#if highlights.bestValue}
        <div>
          <dt title="Cheapest model within one percentage point of the leader">Best value</dt>
          <dd>{fmtCost(highlights.bestValue.costPerImage)}<span class="unit">/img</span></dd>
          <dd class="sub">
            <a href={href(highlights.bestValue)}>{highlights.bestValue.m.label}</a>
            <span class="meta">· {pct(highlights.bestValue.accuracy, 2)}</span>
          </dd>
        </div>
      {/if}
      {#if highlights.fastest}
        <div>
          <dt title="Fastest model within one percentage point of the leader">Fastest near top</dt>
          <dd>{fmtTime(highlights.fastest.timePerImage)}<span class="unit">/img</span></dd>
          <dd class="sub">
            <a href={href(highlights.fastest)}>{highlights.fastest.m.label}</a>
            <span class="meta">· {pct(highlights.fastest.accuracy, 2)}</span>
          </dd>
        </div>
      {/if}
      <div>
        <dt>Accuracy ≥ {highlights.threshold}%</dt>
        <dd>{highlights.aboveThreshold}<span class="unit">of {rows.length}</span></dd>
        <dd class="sub">{highlights.folioMix}</dd>
      </div>
    </dl>
  {/if}
</section>

<div class="controls" role="group" aria-label="Filter results">
  <div class="chips" role="group" aria-label="Filter by provider">
    <button
      type="button"
      class="btn"
      aria-pressed={st.prov === 'all'}
      onclick={() => (st.prov = 'all')}>All</button
    >
    {#each families as f (f)}
      <button
        type="button"
        class="btn"
        aria-pressed={st.prov === f}
        onclick={() => (st.prov = st.prov === f ? 'all' : f)}
        ><span class="sw" style:background={familyColor(f)}></span>{f}</button
      >
    {/each}
  </div>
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
  <label class="vh" for="kind">Manuscripts</label>
  <select class="sel" id="kind" bind:value={st.kind}>
    <option value="all">All manuscripts</option>
    <option value="continuous">Continuous text</option>
    <option value="lectionary">Lectionaries</option>
  </select>

  {#if rows.some((r) => r.absent)}
    <label class="check"
      ><input type="checkbox" bind:checked={st.zero} /> Count failed folios as 0</label
    >
  {/if}
  <button class="btn metrics" aria-pressed={st.details} onclick={() => (st.details = !st.details)}
    ><ColumnsIcon aria-hidden="true" />More metrics</button
  >
</div>
{#if pinned}
  <Leaderboard rows={visible} {ranked} {total} {pinned} {choose} {href} details={st.details} />
  <Tradeoffs rows={visible} {total} {pinned} {choose} {href} />
{:else}
  <p class="empty">No matching models. Clear the search or change the provider.</p>
{/if}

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
    width: 12rem;
    padding-left: 1.9rem;
  }

  .chips {
    margin-right: auto;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }

  .sw {
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 50%;
  }

  .jump {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--accent);
    text-decoration: none;
    font-weight: 550;
  }
  .jump:hover {
    text-decoration: underline;
  }

  .lead-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .controls {
    gap: 8px;
    font-size: 0.9rem;
  }
  .controls :is(.sel, .btn, .inp) {
    min-height: 36px;
  }
  @media (max-width: 940px) {
    .chips {
      width: 100%;
    }
  }
  @media (max-width: 600px) {
    .controls {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
    }
    .chips,
    .search,
    .check {
      grid-column: 1/-1;
    }
    .chips .btn {
      padding-inline: 0.45rem;
      font-size: 0.84rem;
    }
    .q {
      width: 100%;
    }
    .metrics,
    .sel {
      padding-inline: 0.5rem;
      font-size: 0.83rem;
    }
    .jump {
      font-size: 0.85rem;
    }
  }
</style>
