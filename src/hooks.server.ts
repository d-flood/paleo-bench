import type { Handle } from '@sveltejs/kit/hooks';

const COMMON = ['geist-latin-wght-normal'];
const ROUTE_FONTS: Record<string, string[]> = {
  '/transcriptions': ['geist-mono-latin-wght-normal', 'alegreya-greek-wght-normal']
};

export const handle: Handle = ({ event, resolve }) => {
  const fonts = new Set([...COMMON, ...(ROUTE_FONTS[event.route.id ?? ''] ?? [])]);
  return resolve(event, {
    preload: (input) =>
      input.type === 'font'
        ? fonts.has(/([\w-]+)\.woff2$/.exec(input.filename)?.[1] ?? '')
        : input.type === 'css'
  });
};
