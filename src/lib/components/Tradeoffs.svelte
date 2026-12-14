<script lang="ts">
  import MagnifyingGlassPlusIcon from 'phosphor-svelte/lib/MagnifyingGlassPlusIcon';
  import MagnifyingGlassMinusIcon from 'phosphor-svelte/lib/MagnifyingGlassMinusIcon';
  import Scatter from '#lib/components/Scatter.svelte';
  import { family, fmt1, fmtCost, fmtTime, median, pct, who, type Row } from '#lib/bench.js';

  interface Props {
    rows: Row[];
    total: number;
    pinned: Row;
    choose: (index: number) => void;
    href: (row: Row) => string;
  }
  let { rows, total, pinned, choose, href }: Props = $props();
  const ranked = $derived(rows.filter((r) => r.cer != null));
  const families = $derived(new Set(ranked.map((r) => family(r.m))));
  const focusLimit = 0.06;
  const cluster = $derived(ranked.filter((r) => r.cost > 0 && r.cer! <= focusLimit));
  let zoomed = $state(false);
  let line = $state(true);
  let hov = $state<number | null>(null);

  $effect(() => {
    if (!cluster.includes(pinned)) zoomed = false;
  });

  const answers = $derived.by(() => {
    const top = ranked[0];
    const list: { r: Row | null; pre: string; post: string }[] = [];
    if (!top) return list;
    list.push({
      r: top,
      pre: 'Lowest mean CER',
      post: ` at ${pct(top.cer, 2)} for ${fmtCost(top.cost)}`
    });
    const cheap = ranked
      .filter((r) => r.cer! <= top.cer! + 0.01 && r.cost > 0 && r.cost < top.cost)
      .sort((a, b) => a.cost - b.cost)[0];
    if (cheap)
      list.push({
        r: cheap,
        pre: 'Cheapest within one percentage point of the leader',
        post: ` at ${pct(cheap.cer, 2)} for ${fmtCost(cheap.cost)}`
      });
    for (const f of families) {
      const best = ranked.find((r) => family(r.m) === f);
      if (best && best !== top)
        list.push({
          r: best,
          pre: f === 'Open weight' ? 'Lowest open-weight CER' : `Lowest CER from ${f}`,
          post: ` at ${pct(best.cer, 2)} for ${fmtCost(best.cost)}`
        });
    }
    const byLabel = new Map(ranked.map((r) => [r.m.label, r]));
    const pairs = ranked.flatMap((h) => {
      const l = byLabel.get(h.m.label.replace(/ \(high\)$/, ' (low)'));
      return l && l !== h && h.cost > 0 && l.cost > 0 ? [[h, l]] : [];
    });
    if (pairs.length) {
      const gains = pairs.filter(([h, l]) => h.cer! < l.cer!).length;
      list.push({
        r: null,
        pre: `High thinking reduces CER for ${gains} of ${pairs.length} models at a median ${fmt1(median(pairs.map(([h, l]) => h.cost / l.cost)))}× the cost of low thinking.`,
        post: ''
      });
    }
    const film = ranked
      .map((r) => ({ r, cer: r.microfilmCer }))
      .filter((a) => a.cer != null)
      .sort((a, b) => a.cer! - b.cer!)[0];
    if (film)
      list.push({ r: film.r, pre: 'Lowest microfilm CER', post: ` at ${pct(film.cer, 2)}` });
    return list;
  });

  const notPlotted = $derived(
    rows.flatMap((r) =>
      r.cer == null
        ? [`${r.m.label} (no folios run)`]
        : r.cost > 0
          ? []
          : [`${r.m.label} (time graph only, cost unavailable)`]
    )
  );
</script>

{#snippet pick(r: Row)}<button
    type="button"
    class="answer"
    onclick={() => choose(r.i)}
    onpointerenter={() => (hov = r.i)}
    onpointerleave={() => (hov = null)}>{r.m.label}</button
  >{/snippet}

<div class="controls" id="tradeoffs">
  <div>
    <h2 class="sh">Cost and time</h2>
    <p class="note">
      Each dot shows mean character error rate (CER) across the selected folios. Lower is better.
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
    {line}
    pin={pinned.i}
    bind:hov
    onpick={choose}
  />
</section>
<section class="sheet panel" aria-labelledby="h-time">
  <h2 class="sh" id="h-time">CER vs. time</h2>
  <Scatter {rows} kind="time" {total} {line} pin={pinned.i} bind:hov onpick={choose} />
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
    </p>
    <dl>
      <dt>Mean accuracy</dt>
      <dd>{pct(pinned.accuracy, 2)}</dd>
      <dt>Mean CER</dt>
      <dd>{pct(pinned.cer, 2)}</dd>
      <dt>Mean WER</dt>
      <dd>{pct(pinned.wer, 2)}</dd>
      <dt>Colour CER</dt>
      <dd>{pct(pinned.colourCer, 2)}</dd>
      <dt>Microfilm CER</dt>
      <dd>{pct(pinned.microfilmCer, 2)}</dd>
      <dt>Folios run</dt>
      <dd>{pinned.sat} of {total}{pinned.absent ? `, ${pinned.absent} failed` : ''}</dd>
      <dt>Cost</dt>
      <dd>
        {pinned.cost > 0
          ? `${fmtCost(pinned.cost)} in total, ${fmtCost(pinned.costPerImage)} a folio`
          : 'No cost recorded'}
      </dd>
      <dt>Time</dt>
      <dd>
        {fmtTime(pinned.latency, true)} in total, {fmtTime(pinned.timePerImage, true)} a folio
      </dd>
    </dl>

    <a class="btn" href={href(pinned)}>Open viewer</a>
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
  .controls {
    justify-content: space-between;
    scroll-margin-top: 16px;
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
