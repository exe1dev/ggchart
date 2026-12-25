import { useSyncExternalStore } from 'react';
import { leggi, scrivi } from './dati/archivio';
import type { Impostazioni } from './dati/gestore';
import type { Periodo } from './dati/tipi';
import type { Trade } from './trade/trade';

export interface Indicatore { nome: string; parametri?: number[] }
export type TipoGrafico = 'candle_solid' | 'candle_stroke' | 'ohlc' | 'area';
export type Scala = 'normal' | 'logarithm' | 'percentage';
export interface Spazio { nome: string; celle: Cella[]; disposizione: 1 | 2 | 4 }
export interface Cella { simbolo: string; periodo: Periodo; indicatori: Indicatore[]; tipo?: TipoGrafico; scala?: Scala; /** istante a cui è fermo il grafico; assente = adesso */ ancora?: number }
export interface Punto { timestamp?: number; value?: number }
export interface Disegno { id: string; tipo: string; punti: Punto[]; colore?: string; testo?: string }
export interface Avviso { id: string; simbolo: string; prezzo: number; /** da che parte era il prezzo quando è stato messo */ da: 'sotto' | 'sopra'; scattato?: number }
export type Pannello = 'lista' | 'trade' | 'avvisi' | null;

export interface Stato {
  celle: Cella[];
  disposizione: 1 | 2 | 4;
  attiva: number;
  mirinoInsieme: boolean;
  lista: string[];
  trade: Trade[];
  avvisi: Avviso[];
  disegni: Record<string, Disegno[]>;
  /** nasconde i disegni senza cancellarli */
  disegniNascosti: boolean;
  /** disposizioni salvate con un nome: simboli, timeframe, indicatori */
  spazi: Spazio[];
  tema: 'scuro' | 'chiaro';
  fuso: string;
  conto: { capitale: number; rischio: number };
  pannello: Pannello;
  mostraTrade: boolean;
  magnete: boolean;
  benvenuto: boolean;
  impostazioni: Impostazioni;
}

const cella = (simbolo: string, periodo: Periodo, indicatori: Indicatore[] = [{ nome: 'VOL' }]): Cella => ({ simbolo, periodo, indicatori });

export const INIZIALE: Stato = {
  celle: [
    cella('DEMO:ALFA', '15m', [{ nome: 'EMA', parametri: [20] }, { nome: 'VOL' }]),
    cella('DEMO:ALFA', '1h'), cella('DEMO:BETA', '15m'), cella('DEMO:ALFA', '1D'),
  ],
  disposizione: 1,
  attiva: 0,
  mirinoInsieme: true,
  lista: ['DEMO:ALFA', 'DEMO:BETA', 'DEMO:GAMMA'],
  trade: [],
  avvisi: [],
  disegni: {},
  disegniNascosti: false,
  spazi: [],
  tema: 'scuro',
  fuso: Intl.DateTimeFormat().resolvedOptions().timeZone,
  conto: { capitale: 10_000, rischio: 1 },
  // sul telefono il grafico viene prima: i pannelli si aprono dalla barra in basso
  pannello: typeof matchMedia === 'function' && matchMedia('(max-width: 720px)').matches ? null : 'lista',
  mostraTrade: true,
  magnete: false,
  benvenuto: true,
  impostazioni: { chiavi: { massive: '', twelve: '' }, pianoMassive: 'basic', creditiTwelve: 8, preferita: 'auto' },
};

declare global {
  interface Window {
    /** solo nell'app desktop: le chiavi passano dal portachiavi del sistema */
    ggdesktop?: { cifra(t: string): Promise<string>; decifra(t: string): Promise<string>; versione: string };
  }
}

let stato: Stato = INIZIALE;
const ascoltatori = new Set<() => void>();
let attesa: ReturnType<typeof setTimeout> | undefined;

let chiaviSalvate = '';

async function salva() {
  attesa = undefined;
  const { impostazioni, ...resto } = stato;
  const chiavi = JSON.stringify(impostazioni.chiavi);
  // la prima scrittura parte subito: quando si chiude la finestra non c'è tempo per aspettare
  const prima = scrivi('stato', 'app', { ...resto, impostazioni: { ...impostazioni, chiavi: undefined } });
  if (chiavi !== chiaviSalvate) {
    chiaviSalvate = chiavi;
    try {
      await scrivi('stato', 'chiavi', window.ggdesktop ? { cifrate: await window.ggdesktop.cifra(chiavi) } : { chiare: chiavi });
    } catch {
      // mai in chiaro nell'app desktop: meglio riscriverla che lasciarla leggibile
      if (impostazioni.chiavi.massive || impostazioni.chiavi.twelve) messaggio('Non riesco a cifrare la chiave: vale finché l\'app è aperta.');
    }
  }
  await prima;
}

