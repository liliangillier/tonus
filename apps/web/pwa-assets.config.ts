import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Regenerate the PNG icons with `pnpm --filter @libero/web icons` after changing public/icon.svg.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: {
      ...minimal2023Preset.maskable,
      padding: 0,
      resizeOptions: { background: '#2F5FD0' },
    },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background: '#2F5FD0' } },
  },
  images: ['public/icon.svg'],
});
