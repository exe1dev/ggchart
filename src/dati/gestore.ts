import { leggi, scrivi } from './archivio';
import { fonteEsempio } from './esempio';
import { Limite } from './limite';
import { creaMassive, type PianoMassive } from './massive';
import { classe } from './simboli';
import { creaTwelve } from './twelve';
import { DURATA, ErroreDati, giornaliero, type Barra, type Battito, type Fonte, type NomeFonte, type Periodo, type Risultato, type StatoVivo } from './tipi';

export interface Impostazioni {
  chiavi: { massive: string; twelve: string };
  pianoMassive: PianoMassive;
  /** crediti al minuto del piano Twelve Data: 8 è il gratuito */
  creditiTwelve: number;
  preferita: 'auto' | 'massive' | 'twelve';
}

const ascoltatori = new Set<() => void>();
const avvisa = () => ascoltatori.forEach((f) => f());
export const seguiConsumo = (f: () => void) => { ascoltatori.add(f); return () => void ascoltatori.delete(f); };

export const limiti = { massive: new Limite('massive', 5, Infinity, avvisa), twelve: new Limite('twelve', 8, 800, avvisa) };
let fonti: Partial<Record<'massive' | 'twelve', Fonte & { chiudi(): void }>> = {};
let preferita: Impostazioni['preferita'] = 'auto';
/** Fonte che ha detto «non ce l'ho» per un simbolo: la prossima volta si va dall'altra. */
const scartate = new Set<string>();
let creditiTwelve = 8;

export function configura(i: Impostazioni) {
  fonti.massive?.chiudi();
  fonti.twelve?.chiudi();
  fonti = {};
  scartate.clear();
  preferita = i.preferita;
  creditiTwelve = i.creditiTwelve;
  limiti.massive.alMinuto = i.pianoMassive === 'basic' ? 5 : 100;
  limiti.twelve.alMinuto = i.creditiTwelve;
  limiti.twelve.alGiorno = i.creditiTwelve <= 8 ? 800 : Infinity;
  if (i.chiavi.massive) fonti.massive = creaMassive(i.chiavi.massive, i.pianoMassive, limiti.massive);
  if (i.chiavi.twelve) fonti.twelve = creaTwelve(i.chiavi.twelve, limiti.twelve);
}

/**
 * Una serie viene sempre da una fonte sola: due fonti rettificano gli split in modo diverso
 * e cucirle insieme inventerebbe dei gap. In automatico: Twelve Data per azioni, valute e
 * crypto (il suo piano gratuito arriva a oggi), Massive per futures e indici.
 */
export function fontePer(s: string): Fonte | null {
  if (classe(s) === 'esempio') return fonteEsempio;
  const ordine: ('massive' | 'twelve')[] = preferita === 'massive' ? ['massive', 'twelve'] : ['twelve', 'massive'];
  const buone = ordine.map((n) => fonti[n]).filter((f): f is Fonte & { chiudi(): void } => !!f?.supporta(s));
  return buone.find((f) => !scartate.has(`${f.nome}|${s}`)) ?? buone[0] ?? null;
}

interface Pagina { barre: Barra[]; salvata: number }
const VECCHIA = 30 * 86_400_000;
export const pagina = (f: Fonte, s: string, p: Periodo, t: number) => Math.floor(t / f.passo(s, p));
const chiavePagina = (f: Fonte, s: string, p: Periodo, i: number) => `${s}|${p}|${f.nome}|${i}`;

/** Quello che c'è già sul computer, subito e senza rete. */
export async function paginaLocale(f: Fonte, s: string, p: Periodo, i: number): Promise<Pagina | undefined> {
  if (f.nome === 'esempio') return undefined;
  return leggi<Pagina>('candele', chiavePagina(f, s, p, i)).catch(() => undefined);
}

