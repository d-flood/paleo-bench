<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount, tick, untrack } from 'svelte';
  import ArrowDownIcon from 'phosphor-svelte/lib/ArrowDownIcon';
  import ArrowUpIcon from 'phosphor-svelte/lib/ArrowUpIcon';
  import ArrowUpRightIcon from 'phosphor-svelte/lib/ArrowUpRightIcon';
  import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
  import Viewer from '#lib/components/Viewer.svelte';
  import Meta from '#lib/components/Meta.svelte';
  import {
    buildRows,
    fmtCost,
    fmtTime,
    passage,
    pct,
    rankFolio,
    scriptHash,
    store,
    type Row
  } from '#lib/bench.js';

  let { data } = $props();
  const KEY = 'paleo-bench:transcriptions';
  const samples = $derived(data.summary.samples);
  const rows = $derived(buildRows(data.summary));
  let p = $state(
    untrack(() =>
      Math.max(
        0,
        samples.findIndex((s) => s.ms === 'GA L60')
      )
    )
  );
  let slug = $state('');
  let ready = $state(false);
  let results: HTMLElement;
  let reader: HTMLElement;
  const sample = $derived(samples[p]);
  const ranked = $derived(rankFolio(rows, p));
  const current = $derived(ranked.find((entry) => entry.row.m.slug === slug) ?? ranked[0]);
  const row = $derived(current.row);
  const result = $derived(current.result);

  function fromHash() {
    const match = /^#(.+)\.(\d+)$/.exec(location.hash);
    if (!match || !rows.some((r) => r.m.slug === match[1]) || !samples[Number(match[2]) - 1])
      return false;
    p = Number(match[2]) - 1;
    slug = match[1];
    store.set(KEY, { slug, p });
    return true;
  }
  function select(model: Row, index: number) {
    p = index;
    slug = model.m.slug;
    store.set(KEY, { slug, p });
    goto(scriptHash(model, p), { shallow: true, replace: true });
  }
  onMount(() => {
    if (!fromHash()) {
      const saved = store.get<{ slug: string; p: number }>(KEY);
      const index = saved && samples[saved.p] ? saved.p : p;
      select(rows.find((r) => r.m.slug === saved?.slug) ?? rankFolio(rows, index)[0].row, index);
    }
    ready = true;
  });

  async function choose(model: Row) {
    select(model, p);
    await tick();
    reader.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }
  function showResults() {
    results.focus({ preventScroll: true });
    results.scrollIntoView({ block: 'start' });
  }
</script>

<Meta
  title="Manuscript viewer · Paleo Bench"
  description="Compare Byzantine Greek transcriptions with the original manuscript and rank models by character accuracy on each folio."
