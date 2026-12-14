<script lang="ts">
  import ArrowUpRightIcon from 'phosphor-svelte/lib/ArrowUpRightIcon';
  import CaretDownIcon from 'phosphor-svelte/lib/CaretDownIcon';
  import CaretUpIcon from 'phosphor-svelte/lib/CaretUpIcon';
  import {
    accuracy,
    family,
    familyColor,
    fmtCost,
    fmtTime,
    pct,
    who,
    type Row
  } from '#lib/bench.js';

  interface Props {
    rows: Row[];
    ranked: Row[];
    total: number;
    pinned: Row;
    choose: (index: number) => void;
    href: (row: Row) => string;
    details: boolean;
  }

  let { rows, ranked, total, pinned, choose, href, details }: Props = $props();

  const metrics = [
    { key: 'cer', name: 'CER' },
    { key: 'wer', name: 'WER' },
    { key: 'colourCer', name: 'Colour' },
    { key: 'microfilmCer', name: 'Microfilm' },
    { key: 'sat', name: 'Folios' },
    { key: 'costPerImage', name: 'Cost / img' }
  ] as const;
  type Column = 'model' | 'accuracy' | 'cost' | 'latency' | (typeof metrics)[number]['key'];
  let sort = $state<Column>('accuracy');
  let ascending = $state(false);

  function sortBy(column: Column) {
    ascending =
      sort === column
        ? !ascending
        : !['accuracy', 'sat', 'colourCer', 'microfilmCer'].includes(column);
    sort = column;
  }

  const value = (r: Row, column: Column) => {
    switch (column) {
      case 'model':
        return r.m.label;
      case 'colourCer':
      case 'microfilmCer':
        return accuracy(r[column]);
      case 'cost':
      case 'latency':
        return r[column] || null;
      default:
        return r[column];
    }
  };

  const ordered = $derived.by(() => {
    if (sort === 'accuracy' && !ascending) return rows;
    return [...rows].sort((a, b) => {
      const x = value(a, sort);
      const y = value(b, sort);
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      const d = typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y);
      return ascending ? d : -d;
    });
  });

  $effect(() => {
    if (!details && metrics.some((m) => m.key === sort)) {
      sort = 'accuracy';
      ascending = false;
    }
  });
</script>

