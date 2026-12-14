<script lang="ts">
  import { tick, untrack } from 'svelte';
  import CaretLeftIcon from 'phosphor-svelte/lib/CaretLeftIcon';
  import CaretRightIcon from 'phosphor-svelte/lib/CaretRightIcon';
  import EyeIcon from 'phosphor-svelte/lib/EyeIcon';
  import EyeSlashIcon from 'phosphor-svelte/lib/EyeSlashIcon';
  import { compareLines, wordDifferences, type CharPart } from '#lib/align.js';
  import { loadFolio, type Sample, type Folio } from '#lib/bench.js';

  let { sample, label }: { sample: Sample; label: string } = $props();
  let folio = $state.raw<Folio>();
  let failed = $state(false);
  $effect(() => {
    const id = sample.id;
    let current = true;
    folio = undefined;
    failed = false;
    loadFolio(id).then(
      (value) => {
        if (current) folio = value;
      },
      () => {
        if (current) failed = true;
      }
    );
    return () => {
      current = false;
    };
  });
  const modes = ['Differences', 'Model', 'Committee'] as const;
  let mode = $state<(typeof modes)[number]>('Differences');
  let visible = $state(true);
  let list = $state<HTMLDivElement>();
  const output = $derived(folio?.texts[label]);
  const comparison = $derived(compareLines(folio?.gt ?? '', output ?? ''));
  const lines = $derived(comparison.lines);
  const errors = $derived(lines.map((l) => !!l.changes));
  const differences = $derived(
    mode === 'Differences' && output !== undefined
      ? lines.map((line) => (line.changes ? wordDifferences(line.parts) : null))
      : []
  );
  let active = $derived(folio ? untrack(() => Math.max(0, errors.indexOf(true))) : -1);
  const raw = $derived(comparison.approximate && mode === 'Model');
  const columnBreak = $derived(comparison.columnBreak);
  const number = (n: number) => String(n + 1).padStart(2, '0');

  export function annotations() {
    return { active, errors, visible, differences };
  }

  export function select(index: number) {
    if (raw) mode = 'Differences';
    active = index;
  }

  $effect(() => {
    if (raw) return;
    const element = list;
    const index = active;
    if (!element) return;
    const line = element.querySelector<HTMLElement>('[data-line="' + index + '"]');
    if (!line) return;
    const observer = new ResizeObserver(() => {
      element.scrollTop =
        line.offsetTop - Math.max(0, (element.clientHeight - line.offsetHeight) / 2);
    });
    observer.observe(element);
    observer.observe(line);
    return () => observer.disconnect();
  });

  function keydown(e: KeyboardEvent) {
    if (
      e.target instanceof HTMLButtonElement &&
      e.target.closest('.panel') &&
      (e.key === 'ArrowDown' || e.key === 'ArrowUp')
    ) {
      e.preventDefault();
      select(Math.min(lines.length - 1, Math.max(0, active + (e.key === 'ArrowUp' ? -1 : 1))));
      tick().then(() =>
        list
          ?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
          ?.focus({ preventScroll: true })
      );
    }
  }
</script>

<svelte:window onkeydown={keydown} />

