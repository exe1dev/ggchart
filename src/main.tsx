import '@fontsource-variable/dm-sans';
import '@fontsource/space-mono/400.css';
import { createRoot } from 'react-dom/client';
import { apriDaLink, porta } from './azioni';
import { configura } from './dati/gestore';
import { carica, ora } from './stato';
import './stile.css';
import { App } from './ui/App';

await carica();
configura(ora().impostazioni);
window.ggchart = porta;
// il canvas usa i font della pagina: si aspettano, o i primi numeri escono in un altro carattere
await Promise.all([document.fonts.load("12px 'Space Mono'"), document.fonts.load("12px 'DM Sans Variable'")]).catch(() => {});
// un trade passato da un link si legge una volta sola: ricaricando non si torna indietro
const daLink = () => { const h = location.hash; if (h.startsWith('#trade?')) { history.replaceState(null, '', location.pathname); apriDaLink(h); } };
daLink();
addEventListener('hashchange', daLink);
createRoot(document.getElementById('app')!).render(<App />);
if (import.meta.env.MODE !== 'anteprima' && import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) void navigator.serviceWorker.register('./sw.js');
