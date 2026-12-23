import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/overpass/wght.css';
import '@fontsource/overpass-mono/600.css';
import './ui/styles.css';
import { App } from './ui/App';
import { count } from './lib/count';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
count('visit');
