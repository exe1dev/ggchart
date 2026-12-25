import type { Classe } from './tipi';

/**
 * I simboli interni: AAPL (azioni), C:EURUSD (forex e metalli), X:BTCUSD (crypto),
 * F:ES o F:ESZ26 (futures), I:NDX (indici), DEMO:… (dati simulati).
 */
const VALUTE = new Set(['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'CAD', 'NZD', 'SEK', 'NOK', 'DKK', 'PLN', 'MXN', 'ZAR', 'SGD', 'HKD', 'TRY', 'CNH', 'HUF', 'CZK']);
const METALLI = new Set(['XAU', 'XAG', 'XPT', 'XPD']);
const QUOTE_CRYPTO = ['USDT', 'USDC', 'USD', 'EUR', 'BTC', 'ETH'];
export const FUTURES: Record<string, { nome: string; punto: number }> = {
  ES: { nome: 'E-mini S&P 500', punto: 50 }, MES: { nome: 'Micro S&P 500', punto: 5 },
  NQ: { nome: 'E-mini Nasdaq 100', punto: 20 }, MNQ: { nome: 'Micro Nasdaq 100', punto: 2 },
  YM: { nome: 'E-mini Dow', punto: 5 }, MYM: { nome: 'Micro Dow', punto: 0.5 },
  RTY: { nome: 'E-mini Russell 2000', punto: 50 }, M2K: { nome: 'Micro Russell 2000', punto: 5 },
  CL: { nome: 'Petrolio WTI', punto: 1000 }, MCL: { nome: 'Micro WTI', punto: 100 }, NG: { nome: 'Gas naturale', punto: 10000 },
  GC: { nome: 'Oro', punto: 100 }, MGC: { nome: 'Micro oro', punto: 10 }, SI: { nome: 'Argento', punto: 5000 }, HG: { nome: 'Rame', punto: 25000 },
};
/** nomi dei CFD più comuni → il simbolo che i fornitori hanno */
const ALIAS: Record<string, string> = {
  GOLD: 'C:XAUUSD', SILVER: 'C:XAGUSD', US30: 'I:DJI', DJ30: 'I:DJI', NAS100: 'I:NDX', US100: 'I:NDX', USTEC: 'I:NDX',
  SPX500: 'I:SPX', US500: 'I:SPX', SPX: 'I:SPX', NDX: 'I:NDX', DJI: 'I:DJI', VIX: 'I:VIX',
};

export function classe(s: string): Classe {
  if (s.startsWith('DEMO:')) return 'esempio';
  if (s.startsWith('C:')) return 'forex';
  if (s.startsWith('X:')) return 'crypto';
  if (s.startsWith('F:')) return 'futures';
  if (s.startsWith('I:')) return 'indici';
  return 'azioni';
}

function coppia(corpo: string): [string, string] {
  for (const q of QUOTE_CRYPTO) if (corpo.endsWith(q) && corpo.length > q.length) return [corpo.slice(0, -q.length), q];
  return [corpo.slice(0, -3), corpo.slice(-3)];
}

/** «C:EURUSD» → «EUR/USD»: quello che si legge sullo schermo e che vuole Twelve Data. */
export function leggibile(s: string): string {
  const c = classe(s);
  if (c === 'forex' || c === 'crypto') return coppia(s.slice(2)).join('/');
  return s.replace(/^(DEMO|F|I):/, '');
}

/** Quello che scrive l'utente, o che c'è in un CSV → simbolo interno. */
export function normalizza(testo: string, futures = false): string {
  let t = testo.trim().toUpperCase().replace(/\s+/g, '');
  if (/^(DEMO|[CXFI]):/.test(t)) return t;
  if (t.startsWith('/')) return `F:${t.slice(1)}`;
  // il suffisso del broker: EURUSD+, XAUUSD.r, US30.cash
  t = t.replace(/[+!#]+$/, '').replace(/[._-](CASH|SPOT|PRO|ECN|RAW|STD|R|M)$/, '');
  if (ALIAS[t]) return ALIAS[t];
  const m = t.match(/^([A-Z0-9]{2,3})([FGHJKMNQUVXZ])(\d{1,2})$/);
  if (m && FUTURES[m[1]]) return `F:${m[1]}${m[2]}${m[3].padStart(2, '2')}`;
  if (futures && FUTURES[t]) return `F:${t}`;
  const [b, q] = t.includes('/') || /^[A-Z]{3,5}-[A-Z]{3,4}$/.test(t) ? t.split(/[/-]/) : t.length >= 6 ? coppia(t) : ['', ''];
  if (b && q) {
    if ((VALUTE.has(b) || METALLI.has(b)) && VALUTE.has(q)) return `C:${b}${q}`;
    if (QUOTE_CRYPTO.includes(q) && /^[A-Z0-9]{2,6}$/.test(b)) return `X:${b}${q}`;
  }
  return t;
}

/** Quanto vale 1 di prezzo per 1 di quantità. Per il forex la quantità di un CSV è in lotti. */
export function valorePunto(s: string): number {
  const c = classe(s);
  if (c === 'futures') {
    const radice = s.slice(2).replace(/[FGHJKMNQUVXZ]\d{2}$/, '');
    return FUTURES[radice]?.punto ?? 1;
  }
  if (c === 'forex') return s.startsWith('C:XAU') ? 100 : s.startsWith('C:XAG') ? 5000 : 100_000;
  return 1;
}

export function decimali(s: string, prezzo: number): number {
  if (classe(s) === 'forex') return s.includes('JPY') || /X(AU|AG|PT|PD)/.test(s) ? 3 : 5;
  const p = Math.abs(prezzo);
  return p >= 1 || p === 0 ? 2 : p >= 0.01 ? 4 : 7;
}
