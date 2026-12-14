<script lang="ts">
  import { untrack } from 'svelte';
  import type { ViewerState } from 'triiiceratops/svelte';
  import type { Sample } from '#lib/bench.js';
  import { canvasId } from '#lib/iiif.js';
  import { lineAt, lineRegions, type LineRegion } from '#lib/regions.js';

  let {
    viewer,
    sample,
    active,
    errors,
    visible,
    select
  }: {
    viewer: ViewerState;
    sample: Sample;
    active: number;
    errors: boolean[];
    visible: boolean;
    select: (index: number) => void;
  } = $props();
  let regions = $state.raw<LineRegion[]>([]);
  let transform = $state('');
  let scale = $state(0);
  let overlay: SVGSVGElement;
  const selected = $derived(regions[active]);

  function focusLine(state: ViewerState, line: LineRegion) {
    const { x, y, width, height } = line;
    const bounds = state.viewportBounds;
    const size = state.canvasSize();
    if (!bounds || !size) return;
    const centre = { x: x + width / 2, y: y + height / 2 };
    if (bounds.width > width * 1.4) {
      const w = width * 1.16;
      const h = (w * bounds.height) / bounds.width;
      const left = centre.x - w / 2;
      const top = Math.max(0, Math.min(size.height - h, centre.y - h / 2));
      state.fitBounds({ x: left, y: top, width: w, height: h });
    } else if (
      centre.y < bounds.y + height ||
      centre.y > bounds.y + bounds.height - height ||
      bounds.x > x + width ||
      bounds.x + bounds.width < x ||
      (bounds.width >= width && (bounds.x > x || bounds.x + bounds.width < x + width))
    ) {
      const currentX = bounds.x + bounds.width / 2;
      state.panTo({
        x: bounds.width < width && currentX >= x && currentX <= x + width ? currentX : centre.x,
        y: Math.max(bounds.height / 2, Math.min(size.height - bounds.height / 2, centre.y))
      });
    }
  }

  $effect(() => {
    const state = viewer;
    const id = canvasId(sample);
    regions = [];
    const key = sample.ms + ' ' + sample.folio;
    const side = sample.side;
    let mapped = false;
    function project() {
      const size = state.canvasSize(id);
      const origin = state.canvasToScreen({ x: 0, y: 0 }, id);
      if (!origin || !size || !state.viewportScale) return;
      if (!mapped) {
        const width = side ? size.width / 2 : size.width;
        regions = lineRegions(key, {
          x: side === 'recto' ? width : 0,
          y: 0,
          width,
          height: size.height
        });
        mapped = true;
      }
      scale = state.viewportScale;
      transform = `translate(${origin.x} ${origin.y}) rotate(${state.viewportRotation}) scale(${scale})`;
    }
    const unsubscribe = state.subscribeFrame(project);
    const untap = state.subscribeSurfaceTap((tap) => {
      const point = state.screenToCanvas(tap, id);
      if (!point || !visible) return;
      const line = lineAt(regions, point);
      if (line >= 0) select(line);
    });
    untrack(project);
    return () => {
      unsubscribe();
      untap();
    };
  });

  $effect(() => {
    const state = viewer;
    const region = selected;
    if (!region) return;
    let pending: number;
    const observer = new ResizeObserver(() => {
      clearTimeout(pending);
      pending = window.setTimeout(() => focusLine(state, region), 80);
    });
    observer.observe(overlay);
    return () => {
      observer.disconnect();
      clearTimeout(pending);
    };
  });
</script>

<svg bind:this={overlay} class="overlay" aria-hidden="true">
  {#if visible && scale && selected}
    <g {transform}>
      {#key active}
        {@const { x, y, width, height, rise } = selected}
        <g
          class="outline"
          transform="translate({x} {y - rise / 2}) skewY({(Math.atan(rise / width) * 180) /
            Math.PI})"
        >
          <rect {width} {height} vector-effect="non-scaling-stroke" pathLength="1" />
          <rect {width} {height} vector-effect="non-scaling-stroke" pathLength="1" />
        </g>
      {/key}
      {#each regions as line, i (i)}
        {#if (errors[i] && line.height * scale >= 22) || active === i}
          {@const sign = line.labelLeft ? -1 : 1}
          <text
            class:active={i === active}
            x={line.x + (line.labelLeft ? 0 : line.width) + (sign * 15) / scale}
            y={line.y + (line.height + sign * line.rise) / 2}
            font-size={12 / scale}
            stroke-width={3 / scale}>{String(i + 1).padStart(2, '0')}</text
          >
        {/if}
      {/each}
    </g>
  {/if}
</svg>

<style>
  .overlay {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .outline rect {
    fill: none;
    stroke: #162416;
    stroke-width: 3.5;
    stroke-linejoin: round;
  }
  .outline rect + rect {
    stroke: #d5f496;
    stroke-width: 1.8;
  }
  @media (prefers-reduced-motion: no-preference) {
    .outline rect {
      stroke-dasharray: 1;
      animation: trace 0.45s ease-out;
    }
    @keyframes trace {
      from {
        stroke-dashoffset: 1;
      }
      to {
        stroke-dashoffset: 0;
      }
    }
  }
  text {
    text-anchor: middle;
    dominant-baseline: central;
    font-family: var(--f-ui);
    font-weight: 700;
    paint-order: stroke;
    stroke-linejoin: round;
    stroke: #161d1a;
    fill: white;
  }
  text.active {
    fill: #d5f496;
  }
</style>