/>
<svelte:window onhashchange={fromHash} />
<div class="reader" bind:this={reader} tabindex="-1">
  <div class="titlebar">
    <div class="identity">
      <h1>{sample.ms}, {sample.folio}</h1>
      <span>{passage(sample)}{sample.microfilm ? ' · Microfilm' : ''}</span>
    </div>
    <div class="metrics">
      <div class="name"><span>Model</span><strong>{row.m.label}</strong></div>
      <div><span>Character error</span><strong>{pct(result?.cer, 2)}</strong></div>
      <div><span>Word error</span><strong>{pct(result?.wer, 2)}</strong></div>
    </div>
    <button class="compare" onclick={showResults}
      >Compare models <ArrowDownIcon aria-hidden="true" /></button
    >
  </div>
  {#if ready}
    <Viewer {samples} {sample} label={row.m.label} navigate={(index) => select(row, index)} />
  {/if}
</div>
<section class="results" tabindex="-1" bind:this={results} aria-labelledby="rank-title">
  <div class="intro">
    <div>
      <h2 id="rank-title">Model results</h2>
      <p>
        Highest character accuracy first on {sample.ms}, {sample.folio}. Select a model to inspect
        its reading.
      </p>
    </div>
    <button class="back" onclick={() => window.scrollTo({ top: 0 })}
      >Back to viewer <ArrowUpIcon aria-hidden="true" /></button
    >
  </div>
  <div class="table">
    <table>
      <thead>
        <tr
          ><th>Rank</th><th>Model</th><th aria-sort="descending"
            >Accuracy <ArrowDownIcon class="ico" aria-hidden="true" /></th
          ><th
            ><span class="long">Character error</span><abbr title="Character error rate">CER</abbr
            ></th
          ><th><span class="long">Word error</span><abbr title="Word error rate">WER</abbr></th><th
            >Cost</th
          ><th>Time</th><th>Output tokens</th></tr
        >
      </thead>
      <tbody>
        {#each ranked as entry (entry.row.m.slug)}
          {@const r = entry.result}
          {@const chosen = row === entry.row}
          <tr class:chosen>
            <td>{entry.rank ?? '–'}</td>
            <th scope="row"
              ><button aria-pressed={chosen} onclick={() => choose(entry.row)}>
                {entry.row.m.label}
                {#if chosen}<CheckIcon aria-hidden="true" />{:else}<ArrowUpRightIcon
                    aria-hidden="true"
                  />{/if}
              </button></th
            >
            <td class="accuracy">
              {#if entry.accuracy != null}
                <span class="bar" aria-hidden="true"
                  ><i style:width="{entry.accuracy * 100}%"></i></span
                >
              {/if}
              <span class="value">{pct(entry.accuracy, 2)}</span>
            </td>
            <td>{pct(r?.cer, 2)}</td>
            <td>{pct(r?.wer, 2)}</td>
            <td>{fmtCost(r?.cost)}</td>
            <td>{fmtTime(r?.latency)}</td>
            <td>{r?.outTokens?.toLocaleString('en') ?? '–'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p>Outlines follow approximate line positions. Error rates use the full transcription.</p>
</section>

<style>
  .reader,
  .results {
    outline: none;
  }
  h1,
  h2,
  p {
    margin: 0;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    border: 0;
    background: none;
    padding: 0;
    min-height: 44px;
    cursor: pointer;
    transition:
      color 0.16s,
      background 0.16s;
  }
  button:hover {
    color: var(--accent);
  }
  button:focus-visible {
    outline-offset: -3px;
  }
  .titlebar,
  .identity,
  .metrics,
  .intro {
    display: flex;
    align-items: center;
    gap: 18px;
  }
  .titlebar {
    padding: 21px 0;
  }
  .identity {
    align-items: baseline;
    flex-wrap: wrap;
    gap: 2px 16px;
    margin-right: auto;
  }
  h1,
  h2 {
    font-weight: 550;
    font-size: clamp(25px, 2.1vw, 36px);
    line-height: 1.16;
    letter-spacing: -0.045em;
  }
  .identity span,
  .results p {
    color: var(--pencil);
    font-size: 0.94rem;
  }
  .metrics {
    gap: clamp(14px, 2vw, 36px);
  }
  .metrics div {
    display: grid;
    gap: 4px;
    white-space: nowrap;
  }
  .metrics span {
    color: var(--pencil);
    font: 500 0.68rem var(--f-mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .metrics strong {
    font-weight: 500;
    letter-spacing: -0.04em;
    font-size: 1.55rem;
    line-height: 32px;
    font-variant-numeric: tabular-nums;
  }
  .name strong {
    font-size: 1.05rem;
    letter-spacing: -0.02em;
  }
  .compare,
  .back {
    border-radius: 8px;
    background: var(--accent);
    color: var(--desk);
    padding: 0 16px;
    font-size: 0.88rem;
    font-weight: 600;
    white-space: nowrap;
  }
  .compare:hover,
  .back:hover {
    color: var(--desk);
    background: color-mix(in srgb, var(--accent) 78%, var(--ink));
  }
  .results {
    padding-top: 48px;
  }
  .intro {
    justify-content: space-between;
    margin-bottom: 22px;
  }
  .results p {
    margin-top: 10px;
  }
  .table {
    overflow: auto;
    border-radius: 12px;
    border: 1px solid var(--edge);
    background: var(--paper);
  }
  abbr {
    display: none;
    text-decoration: none;
  }
  table {
    border-collapse: collapse;
    text-align: right;
    width: 100%;
    font-variant-numeric: tabular-nums;
    font-size: 0.9rem;
  }
  th,
  td {
    padding: 4px 18px;
    font-weight: 450;
    white-space: nowrap;
    height: 53px;
  }
  thead th,
  td:first-child {
    color: var(--pencil);
    font-size: 0.83rem;
  }
  tbody tr {
    position: relative;
    border-top: 1px solid var(--edge);
  }
  tbody button {
    font-weight: 550;
  }
  tbody button::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  tr > :nth-child(-n + 2) {
    text-align: left;
  }
  tbody tr:hover {
    background: var(--tint);
  }
  tr.chosen {
    background: var(--selection);
    color: var(--accent);
  }
  .accuracy {
    font-weight: 600;
  }
  @media (min-width: 1121px) {
    .accuracy .value {
      display: inline-block;
      min-width: 4.5rem;
    }
  }
  .bar {
    display: inline-block;
    vertical-align: middle;
    width: 8vw;
    height: 6px;
    margin-right: 14px;
    background: var(--edge);
  }
  .bar i {
    display: block;
    background: var(--accent);
    height: 100%;
  }
  @media (max-width: 1120px) {
    .identity {
      flex-direction: column;
    }
    .bar {
      display: none;
    }
    th,
    td {
      padding: 4px 12px;
    }
    .titlebar {
      gap: 12px;
    }
    .compare {
      padding: 0 10px;
    }
  }
  @media (max-width: 960px) {
    .titlebar {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 12px;
      padding: 12px 0;
    }
    .identity {
      flex-direction: row;
    }
    .metrics {
      grid-row: 2;
      grid-column: 1/-1;
      justify-content: space-between;
    }
    .metrics strong {
      font-size: 1.2rem;
      line-height: 1.2;
    }
    .metrics .name {
      min-width: 0;
      white-space: normal;
    }
    .name strong {
      font-size: 0.93rem;
    }
    .metrics span {
      font-size: 0.6rem;
      letter-spacing: 0;
    }
    .intro {
      align-items: flex-start;
    }
  }
  @media (max-width: 960px) {
    .long {
      display: none;
    }
    abbr {
      display: inline;
    }
  }
  @media (max-width: 800px) {
    tr > :nth-child(n + 6) {
      display: none;
    }
    th,
    td {
      padding-inline: 6px;
    }
    tbody button {
      text-align: left;
      justify-content: flex-start;
      overflow-wrap: anywhere;
    }
    table th:nth-child(2) {
      white-space: normal;
    }
  }
  @media (max-width: 420px) {
    tr > :nth-child(4) {
      display: none;
    }
  }
  @media (max-width: 560px) {
    .identity {
      flex-direction: column;
    }
    .identity span,
    .results p {
      font-size: 0.8rem;
    }
    .titlebar {
      gap: 9px;
    }
    .metrics {
      gap: 10px;
    }
    .compare,
    .back {
      font-size: 0.77rem;
    }
    .intro {
      flex-direction: column;
      gap: 10px;
    }
    .results {
      padding-top: 28px;
    }
    th,
    td {
      font-size: 0.8rem;
    }
    th:first-child,
    td:first-child {
      padding-right: 0;
    }
  }
</style>
