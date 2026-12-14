<script lang="ts">
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';

  onMount(() => {
    location.replace(resolve('/') + location.search + location.hash);
  });
</script>

<svelte:head><title>Results · Paleo Bench</title></svelte:head>
<a href={resolve('/')}>Open results and graphs</a>
