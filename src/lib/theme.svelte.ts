export type ThemePref = 'system' | 'light' | 'dark';

const DARK_QUERY = '(prefers-color-scheme: dark)';

let pref = $state<ThemePref>('dark');
let current = $state<'light' | 'dark'>('dark');

function apply() {
  current = pref === 'system' ? (matchMedia(DARK_QUERY).matches ? 'dark' : 'light') : pref;
  document.documentElement.classList.toggle('dark', current === 'dark');
}

export const theme = {
  get current() {
    return current;
  },

  get pref() {
    return pref;
  },

  init() {
    const stored = localStorage.getItem('theme');
    pref = stored === 'light' || stored === 'system' ? stored : 'dark';
    apply();
    const media = matchMedia(DARK_QUERY);
    const sync = () => {
      if (pref === 'system') apply();
    };
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  },

  set(next: ThemePref) {
    pref = next;
    localStorage.setItem('theme', next);
    apply();
  }
};
