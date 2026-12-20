import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/manrope/latin-800.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/training.css';
import './styles/progress.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { setUpServiceWorker } from './pwa';

// Ask the browser not to evict our IndexedDB data under storage pressure.
void navigator.storage?.persist?.();
setUpServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
