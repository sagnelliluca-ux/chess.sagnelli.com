import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import './styles/global.css';
import { useUIStore, applyTheme } from './stores/uiStore';
import { setLocale } from './i18n';

// Apply persisted theme/locale before first paint to avoid a flash.
const persisted = useUIStore.getState();
applyTheme(persisted.theme);
setLocale(persisted.locale);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