{#snippet heading(key: Column, name: string)}
  <th scope="col" aria-sort={sort === key ? (ascending ? 'ascending' : 'descending') : undefined}>
    <button type="button" onclick={() => sortBy(key)}>
      {name}
      {#if sort === key}
        {#if ascending}<CaretUpIcon aria-hidden="true" />{:else}<CaretDownIcon
            aria-hidden="true"
          />{/if}
      {/if}
    </button>
  </th>
{/snippet}

<div class="sheet leaderboard" class:details>
  <table aria-label="Accuracy leaderboard">
    <thead>
      <tr>
        <th scope="col">Rank</th>
        {@render heading('model', 'Model')}
        {#if !details}
          <th class="plot" scope="col">
            <span class="vh">Character accuracy</span>
            <span class="scale" aria-hidden="true"
              >{#each [0, 25, 50, 75, 100] as tick}<span>{tick}%</span>{/each}</span
            >
          </th>
        {/if}
        {@render heading('accuracy', 'Accuracy')}
        {#if details}
          {#each metrics as m}
            {@render heading(m.key, m.name)}
          {/each}
        {/if}
        {@render heading('cost', 'Total cost')}
        {@render heading('latency', 'Total time')}
      </tr>
    </thead>
    <tbody>
      {#each ordered as row (row.i)}
        {@const selected = row.i === pinned.i}
        {@const colour = familyColor(family(row.m))}
        <tr class:selected style:--provider={colour}>
          <td class="position"
            >{row.cer == null ? '–' : ranked.findIndex((r) => r.cer === row.cer) + 1}</td
          >
          <th scope="row" class="model">
            <a href={href(row)} title={'Open ' + row.m.label + ' in the viewer'}>
              {row.m.label}
              <ArrowUpRightIcon aria-hidden="true" />
            </a>
            {#if details}
              <small>{who(row.m)}</small>
            {:else if row.sat < total}
              <small>{row.sat}/{total} folios</small>
            {/if}
          </th>
          {#if !details}
            <td class="plot"
              ><span class="track"><span style:width="{(row.accuracy ?? 0) * 100}%"></span></span
              ></td
            >
          {/if}
          <td class="score">
            <button type="button" aria-pressed={selected} onclick={() => choose(row.i)}>
              <span class="vh">Highlight {row.m.label} in graphs, accuracy </span>{pct(
                row.accuracy,
                2
              )}
            </button>
          </td>
          {#if details}
            <td>{pct(row.cer, 2)}</td>
            <td>{pct(row.wer, 2)}</td>
            <td>{pct(accuracy(row.colourCer), 2)}</td>
            <td>{pct(accuracy(row.microfilmCer), 2)}</td>
            <td>{row.sat}/{total}</td>
            <td>{row.costPerImage ? fmtCost(row.costPerImage) : '–'}</td>
          {/if}
          <td>{row.cost > 0 ? fmtCost(row.cost) : '–'}</td>
          <td>{row.latency > 0 ? fmtTime(row.latency) : '–'}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
<div class="caption">
  <span>{rows.length} of {ranked.length} configurations</span>
  <span
    >{details
      ? 'Colour and microfilm show character accuracy.'
      : 'Select a bar to highlight a model in the graphs.'}</span
  >
</div>

<style>
  .leaderboard {
    overflow-x: auto;
    padding: 6px 8px 10px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.9rem;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    white-space: nowrap;
    padding: 4px 10px;
    text-align: right;
    font-weight: 400;
    height: 32px;
  }
  thead th,
  .position {
    font-size: 0.82rem;
    color: var(--pencil);
  }
  th:nth-child(2),
  .model {
    text-align: left;
  }
  button {
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }
  thead button {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    min-height: 26px;
  }
  thead button:hover,
  th[aria-sort] {
    color: var(--accent);
  }
  .model a {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    color: inherit;
    text-decoration: none;
    position: relative;
    z-index: 1;
  }
  .model a :global(svg) {
    opacity: 0.55;
    color: var(--accent);
  }
  .model a:hover,
  .model a:focus-visible {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  tr:hover .model a :global(svg),
  .model a:focus-visible :global(svg) {
    opacity: 1;
  }
  .model small {
    display: block;
    color: var(--pencil);
    font-size: 0.78rem;
    font-weight: 400;
  }
  .plot {
    width: 100%;
    padding-inline: 22px;
  }
  .scale {
    display: flex;
    justify-content: space-between;
  }
  .scale span {
    display: grid;
    width: 0;
    justify-content: center;
  }
  .track,
  .track span {
    display: block;
    height: 10px;
    border-radius: 2px;
    background: var(--rule);
  }
  .track span {
    background: var(--provider);
  }
  .score button {
    font-weight: 600;
  }
  .score button::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  tbody tr {
    position: relative;
  }
  tbody tr:hover {
    background: var(--tint);
  }
  tr.selected {
    background: var(--selection);
  }
  .selected .model {
    font-weight: 600;
  }
  .details tbody tr {
    border-top: 1px solid var(--rule);
  }
  .details .model {
    border-left: 3px solid var(--provider);
  }
  .caption {
    display: flex;
    justify-content: space-between;
    gap: 4px 16px;
    flex-wrap: wrap;
    font-size: 0.84rem;
    margin: 8px 0 26px;
    color: var(--pencil);
  }
  @media (max-width: 840px) {
    .leaderboard {
      padding-inline: 0;
    }
    .leaderboard:not(.details) :is(table, thead, tbody) {
      display: block;
    }
    .leaderboard:not(.details) tr {
      display: grid;
      grid-template-columns: 2rem minmax(0, 1fr) 5rem 4.5rem 4.5rem;
      gap: 5px 10px;
      align-items: center;
      padding: 8px 12px;
    }
    .leaderboard:not(.details) :is(td, th) {
      height: auto;
      padding: 0;
      font-size: 0.85rem;
    }
    .leaderboard:not(.details) .model {
      white-space: normal;
    }
    .model a :global(svg) {
      opacity: 1;
      flex-shrink: 0;
    }
    th.plot {
      display: none;
    }
    td.plot {
      grid-column: 2/-1;
      grid-row: 2;
    }
    .track,
    .track span {
      height: 6px;
    }
    .caption {
      font-size: 0.8rem;
    }
  }
  @media (max-width: 540px) {
    .leaderboard:not(.details) tr {
      grid-template-columns: 1.7rem minmax(0, 1fr) 4.4rem 3.65rem 3.65rem;
      gap: 4px 6px;
      padding: 8px 9px;
    }
    .leaderboard:not(.details) thead th {
      font-size: 0.73rem;
    }
    .leaderboard:not(.details) thead button {
      gap: 1px;
      white-space: normal;
      text-align: right;
    }
    .leaderboard:not(.details) td {
      font-size: 0.8rem;
    }
    .leaderboard:not(.details) .model {
      grid-column: 2/-1;
    }
    td.plot {
      grid-column: 2;
    }
    .score {
      grid-column: 3;
    }
  }
</style>