export async function carica(): Promise<void> {
  try {
    const s = await leggi<Partial<Stato>>('stato', 'app');
    const k = await leggi<{ cifrate?: string; chiare?: string }>('stato', 'chiavi');
    const testo = k?.cifrate && window.ggdesktop ? await window.ggdesktop.decifra(k.cifrate).catch(() => '') : k?.chiare;
    const chiavi = testo ? JSON.parse(testo) : INIZIALE.impostazioni.chiavi;
    chiaviSalvate = JSON.stringify(chiavi);
    if (s) stato = { ...INIZIALE, ...s, impostazioni: { ...INIZIALE.impostazioni, ...s.impostazioni, chiavi } };
  } catch (e) {
    console.error('Stato non leggibile, si riparte da zero', e);
  }
  // chiede al browser di non cancellare i dati quando il disco è pieno
  void navigator.storage?.persist?.();
}

export const ora = () => stato;
export function cambia(f: Partial<Stato> | ((s: Stato) => Partial<Stato>)) {
  stato = { ...stato, ...(typeof f === 'function' ? f(stato) : f) };
  ascoltatori.forEach((a) => a());
  clearTimeout(attesa);
  attesa = setTimeout(() => void salva().catch(() => messaggio('Non riesco a salvare: lo spazio del browser è pieno.')), 60);
}
addEventListener('pagehide', () => { if (attesa) { clearTimeout(attesa); void salva(); } });

export const cambiaCella = (i: number, c: Partial<Cella>) => cambia((s) => ({ celle: s.celle.map((x, k) => (k === i ? { ...x, ...c } : x)) }));

export function usaStato<T>(scegli: (s: Stato) => T): T {
  return useSyncExternalStore((f) => { ascoltatori.add(f); return () => void ascoltatori.delete(f); }, () => scegli(stato));
}

// ─── quello che vale solo finché l'app è aperta ───────────────────────────────
export interface Vivo {
  finestra: null | 'comandi' | 'impostazioni' | 'indicatori' | 'importa' | 'aiuto';
  /** sul telefono gli strumenti di disegno stanno chiusi finché non servono */
  disegnaAperto: boolean;
  testoComandi: string;
  strumento: string | null;
  disegnoScelto: { cella: number; id: string } | null;
  tradeScelto: string | null;
  /** quanto il trade scelto è andato contro e a favore, in % */
  escursione: { id: string; contro: number; favore: number } | null;
  messaggi: { id: number; testo: string }[];
  prezzi: Record<string, { ultimo: number; prima?: number }>;
  replay: null | { cella: number; fase: 'scegli' | 'attivo'; gioca: boolean; velocita: number; ora?: number; fine?: boolean; posizione?: { lato: 'long' | 'short'; prezzo: number; t: number }; chiusi: number[] };
}
let vivo: Vivo = { finestra: null, disegnaAperto: false, testoComandi: '', strumento: null, disegnoScelto: null, tradeScelto: null, escursione: null, messaggi: [], prezzi: {}, replay: null };
const ascoltatoriVivo = new Set<() => void>();
export const adesso = () => vivo;
export function muovi(f: Partial<Vivo> | ((v: Vivo) => Partial<Vivo>)) {
  vivo = { ...vivo, ...(typeof f === 'function' ? f(vivo) : f) };
  ascoltatoriVivo.forEach((a) => a());
}
export function usaVivo<T>(scegli: (v: Vivo) => T): T {
  return useSyncExternalStore((f) => { ascoltatoriVivo.add(f); return () => void ascoltatoriVivo.delete(f); }, () => scegli(vivo));
}
let n = 0;
export function messaggio(testo: string) {
  const id = ++n;
  muovi((v) => ({ messaggi: [...v.messaggi.slice(-2), { id, testo }] }));
  setTimeout(() => muovi((v) => ({ messaggi: v.messaggi.filter((m) => m.id !== id) })), 5000);
}
export const nuovoId = () => crypto.randomUUID();
