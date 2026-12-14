<script lang="ts">
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import ArrowDownIcon from 'phosphor-svelte/lib/ArrowDownIcon';
  import MagnifyingGlassPlusIcon from 'phosphor-svelte/lib/MagnifyingGlassPlusIcon';
  import MagnifyingGlassMinusIcon from 'phosphor-svelte/lib/MagnifyingGlassMinusIcon';
  import Meta from '#lib/components/Meta.svelte';
  import Scatter from '#lib/components/Scatter.svelte';
  import {
    FAMILIES,
    buildRows,
    family,
    familyColor,
    mean,
    fmt1,
    fmtCost,
    fmtTime,
    median,
    pct,
    scriptHash,
    store,
    who,
    type Row
  } from '#lib/bench.js';

  let { data } = $props();

  const KEY = 'paleo-bench:graphs';
  const total = $derived(data.summary.samples.length);
  const rows = $derived(buildRows(data.summary));
  const accuracy = (r: Row) => (r.std.cer == null ? null : Math.max(0, 1 - r.std.cer));
  const families = $derived(FAMILIES.filter((f) => rows.some((row) => family(row.m) === f)));
  const ranked = $derived(
    rows.filter((r) => r.std.cer != null).sort((a, b) => a.std.cer! - b.std.cer!)
  );
  const position = (row: Row) => ranked.findIndex((r) => r.std.cer === row.std.cer) + 1;
  const groupCer = (row: Row, microfilm: boolean) =>
    mean(
      row.res.flatMap((result, i) =>
        data.summary.samples[i].microfilm === microfilm && row.cells[i].kind === 'ok'
          ? (result?.cer ?? [])
          : []
      )
    );
  const bySlug = $derived(new Map(rows.map((r) => [r.m.slug, r])));

  const focusLimit = 0.06;
  const cluster = $derived(ranked.filter((r) => r.m.cost > 0 && r.std.cer! <= focusLimit));
  let zoomed = $state(false);
  let fam = $state('all');
  let line = $state(true);
  let hov = $state<number | null>(null);
  let pin = $state<number | null>(null);
  const pinned = $derived(pin === null ? (ranked[0] ?? rows[0]) : rows[pin]);

  function choose(i: number) {
    if (!cluster.includes(rows[i])) zoomed = false;
    pin = i;
    store.set(KEY, rows[i].m.slug);
    goto(`#${rows[i].m.slug}`, { shallow: true, replace: true });
  }

  function fromHash() {
    const r = bySlug.get(location.hash.slice(1));
    if (r) pin = r.i;
  }

  onMount(() => {
    const saved = bySlug.get(store.get<string>(KEY) ?? '');
    if (saved) pin = saved.i;
    fromHash();
  });

  const answers = $derived.by(() => {
    const top = ranked[0];
    const list: { r: Row | null; pre: string; post: string }[] = [];
    if (!top) return list;
    list.push({
      r: top,
      pre: 'Lowest mean CER',
      post: ` at ${pct(top.std.cer, 2)} for ${fmtCost(top.m.cost)}`
    });
    const cheap = ranked
      .filter((r) => r.std.cer! <= top.std.cer! + 0.01 && r.m.cost > 0 && r.m.cost < top.m.cost)
      .sort((a, b) => a.m.cost - b.m.cost)[0];
    if (cheap)
      list.push({
        r: cheap,
        pre: 'Cheapest within one percentage point of the leader',
        post: ` at ${pct(cheap.std.cer, 2)} for ${fmtCost(cheap.m.cost)}`
      });
    for (const f of families) {
      const best = ranked.find((r) => family(r.m) === f);
      if (best && best !== top)
        list.push({
          r: best,
          pre: f === 'Open weight' ? 'Lowest open-weight CER' : `Lowest CER from ${f}`,
          post: ` at ${pct(best.std.cer, 2)} for ${fmtCost(best.m.cost)}`
        });
    }
    const byLabel = new Map(ranked.map((r) => [r.m.label, r]));
    const pairs = ranked.flatMap((h) => {
      const l = byLabel.get(h.m.label.replace(/ \(high\)$/, ' (low)'));
      return l && l !== h && h.m.cost > 0 && l.m.cost > 0 ? [[h, l]] : [];
    });
    if (pairs.length) {
      const gains = pairs.filter(([h, l]) => h.std.cer! < l.std.cer!).length;
      list.push({
        r: null,
        pre: `High thinking reduces CER for ${gains} of ${pairs.length} models at a median ${fmt1(median(pairs.map(([h, l]) => h.m.cost / l.m.cost)))}× the cost of low thinking.`,
        post: ''
      });
    }
    const film = ranked
      .map((r) => ({ r, cer: groupCer(r, true) }))
      .filter((a) => a.cer != null)
      .sort((a, b) => a.cer! - b.cer!)[0];
    if (film)
      list.push({ r: film.r, pre: 'Lowest microfilm CER', post: ` at ${pct(film.cer, 2)}` });
    return list;
  });

  const notPlotted = $derived(
    rows.flatMap((r) =>
      r.std.cer == null
        ? [`${r.m.label} (no folios run)`]
        : r.m.cost > 0
          ? []
          : [`${r.m.label} (time graph only, cost unavailable)`]
    )
  );
