import './lib/polyfills';
import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Splash } from './SplashApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
