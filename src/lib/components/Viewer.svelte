<script lang="ts">
  import 'triiiceratops/style.css';
  import { TriiiceratopsViewer, type ViewerConfig, type ViewerState } from 'triiiceratops/svelte';
  import { definePlugin, svgIcon } from '@triiiceratops/plugin-sdk';
  import { mount, unmount, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import type { Sample } from '#lib/bench.js';
  import { folioManifest, canvasId } from '#lib/iiif.js';
  import { theme } from '#lib/theme.svelte.js';
  import FolioReader from './FolioReader.svelte';
  import LineOverlay from './LineOverlay.svelte';

  let {
    samples,
    sample,
    label,
    navigate
  }: { samples: Sample[]; sample: Sample; label: string; navigate: (index: number) => void } =
    $props();
  const view = $derived(folioManifest(samples));
  let surface: HTMLDivElement;
  let viewer = $state.raw<ViewerState>();
  const stripHeight = $derived(
    viewer?.showThumbnailGallery &&
      !viewer.galleryExpanded &&
      (viewer.dockSide === 'top' || viewer.dockSide === 'bottom')
      ? viewer.galleryExtent
      : 0
  );

  $effect(() => {
    if (
      stripHeight &&
      viewer?.isGalleryDockedBottom &&
      surface.getBoundingClientRect().bottom > innerHeight
    ) {
      surface.scrollIntoView({ block: 'end' });
    }
  });

  $effect(() => {
    const id = viewer?.canvasId;
    if (!id) return;
    untrack(() => {
      const index = samples.findIndex((s) => canvasId(s) === id);
      if (index >= 0 && samples[index] !== sample) navigate(index);
    });
  });

  const config: ViewerConfig = {
    controls: 'unified',
    toolbarOpen: true,
    showToggle: false,
    showCanvasNav: true,
    toolbar: {
      showSearch: false,
      showGallery: true,
      showAnnotations: false,
      showInfo: false,
      showFullscreen: false,
      showViewingMode: false,
      showStructures: false,
      showLocalePicker: false,
      showCollection: false
    },
    rightPanelWidth: 'clamp(350px, 31vw, 545px)',
    gallery: {
      open: !new MediaQuery('max-width: 800px').current,
      dockPosition: 'bottom',
      size: 184
    },
    plugins: { transcription: { position: 'right', open: true } }
  };
  const plugins = [
    definePlugin({
      name: 'paleo-bench-transcription',
      uiId: 'transcription',
      title: 'Transcription',
      version: '1.0.0',
      coreRange: '^1.3.0',
      pluginApiRange: '^1.0.0',
      icon: svgIcon(
        '<svg viewBox="0 0 24 24"><path d="M4 5h16M4 10h16M4 15h16M4 20h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
      ),
      fills: true,
      view: {
        mount(target, { viewerState, surface }) {
          target.style.height = '100%';
          const panel = mount(FolioReader, {
            target,
            props: {
              get sample() {
                return sample;
              },
              get label() {
                return label;
              }
            }
          });
          const release = viewerState.registerOverlayLayer({
            id: surface.id + ':lines',
            mount(container) {
              const layer = mount(LineOverlay, {
                target: container,
                props: {
                  viewer: viewerState,
                  get sample() {
                    return sample;
                  },
                  get active() {
                    return panel.annotations().active;
                  },
                  get errors() {
                    return panel.annotations().errors;
                  },
                  get differences() {
                    return panel.annotations().differences;
                  },
                  get visible() {
                    return panel.annotations().visible;
                  },
                  select(index) {
                    panel.select(index);
                    surface.open();
                  }
                }
              });
              return () => {
                void unmount(layer);
              };
            }
          });
          return () => {
            release();
            void unmount(panel);
          };
        }
      }
    })
  ];
</script>

<div class="surface" bind:this={surface} style:--strip-height="{stripHeight}px">
  {#await view}
    <p>Loading the manuscripts…</p>
  {:then v}
    <TriiiceratopsViewer
      manifestId={v.id}
      manifestJson={v}
      canvasId={canvasId(sample)}
      bind:viewerState={viewer}
      {config}
      {plugins}
      theme={theme.current}
      themeConfig={{
        primary: 'var(--accent)',
        primaryContent: 'var(--desk)',
        toolbarBg: 'var(--paper)',
        viewerBg: 'var(--tint)',
        galleryBg: 'var(--paper)',
        panelBg: 'var(--paper)',
        inputBg: 'var(--desk)',
        content: 'var(--ink)',
        surfaceBorder: 'var(--edge)'
      }}
    />
  {:catch}
    <p>Image failed to load from CSNTM. Reload to retry.</p>
  {/await}
</div>

<style>
  .surface {
    height: clamp(520px, calc(100svh - 199px), 1100px);
    border: 1px solid var(--edge);
    border-radius: 13px;
    overflow: hidden;
    background: var(--paper);
  }
  p {
    margin: 0;
    padding: 1.2rem;
  }
  @media (max-width: 800px) {
    .surface {
      height: calc(max(630px, 100svh - 220px) + var(--strip-height));
    }
  }
</style>
