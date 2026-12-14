<script lang="ts">
  import './layout.css';
  import emblem from '#lib/assets/favicon.png?inline';
  import { asset, resolve } from '$app/paths';
  import { page } from '$app/state';
  import { theme, type ThemePref } from '#lib/theme.svelte.js';
  import { onMount } from 'svelte';
  import DownloadSimpleIcon from 'phosphor-svelte/lib/DownloadSimpleIcon';
  import GithubLogoIcon from 'phosphor-svelte/lib/GithubLogoIcon';
  import MonitorIcon from 'phosphor-svelte/lib/MonitorIcon';
  import MoonIcon from 'phosphor-svelte/lib/MoonIcon';
  import SunIcon from 'phosphor-svelte/lib/SunIcon';

  let { data, children } = $props();

  const pages = [
    { href: resolve('/'), name: 'Results' },
    { href: resolve('transcriptions'), name: 'Viewer' }
  ];

  const summary = $derived(data.summary);
  const runDate = $derived(
    new Date(summary.timestamp).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    })
  );

  const current = (href: string) =>
    page.url.pathname.replace(/\/$/, '') === href.replace(/\/$/, '');
  const wide = $derived(current(resolve('transcriptions')));

  const cardImage = $derived(new URL(asset('og.png') + '?v=2', page.url.href).href);
  const CARD_ALT =
    'Paleo Bench asks how well AI can read Byzantine Greek manuscripts. For the underlined word in GA 2523, folio 190r, the model reads ζησομεν and the committee reads ζησωμεν.';

  const THEMES: { pref: ThemePref; name: string; icon: typeof SunIcon }[] = [
    { pref: 'system', name: 'System', icon: MonitorIcon },
    { pref: 'light', name: 'Light', icon: SunIcon },
    { pref: 'dark', name: 'Dark', icon: MoonIcon }
  ];

  const favicon = $derived.by(() => {
    const dark = theme.current === 'dark';
    const ink = dark ? '#111615' : '#275b39';
    const paper = dark ? '#d5f496' : '#e3f1d5';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <mask id="paper"><rect width="128" height="128" fill="white"/><image href="${emblem}" width="128" height="128"/></mask>
      <circle cx="64" cy="64" r="64" fill="${ink}"/>
      <circle cx="64" cy="64" r="64" fill="${paper}" mask="url(#paper)"/>
    </svg>`;
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  });

  onMount(() => theme.init());
</script>

<svelte:head>
  <link rel="icon" type="image/svg+xml" href={favicon} />
  <meta name="author" content="David A. Flood" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Paleo Bench" />
  <meta property="og:image" content={cardImage} />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content={CARD_ALT} />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content={cardImage} />
  <meta name="twitter:image:alt" content={CARD_ALT} />
</svelte:head>

<div class="wrap" class:wide>
  <header class="mast">
    <div class="brand">
      <a class="name" href={resolve('/')}
        ><img class="emblem" src={favicon} width="36" height="36" alt="" />Paleo Bench</a
      >
    </div>
    <div class="tools">
      <nav class="nav" aria-label="Pages">
        {#each pages as p (p.href)}
          <a href={p.href} aria-current={current(p.href) ? 'page' : undefined}>{p.name}</a>
        {/each}
      </nav>
      <div class="themes" role="group" aria-label="Theme">
        {#each THEMES as t (t.pref)}
          <button
            type="button"
            aria-pressed={theme.pref === t.pref}
            aria-label={t.name}
            title={t.name}
            onclick={() => theme.set(t.pref)}
            ><t.icon size="1.05rem" aria-hidden="true" /><span>{t.name}</span></button
          >
        {/each}
      </div>
    </div>
  </header>

  <main>
    {#if !wide}
      <div class="run">
        Benchmark v2 · {summary.models.length} configs · {summary.samples.length} folios · {runDate}
      </div>
    {/if}
    {@render children()}
  </main>

  <footer class="pagefoot">
    <ul class="points">
      <li>Character accuracy is 100% minus mean character error rate, with a minimum of 0%.</li>
      <li>Scoring ignores accents, punctuation and capitals</li>
      <li>Every sigma form counts as σ; ϑ, ϐ and similar variants as their usual letters</li>
      <li>ϛ, ȣ and ϗ count as στ, ου and και</li>
      <li>Latin or Cyrillic look-alikes inside Greek words count as Greek</li>
      <li>Means skip failed folios by default.</li>
      <li>
        Committee transcription keeps rubrics on GA L60 and GA L587 but omits a faded one on GA
        L2010
      </li>
    </ul>
    <ul class="points">
      <li>Time: summed request time, timeouts included</li>
      <li>Cost: US dollars; OpenRouter figures estimate from listed token prices</li>
    </ul>
    <ul class="points">
      <li>Images: Center for the Study of New Testament Manuscripts (CSNTM)</li>
      <li>
        Data: <a href={asset('results-v2.json')} download
          ><DownloadSimpleIcon class="ico" aria-hidden="true" />results-v2.json</a
        >
      </li>
      <li>By <a href="https://davidaflood.com">David A. Flood</a></li>
      <li>
        Code: <a href="https://github.com/d-flood/paleo-bench"
          ><GithubLogoIcon class="ico" aria-hidden="true" />d-flood/paleo-bench</a
        >
      </li>
    </ul>
  </footer>
</div>

<style>
  .wrap {
    max-width: 1440px;
    margin: auto;
    padding: 0 clamp(16px, 2.6vw, 56px) 36px;
  }
  .wide {
    max-width: 1760px;
  }
  .mast,
  .tools,
  .nav,
  .name,
  .themes {
    display: flex;
    align-items: center;
  }
  .mast {
    height: 73px;
    border-bottom: 1px solid var(--edge);
    justify-content: space-between;
    gap: 20px;
  }
  .name {
    text-decoration: none;
    font-size: 1.4rem;
    font-weight: 600;
    letter-spacing: -0.055em;
    color: var(--accent);
    gap: 11px;
    white-space: nowrap;
  }
  .tools {
    gap: clamp(16px, 4vw, 72px);
  }
  .nav {
    gap: 8px;
  }
  .nav a,
  .themes button {
    display: grid;
    place-items: center;
    height: 40px;
    color: var(--pencil);
    text-decoration: none;
    border-radius: 7px;
    transition:
      background 0.15s,
      color 0.15s;
  }
  .nav a {
    padding: 0 16px;
    font-weight: 500;
    font-size: 0.92rem;
  }
  .nav a:hover,
  .themes button:hover {
    color: var(--ink);
    background: var(--tint);
  }
  .nav a[aria-current],
  .themes button[aria-pressed='true'] {
    background: var(--tint);
    color: var(--accent);
  }
  .themes {
    border: 1px solid var(--edge);
    padding: 2px;
    border-radius: 9px;
  }
  .themes button {
    background: none;
    border: 0;
    cursor: pointer;
    display: flex;
    justify-content: center;
    gap: 6px;
    padding: 0 11px;
    font-size: 0.83rem;
    font-weight: 500;
    height: 36px;
  }
  .themes button[aria-pressed='true'] {
    background: var(--selection);
    color: var(--accent);
  }
  @media (max-width: 1080px) {
    .themes button span {
      display: none;
    }
    .themes button {
      padding: 0;
      width: 38px;
    }
  }
  .run {
    margin: 22px 0 8px;
    color: var(--pencil);
    font-size: 0.85rem;
  }
  @media (max-width: 820px) {
    .run {
      margin: 14px 0 6px;
      font-size: 0.78rem;
    }
    .mast {
      display: grid;
      grid-template-columns: 1fr auto;
      height: auto;
      padding-top: 8px;
      gap: 5px;
    }
    .tools {
      display: contents;
    }
    .nav {
      grid-column: 1/-1;
      grid-row: 2;
      gap: 4px;
      padding-bottom: 6px;
    }
    .nav a {
      flex: 1;
      padding: 0 clamp(6px, 2vw, 18px);
      font-size: 0.84rem;
      height: 40px;
    }
    .name {
      font-size: 1.22rem;
    }
    .emblem {
      width: 26px;
      height: 26px;
    }
    .themes button {
      width: 34px;
    }
  }

  .pagefoot :global(.ico) {
    margin-right: 0.2em;
  }

  .pagefoot {
    content-visibility: auto;
    contain-intrinsic-size: auto 12rem;
    margin-top: 34px;
    padding-top: 14px;
    border-top: 1px solid var(--edge);
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    gap: 8px 28px;
    color: var(--pencil);
    font-size: 0.86rem;
  }
</style>
