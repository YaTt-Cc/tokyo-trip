import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerServiceWorker } from './pwa/registerSw';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/itinerary.css';
import './styles/food.css';
import './styles/split.css';
import './styles/shopping.css';
import './styles/toolkit.css';
import './styles/konbini.css';
import './styles/luggage.css';
import { App } from './App';

registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