/** Una pagina di storico: dal disco se è chiusa e recente, altrimenti dal fornitore. */
export async function scaricaPagina(f: Fonte, s: string, p: Periodo, i: number): Promise<Barra[]> {
  const passo = f.passo(s, p);
  // «chiusa» con due giorni di margine: i dati di ieri possono ancora arrivare
  const chiusa = (i + 1) * passo < Date.now() - 2 * 86_400_000;
  if (chiusa) {
    const c = await paginaLocale(f, s, p, i);
    if (c && c.salvata > Date.now() - VECCHIA) return c.barre;
  }
  try {
    const barre = await f.barre(s, p, i * passo, (i + 1) * passo);
    if (f.nome !== 'esempio') void scrivi('candele', chiavePagina(f, s, p, i), { barre, salvata: Date.now() } satisfies Pagina).catch(() => {});
    return barre;
  } catch (e) {
    if (e instanceof ErroreDati && (e.tipo === 'non-trovato' || e.tipo === 'piano')) scartate.add(`${f.nome}|${s}`);
    throw e;
  }
}

/** L'ultima candela aggiornata con un battito, o una nuova che comincia. Pura. */
export function avanza(ultima: Barra | undefined, b: Battito, p: Periodo): Barra | null {
  const d = DURATA[p];
  if (!ultima) return { timestamp: Math.floor(b.t / d) * d, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v };
  if (b.t < ultima.timestamp && !giornaliero(p)) return null;
  // le candele si contano dall'ultima: le orarie di borsa partono alle :30, non all'ora piena
  let salti = Math.floor((b.t - ultima.timestamp) / d);
  if (p === '1D') salti = Math.floor(b.t / d) - Math.floor(ultima.timestamp / d);
  if (salti < 0) return null;
  if (salti === 0) return { ...ultima, high: Math.max(ultima.high, b.h), low: Math.min(ultima.low, b.l), close: b.c, volume: ultima.volume + b.v };
  return { timestamp: ultima.timestamp + salti * d, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v };
}

/**
 * Il prezzo dal vivo. Se la connessione continua non c'è (piano o simbolo), con Twelve Data
 * si chiede l'ultimo minuto ogni tanto, e solo se restano crediti per l'utente.
 */
export function segui(s: string, cb: (b: Battito) => void, stato: (x: StatoVivo) => void, sondando = true): () => void {
  const f = fontePer(s);
  if (!f) { stato('fermo'); return () => {}; }
  let sondaggio: ReturnType<typeof setInterval> | undefined;
  const sonda = () => {
    if (!sondando || sondaggio || f.nome !== 'twelve') return;
    const giro = async () => {
      if (document.hidden || limiti.twelve.libere < 3) return;
      const ora = Date.now();
      const u = (await f.barre(s, '1m', ora - 15 * 60_000, ora).catch(() => [])).at(-1);
      if (u && sondaggio) { stato('ritardo'); cb({ t: u.timestamp, o: u.close, h: u.close, l: u.close, c: u.close, v: 0 }); }
    };
    sondaggio = setInterval(giro, creditiTwelve <= 8 ? 120_000 : 20_000);
  };
  const smetti = f.dalVivo(s, cb, (x) => {
    stato(x);
    if (x === 'fermo') sonda();
    else if (x === 'vivo' && sondaggio) { clearInterval(sondaggio); sondaggio = undefined; }
  });
  if (!smetti) stato('fermo');
  return () => { smetti?.(); clearInterval(sondaggio); sondaggio = undefined; };
}

export async function cerca(testo: string): Promise<Risultato[]> {
  const attive = [fonti.twelve, fonti.massive].filter((f) => !!f);
  const locali = await fonteEsempio.cerca(testo);
  for (const f of attive) {
    const r = await f!.cerca(testo).catch(() => []);
    if (r.length) return [...r, ...locali];
  }
  return locali;
}

export const haChiave = () => !!(fonti.massive || fonti.twelve);
export type { NomeFonte };

/** La chiusura di ieri, per la variazione nella lista. Dal disco se ha meno di sei ore. */
export async function chiusure(s: string): Promise<{ ultimo: number; prima: number } | null> {
  const f = fontePer(s);
  if (!f) return null;
  const i = pagina(f, s, '1D', Date.now());
  const c = await paginaLocale(f, s, '1D', i);
  const barre = c && c.salvata > Date.now() - 6 * 3_600_000 ? c.barre : await scaricaPagina(f, s, '1D', i).catch(() => []);
  return barre.length > 1 ? { ultimo: barre.at(-1)!.close, prima: barre.at(-2)!.close } : null;
}
