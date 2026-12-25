import { valorePunto } from '../dati/simboli';
import type { Barra } from '../dati/tipi';

export interface Trade {
  id: string;
  simbolo: string;
  lato: 'long' | 'short';
  quantita: number;
  entrata: { t: number; p: number };
  uscita?: { t: number; p: number };
  stop?: number;
  target?: number;
  commissioni: number;
  /** netto scritto dal broker o da GG Tracker: se c'è, vince sul calcolo */
  pnlFile?: number;
  strategia?: string;
  nota?: string;
  /** «prova» = fatto nel replay, mai insieme a quelli veri */
  origine: 'file' | 'mano' | 'prova';
  /** il file aveva solo il giorno: sull'intraday la posizione non è certa */
  senzaOra?: boolean;
}

const verso = (t: Trade) => (t.lato === 'long' ? 1 : -1);

export function pnl(t: Trade): number | null {
  if (t.pnlFile != null) return t.pnlFile;
  if (!t.uscita) return null;
  return (t.uscita.p - t.entrata.p) * verso(t) * t.quantita * valorePunto(t.simbolo) - t.commissioni;
}

/** Quante volte il rischio iniziale: senza stop dalla parte giusta non si può dire. */
export function erre(t: Trade): number | null {
  if (!t.uscita || t.stop == null) return null;
  const rischio = (t.entrata.p - t.stop) * verso(t);
  return rischio > 0 ? ((t.uscita.p - t.entrata.p) * verso(t)) / rischio : null;
}

/** Quanto è andato contro e a favore, in % dal prezzo d'entrata, sulle candele mentre il trade era aperto. */
export function escursioni(t: Trade, barre: Barra[], durata: number): { contro: number; favore: number } | null {
  if (!t.uscita || !barre.length || barre[0].timestamp > t.entrata.t || barre.at(-1)!.timestamp + durata < t.uscita.t) return null;
  const dentro = barre.filter((b) => b.timestamp + durata > t.entrata.t && b.timestamp <= t.uscita!.t);
  if (!dentro.length) return null;
  const alto = Math.max(...dentro.map((b) => b.high));
  const basso = Math.min(...dentro.map((b) => b.low));
  const [f, c] = t.lato === 'long' ? [alto - t.entrata.p, t.entrata.p - basso] : [t.entrata.p - basso, alto - t.entrata.p];
  return { favore: (Math.max(0, f) / t.entrata.p) * 100, contro: (Math.max(0, c) / t.entrata.p) * 100 };
}

export interface Riepilogo { chiusi: number; vinti: number; persi: number; netto: number; winRate: number | null; profitFactor: number | null; erreMedio: number | null; conErre: number }
export function riepiloga(lista: Trade[]): Riepilogo {
  let vinti = 0, persi = 0, su = 0, giu = 0, chiusi = 0;
  const r: number[] = [];
  for (const t of lista) {
    const p = pnl(t);
    if (p == null) continue;
    chiusi++;
    if (p > 0) { vinti++; su += p; } else if (p < 0) { persi++; giu -= p; }
    const e = erre(t);
    if (e != null) r.push(e);
  }
  return {
    chiusi, vinti, persi, netto: su - giu,
    winRate: chiusi ? (vinti / chiusi) * 100 : null,
    profitFactor: giu > 0 ? su / giu : null,
    erreMedio: r.length ? r.reduce((a, b) => a + b, 0) / r.length : null,
    conErre: r.length,
  };
}