{#snippet reading(parts: CharPart[], side: 'pred' | 'gt')}
  <span lang="grc"
    >{#each parts as part}{#if part.type === 'eq'}{part[side]}{:else if part[side]}<mark
          class:correct={side === 'gt'}>{part[side] === ' ' ? '␣' : part[side]}</mark
        >{:else if side === 'pred'}<span
          class="omitted"
          title="Omitted from model reading"
          aria-label="Omission">∧</span
        >{/if}{/each}</span
  >
{/snippet}

<section class="panel" aria-label="Transcription">
  <div class="modes" role="group" aria-label="Reading">
    {#each modes as m}
      <button aria-pressed={mode === m} onclick={() => (mode = m)}>{m}</button>
    {/each}
  </div>
  {#if !folio}
    <p class="notice">
      {failed ? 'Transcription failed to load. Reload to retry.' : 'Loading transcription…'}
    </p>
  {:else if output === undefined}
    <p class="notice">No transcription for this model.</p>
  {:else if raw}
    <pre lang="grc">{output}</pre>
  {:else}
    <div class="legend">
      {#if mode !== 'Committee'}<span class="modelKey">Model</span>{/if}
      {#if mode !== 'Model'}<span class="committeeKey" title="Human committee transcription"
          >Committee</span
        >{/if}
      <span>{errors.filter(Boolean).length} of {lines.length} lines differ</span>
    </div>
    {#if visible && differences.some(Boolean)}
      <p class="notice">
        Underlines mark differing words. Carets mark gaps. Positions are approximate.
      </p>
    {/if}
    {#if comparison.approximate}
      <p class="notice">
        Line breaks differ. Alignment is approximate. Model shows the original output.
      </p>
    {/if}
    <div class="lines" bind:this={list}>
      {#each lines as line (line.index)}
        {@const i = line.index}
        {#if mode !== 'Differences' || line.changes || i === active}
          <button class="line" data-line={i} aria-pressed={i === active} onclick={() => select(i)}>
            <span class="meta">
              <span
                >{columnBreak !== null ? 'Col. ' + (i < columnBreak ? '1' : '2') + ' · ' : ''}Line {number(
                  i
                )}</span
              >
              <span
                >{line.changes === 0
                  ? 'Match'
                  : line.changes === 1
                    ? '1 difference'
                    : line.changes + ' differences'}</span
              >
            </span>
            <span class="pair" class:single={mode !== 'Differences'}>
              {#if mode !== 'Committee'}
                {#if mode === 'Differences'}<span>Model</span>{/if}
                {@render reading(line.parts, 'pred')}
              {/if}
              {#if mode !== 'Model'}
                {#if mode === 'Differences'}<span>Committee</span>{/if}
                {@render reading(line.parts, 'gt')}
              {/if}
            </span>
          </button>
        {/if}
      {/each}
    </div>
    <div class="step">
      <button
        aria-label="Show line annotations"
        title={visible ? 'Hide line annotations' : 'Show line annotations'}
        aria-pressed={visible}
        onclick={() => (visible = !visible)}
      >
        {#if visible}<EyeIcon />{:else}<EyeSlashIcon />{/if}
      </button>
      <span aria-live="polite">Line {number(active)} / {lines.length}</span>
      <button aria-label="Previous line" disabled={active === 0} onclick={() => select(active - 1)}
        ><CaretLeftIcon /></button
      >
      <button
        aria-label="Next line"
        disabled={active === lines.length - 1}
        onclick={() => select(active + 1)}><CaretRightIcon /></button
      >
    </div>
  {/if}
</section>

<style>
  .panel {
    height: 100%;
    min-height: 0;
    color: var(--ink);
    background: var(--paper);
    font: 400 1rem/1.45 var(--f-ui);
    display: flex;
    flex-direction: column;
  }
  button {
    color: inherit;
    cursor: pointer;
    border: 0;
    background: none;
    padding: 0;
    transition:
      background 0.15s,
      color 0.15s;
  }
  button:focus-visible {
    outline-offset: -3px;
  }
  .modes,
  .step,
  .legend,
  .meta {
    display: flex;
    align-items: center;
  }
  .modes,
  .step,
  .legend {
    padding-inline: 18px;
    flex: none;
  }
  .modes {
    gap: 24px;
    border-bottom: 1px solid var(--edge);
  }
  .modes button {
    height: 56px;
    font-size: 0.9rem;
    font-weight: 550;
    color: var(--pencil);
    border-bottom: 3px solid transparent;
  }
  .modes button[aria-pressed='true'] {
    color: var(--accent);
    border-color: currentColor;
  }
  .modes button:hover,
  .step button:hover {
    color: var(--accent);
  }
  .legend {
    gap: 9px;
    color: var(--pencil);
    font-size: 0.78rem;
    border-bottom: 1px solid var(--edge);
    min-height: 45px;
  }
  .legend span:last-child {
    margin-left: auto;
  }
  .notice {
    font-size: 0.82rem;
    padding: 10px 18px;
    color: var(--pencil);
    margin: 0;
    border-bottom: 1px solid var(--edge);
  }
  .lines,
  pre {
    position: relative;
    flex: 1;
    overflow: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--edge) transparent;
  }
  pre {
    margin: 0;
    padding: 18px;
    white-space: pre-wrap;
  }
  .line {
    display: block;
    text-align: left;
    width: 100%;
    padding: 17px 17px 19px;
    border-bottom: 1px solid var(--edge);
    border-left: 3px solid transparent;
  }
  .line:hover {
    background: var(--tint);
  }
  .line[aria-pressed='true'] {
    border-left-color: var(--accent);
    background: var(--selection);
  }
  .meta,
  .step {
    color: var(--pencil);
    font: 500 0.74rem var(--f-mono);
  }
  .meta {
    justify-content: space-between;
    margin-bottom: 10px;
  }
  .meta span:first-child,
  .step {
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .line[aria-pressed='true'] .meta span:first-child {
    color: var(--accent);
  }
  .pair {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: baseline;
    gap: 9px 14px;
    color: var(--pencil);
    font-size: 0.78rem;
  }
  .pair.single {
    grid-template-columns: 1fr;
  }
  [lang='grc'] {
    font: 400 1.23rem/1.36 var(--f-script);
    color: var(--ink);
    overflow-wrap: anywhere;
  }
  mark,
  .modelKey,
  .omitted {
    background: var(--error-bg);
    color: var(--error-text);
    border-radius: 3px;
    padding: 0 1px;
  }
  .correct,
  .committeeKey {
    background: var(--correct-bg);
    color: var(--correct-text);
  }
  .modelKey,
  .committeeKey {
    padding: 2px 6px;
    border-radius: 4px;
    font-weight: 500;
  }
  .step {
    border-top: 1px solid var(--edge);
    height: 52px;
    padding-inline: 6px;
  }
  .step span {
    margin-left: 6px;
    margin-right: auto;
  }
  .step button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    font-size: 18px;
    color: var(--ink);
  }
  button:disabled {
    opacity: 0.35;
    cursor: default;
  }
  @media (max-width: 960px) {
    .line {
      padding: 14px 12px;
    }
    .pair {
      gap: 6px 10px;
    }
  }
  @media (max-width: 800px) {
    .modes,
    .legend {
      padding: 0 12px;
      gap: 10px;
      justify-content: space-between;
    }
    .modes button {
      height: 44px;
      font-size: 0.83rem;
    }
    .legend {
      font-size: 0.71rem;
      min-height: 35px;
      gap: 4px;
    }
    .step {
      height: 45px;
    }
    [lang='grc'] {
      font-size: 1.12rem;
    }
    .notice {
      padding: 6px 12px;
      font-size: 0.74rem;
    }
  }
</style>