</script>

<Meta
  title="Graphs, Paleo Bench"
  description="Rank {rows.length} model configurations by transcription accuracy and compare character error rate with cost and time."
/>

<svelte:window onhashchange={fromHash} />

{#snippet pick(r: Row)}<button
    type="button"
    class="answer"
    onclick={() => choose(r.i)}
    onpointerenter={() => (hov = r.i)}
    onpointerleave={() => (hov = null)}>{r.m.label}</button
  >{/snippet}

<section class="lead">
  <h1>Accuracy leaderboard</h1>
  <p>
    Character accuracy is 100% minus the mean character error rate across completed folios. Select a
    model to highlight it in the graphs below.
  </p>
</section>

<div class="controls">
  <div class="chips" role="group" aria-label="Highlight a provider">
    <button type="button" class="btn" aria-pressed={fam === 'all'} onclick={() => (fam = 'all')}
      >All</button
    >
    {#each families as f (f)}
      <button
        type="button"
        class="btn"
        aria-pressed={fam === f}
        onclick={() => (fam = fam === f ? 'all' : f)}
        ><span class="sw" style:background={familyColor(f)}></span>{f}</button
      >
    {/each}
  </div>
  <a class="jump" href="#tradeoffs">Cost and time <ArrowDownIcon aria-hidden="true" /></a>
</div>

<section class="sheet leaderboard" aria-label="Mean character accuracy">
  <div class="result headings" aria-hidden="true">
    <span>Rank</span>
    <span>Model</span>
    <span class="scale"
      ><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></span
    >
    <span>Accuracy</span>
    <span>Total cost</span>
    <span>Total time</span>
  </div>
  {#each ranked as r (r.i)}
    {@const score = accuracy(r)!}
    {@const provider = family(r.m)}
    <button
      type="button"
      class="result"
      class:muted={fam !== 'all' && fam !== provider}
      aria-pressed={pinned.i === r.i}
      onclick={() => choose(r.i)}
    >
      <span class="position"><span class="vh">Rank </span>{position(r)}</span>
      <span class="model"
        >{r.m.label}<span class="vh">, {provider}</span>{#if r.sat < total}
          <small> · {r.sat}/{total} folios</small>{/if}</span
      >
      <span class="track" aria-hidden="true">
        <span style:width="{score * 100}%" style:background={familyColor(provider)}></span>
      </span>
      <span class="score"><span class="vh">Accuracy </span>{pct(score, 2)}</span>
      <span><span class="vh">Total cost </span>{r.m.cost > 0 ? fmtCost(r.m.cost) : '–'}</span>
      <span><span class="vh">Total time </span>{r.m.latency > 0 ? fmtTime(r.m.latency) : '–'}</span>
    </button>
  {/each}
</section>

<div class="controls" id="tradeoffs">
  <div>
    <h2 class="sh">Cost and time</h2>
    <p class="note">
      Each dot shows one configuration’s mean character error rate (CER). Lower is better.
    </p>
  </div>
  <label class="check"><input type="checkbox" bind:checked={line} /> Show best-value line</label>
</div>

<section class="sheet panel" aria-labelledby="h-cost">
  <div class="plot-head">
    <h2 class="sh" id="h-cost">CER vs. cost</h2>
    {#if cluster.length}
      <button type="button" class="btn" onclick={() => (zoomed = !zoomed)}>
        {#if zoomed}
          <MagnifyingGlassMinusIcon aria-hidden="true" /> Show all
        {:else}
          <MagnifyingGlassPlusIcon aria-hidden="true" /> Zoom to ≤ {pct(focusLimit, 0)} CER
        {/if}
      </button>
    {/if}
  </div>
  <Scatter
    rows={zoomed ? cluster : rows}
    cerLimit={zoomed ? focusLimit : undefined}
    kind="cost"
    {total}
    {fam}
    {line}
    pin={pinned.i}
    bind:hov
    onpick={choose}
  />
</section>
<section class="sheet panel" aria-labelledby="h-time">
  <h2 class="sh" id="h-time">CER vs. time</h2>
  <Scatter {rows} kind="time" {total} {fam} {line} pin={pinned.i} bind:hov onpick={choose} />
</section>

<ul class="legend">
  {#if rows.some((r) => r.absent > 0)}
    <li>
      <svg width="14" height="14" aria-hidden="true"
        ><circle class="hollow" cx="7" cy="7" r="4.4"></circle></svg
      >
      Failed at least one folio
    </li>
  {/if}
  {#if line}
    <li>
      <svg width="22" height="14" aria-hidden="true"><path class="step" d="M1,3 H9 V10 H21" /></svg>
      The line tracks the lowest CER available for a given cost or time.
    </li>
  {/if}
</ul>
{#if notPlotted.length}
  <p class="note">Omitted from one or both plots — {notPlotted.join(', ')}</p>
{/if}

<div class="below">
  <section class="sheet detail" aria-live="polite">
    <h2 class="sh">{pinned.m.label}</h2>
    <p class="note">
      {who(pinned.m)}{pinned.m.openWeights ? ', open weight' : ''}
      {#if pinned.std.cer != null}
        · CER rank {position(pinned)} of {ranked.length}
      {/if}
    </p>
    <dl>
      <dt>Mean accuracy</dt>
      <dd>{pct(accuracy(pinned), 2)}</dd>
      <dt>Mean CER</dt>
      <dd>{pct(pinned.std.cer, 2)}</dd>
      <dt>Colour CER</dt>
      <dd>{pct(groupCer(pinned, false), 2)}</dd>
      <dt>Microfilm CER</dt>
      <dd>{pct(groupCer(pinned, true), 2)}</dd>
      <dt>Folios run</dt>
      <dd>{pinned.sat} of {total}{pinned.absent ? `, ${pinned.absent} failed` : ''}</dd>
      <dt>Cost</dt>
      <dd>
        {pinned.m.cost > 0
          ? `${fmtCost(pinned.m.cost)} in total, ${fmtCost(pinned.m.cost / (pinned.attempted || 1))} a folio`
          : 'No cost recorded'}
      </dd>
      <dt>Time</dt>
      <dd>
        {fmtTime(pinned.m.latency, true)} in total, {fmtTime(
          pinned.m.latency / (pinned.attempted || 1),
          true
        )} a folio
      </dd>
    </dl>

    <a class="btn" href={resolve('transcriptions') + scriptHash(pinned, 0)}>Open viewer</a>
  </section>
  <section class="sheet answers" aria-labelledby="h-ans">
    <h2 class="sh" id="h-ans">Model comparisons</h2>
    <ul>
      {#each answers as a, k (k)}
        <li>
          {a.pre}{#if a.r}
            · {@render pick(a.r)}{/if}{a.post}
        </li>
      {/each}
    </ul>
  </section>
</div>

<style>
  .lead {
    max-width: none;
  }
  .lead p {
    font-size: 1rem;
    color: var(--pencil);
  }
  .controls {
    justify-content: space-between;
  }

  .chips {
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
  #tradeoffs {
    scroll-margin-top: 16px;
  }

  .leaderboard {
    padding: 6px 0 10px;
    margin-bottom: 28px;
    font-variant-numeric: tabular-nums;
  }
  .result {
    display: grid;
    grid-template-columns: 2.4rem 15rem minmax(0, 1fr) 5rem 5rem 5rem;
    align-items: center;
    gap: 16px;
    width: 100%;
    min-height: 32px;
    padding: 4px 18px;
    border: 0;
    background: none;
    text-align: left;
    font-size: 0.9rem;
  }
  .headings,
  .position,
  .model small {
    color: var(--pencil);
    font-size: 0.82rem;
  }
  .result > :first-child,
  .result > :nth-last-child(-n + 3) {
    text-align: right;
  }
  .scale {
    display: flex;
    justify-content: space-between;
  }
  .scale span {
    width: 0;
    display: grid;
    justify-content: center;
  }
  button.result {
    cursor: pointer;
  }
  button.result:hover {
    background: var(--tint);
  }
  button.result[aria-pressed='true'] {
    background: var(--selection);
    font-weight: 600;
  }
  .score {
    font-weight: 600;
  }
  .track {
    height: 10px;
    background: var(--rule);
    border-radius: 2px;
  }
  .track span {
    display: block;
    height: 100%;
    border-radius: inherit;
  }
  .muted:not(:hover, :focus-visible) .track span {
    opacity: 0.2;
  }
  .muted:not(:hover, :focus-visible) {
    color: var(--pencil);
  }
  @media (max-width: 840px) {
    .chips .btn {
      padding-inline: 0.48rem;
      font-size: 0.85rem;
    }
    .jump {
      margin-left: auto;
      font-size: 0.9rem;
    }
    .result {
      grid-template-columns: 2rem minmax(0, 1fr) 4.5rem 4.5rem 4.5rem;
      gap: 5px 10px;
      padding: 8px 12px;
      font-size: 0.85rem;
    }
    .scale {
      display: none;
    }
    .track {
      grid-column: 2 / -1;
      grid-row: 2;
      height: 6px;
    }
  }
  @media (max-width: 540px) {
    .result {
      grid-template-columns: 1.6rem minmax(0, 1fr) 3.7rem 3.6rem 3.6rem;
      gap: 3px 6px;
      padding: 8px 10px;
      font-size: 0.8rem;
    }
    .headings {
      font-size: 0.75rem;
    }
    .score {
      grid-column: 3;
    }
    .model {
      grid-column: 2 / -1;
      font-size: 0.88rem;
    }
    .track {
      grid-column: 2;
    }
  }

  .panel {
    padding: 14px 16px 8px;
    margin-bottom: 18px;
  }

  .plot-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
  }

  .below {
    display: grid;
    gap: 18px;
    margin-top: 18px;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 20px;
    margin: -6px 0 0;
    padding: 0;
    list-style: none;
    color: var(--pencil);
    font-size: 0.88rem;
  }

  .legend li {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }

  .legend .hollow {
    fill: var(--paper);
    stroke: var(--pencil);
    stroke-width: 1.8;
  }

  .legend .step {
    fill: none;
    stroke: var(--accent);
    stroke-width: 1.5;
  }

  .detail,
  .answers {
    padding: 16px 18px;
  }

  dl {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 6px 20px;
    margin: 12px 0 14px;
    font-variant-numeric: tabular-nums;
  }

  dt {
    color: var(--pencil);
  }

  dd {
    margin: 0;
  }

  .answers ul {
    list-style: none;
    margin: 10px 0 0;
    padding: 0;
  }

  .answers li {
    padding: 0.55rem 0;
    border-bottom: 1px solid var(--rule);
  }

  .answers li:last-child {
    border-bottom: 0;
  }

  .answer {
    background: none;
    border: 0;
    padding: 0;
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  @media (min-width: 1000px) {
    .below {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }
  }
</style>
