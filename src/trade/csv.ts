import { normalizza, FUTURES } from '../dati/simboli';
import { decimaleDaCelle, numeroLocale } from './numeri-file';
import type { Trade } from './trade';

/** Righe e celle di un CSV, con virgolette e a capo dentro le celle. */
export function righe(testo: string): string[][] {
  const t = testo.replace(/^\uFEFF/, '');
  const prima = t.split(/\r?\n/, 1)[0];
  const sep = [';', '\t', ','].map((s) => [s, prima.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const out: string[][] = [];
  let riga: string[] = [], cella = '', dentro = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (dentro) {
      if (c === '"' && t[i + 1] === '"') { cella += '"'; i++; }
      else if (c === '"') dentro = false;
      else cella += c;
    } else if (c === '"') dentro = true;
    else if (c === sep) { riga.push(cella); cella = ''; }
    else if (c === '\n') { riga.push(cella); out.push(riga); riga = []; cella = ''; }
    else if (c !== '\r') cella += c;
  }
  if (cella || riga.length) { riga.push(cella); out.push(riga); }
  return out.filter((r) => r.some((x) => x.trim()));
}

/** Un'ora scritta in un fuso → l'istante vero, ora legale compresa. */
export function istanteIn(fuso: string, a: number, m: number, g: number, h = 0, mi = 0, s = 0): number {
  const voluto = Date.UTC(a, m - 1, g, h, mi, s);
  const f = new Intl.DateTimeFormat('en-US', { timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const scarto = (t: number) => {
    const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, +x.value]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t;
  };
  const primo = voluto - scarto(voluto);
  return voluto - scarto(primo);
}

/** Data (e ora, se c'è): 2026-12-24, 24/12/2026, 2026.12.24 15:30, ISO con fuso. */
export function leggiData(testo: string, fuso: string, ora = '', meseprima = false): { t: number; conOra: boolean } | null {
  const s = testo.trim();
  if (/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:?\d\d)$/.test(s)) {
    const t = Date.parse(s);
    return Number.isFinite(t) ? { t, conOra: true } : null;
  }
  let a: number, m: number, g: number;
  const iso = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  const eu = s.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})/);
  if (iso) [a, m, g] = [+iso[1], +iso[2], +iso[3]];
  else if (eu) [a, m, g] = meseprima ? [+eu[3], +eu[1], +eu[2]] : [+eu[3], +eu[2], +eu[1]];
  else return null;
  if (m < 1 || m > 12 || g < 1 || g > 31) return null;
  const o = (ora.trim() || s.slice((iso ?? eu)![0].length)).match(/(\d{1,2}):(\d\d)(?::(\d\d))?\s*(AM|PM)?/i);
  if (!o) return { t: istanteIn(fuso, a, m, g, 12), conOra: false };
  let h = +o[1];
  if (o[4]) h = (h % 12) + (/pm/i.test(o[4]) ? 12 : 0);
  return { t: istanteIn(fuso, a, m, g, h, +o[2], +(o[3] ?? 0)), conOra: true };
}

const NOMI: Record<string, string[]> = {
  data: ['data', 'date', 'data_uscita', 'close_date', 'exit_date'],
  ora: ['ora'],
  ticker: ['ticker', 'simbolo', 'symbol', 'instrument', 'strumento'],
  lato: ['direzione', 'direction', 'side', 'type', 'tipo', 'lato'],
  quantita: ['quantita', 'quantity', 'qty', 'size', 'shares', 'volume', 'lots', 'lotti'],
  pIn: ['prezzo_entrata', 'entry_price', 'entry', 'open_price', 'avg_entry_price'],
  pOut: ['prezzo_uscita', 'exit_price', 'exit', 'close_price', 'avg_exit_price'],
  commissioni: ['commissione', 'commissioni', 'commission', 'commissions', 'fee', 'fees'],
  swap: ['swap', 'swaps', 'rollover'],
  pnl: ['p&l', 'pnl', 'p&l_netto', 'pnl_netto', 'net_pnl'],
  dataIn: ['data_entrata', 'giorno_entrata', 'entry_date', 'open_date', 'data_apertura'],
  oraIn: ['ora_entrata', 'entry_time', 'open_time', 'ora_apertura'],
  oraOut: ['ora_uscita', 'exit_time', 'close_time', 'ora_chiusura'],
  stop: ['stop_loss', 'stop', 'sl', 's/l'],
  target: ['take_profit', 'target', 'tp', 't/p'],
  strategia: ['strategia', 'strategy', 'setup', 'playbook'],
  nota: ['note', 'notes', 'nota', 'commento', 'comment'],
};

export interface EsitoCsv { trade: Trade[]; scartate: { riga: number; motivo: string }[]; senzaOra: number; dateAmbigue: boolean }

/**
 * Il CSV di GG Tracker («Porta via i tuoi dati» e l'export dei Report) e i file con
 * colonne dai nomi comuni. In quello di GG Tracker «Data» è il giorno dell'uscita e
 * «Data Entrata» c'è solo se è un altro giorno.
 */
export function leggiCsv(testo: string, fuso: string): EsitoCsv {
  const tutte = righe(testo);
  if (tutte.length < 2) throw new Error('Il file non ha righe da leggere.');
  const testa = tutte[0].map((h) => h.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_'));
  const col = Object.fromEntries(Object.entries(NOMI).map(([k, v]) => [k, testa.findIndex((h) => v.includes(h))])) as Record<string, number>;
  const mancano = [['ticker', 'simbolo'], ['lato', 'direzione'], ['pIn', 'prezzo di entrata']].filter(([k]) => col[k] < 0).map(([, n]) => n);
  if (col.data < 0 && col.dataIn < 0 && !(col.oraIn >= 0)) mancano.push('data');
  if (mancano.length) throw new Error(`Nel file non trovo: ${mancano.join(', ')}.`);

  const corpo = tutte.slice(1);
  const dec = testa.map((_, i) => decimaleDaCelle(corpo.map((r) => r[i])));
  // 12/24/2026 può essere solo mese/giorno: se un secondo numero supera 12, vale per tutto il file
  const date = corpo.flatMap((r) => [r[col.data], r[col.dataIn], r[col.oraIn], r[col.oraOut]]).map((d) => d?.trim().match(/^(\d{1,2})[-./](\d{1,2})[-./]\d{4}/)).filter((m) => !!m);
  const meseprima = date.some((m) => +m![2] > 12);
  const dateAmbigue = date.length > 0 && !meseprima && !date.some((m) => +m![1] > 12);

  const trade: Trade[] = [];
  const scartate: EsitoCsv['scartate'] = [];
  let senzaOra = 0;
  corpo.forEach((r, i) => {
    const c = (k: string) => (col[k] >= 0 ? (r[col[k]] ?? '').trim() : '');
    const num = (k: string) => (col[k] < 0 ? null : numeroLocale(r[col[k]], dec[col[k]]) ?? null);
    const via = (motivo: string) => void scartate.push({ riga: i + 2, motivo });
    const ticker = c('ticker').replace(/^'/, '');
    if (!ticker) return via('manca il simbolo');
    const l = c('lato').toLowerCase();
    const lato = /^(long|buy|b|compra|acquisto)/.test(l) ? 'long' : /^(short|sell|s|ss|vend)/.test(l) ? 'short' : null;
    if (!lato) return via(`direzione non riconosciuta: «${c('lato')}»`);
    const pIn = num('pIn');
    if (!pIn || pIn <= 0) return via('manca il prezzo di entrata');
    // l'ora può stare nella colonna dell'ora o insieme alla data (open_time «2026.12.24 15:30»)
    const intera = (k: string) => /\d{4}/.test(c(k));
    const inizio = intera('oraIn') ? leggiData(c('oraIn'), fuso, '', meseprima) : leggiData(c('dataIn') || c('data'), fuso, c('oraIn') || c('ora'), meseprima);
    const fine = intera('oraOut') ? leggiData(c('oraOut'), fuso, '', meseprima) : leggiData(c('data') || c('dataIn'), fuso, c('oraOut'), meseprima);
    if (!inizio) return via(`data non riconosciuta: «${c('dataIn') || c('data')}»`);
    const pOut = num('pOut');
    const chiuso = !!pOut && pOut > 0;
    const senza = !inizio.conOra || (chiuso && !fine?.conOra);
    if (senza) senzaOra++;
    const positivo = (k: string) => { const v = num(k); return v && v > 0 ? v : undefined; };
    const nudo = ticker.toUpperCase();
    trade.push({
      id: crypto.randomUUID(),
      simbolo: normalizza(ticker, !!FUTURES[nudo]),
      lato,
      quantita: Math.abs(num('quantita') ?? 0),
      entrata: { t: inizio.t, p: pIn },
      uscita: chiuso ? { t: Math.max(inizio.t, fine?.t ?? inizio.t), p: pOut } : undefined,
      stop: positivo('stop'),
      target: positivo('target'),
      commissioni: Math.abs(num('commissioni') ?? 0) - (num('swap') ?? 0),
      pnlFile: chiuso ? num('pnl') ?? undefined : undefined,
      strategia: c('strategia') || undefined,
      nota: c('nota') || undefined,
      origine: 'file',
      senzaOra: senza || undefined,
    });
  });
  return { trade, scartate, senzaOra, dateAmbigue };
}

/** Lo stesso trade già importato: rileggere il file aggiornato non fa doppioni. */
export const impronta = (t: Trade) => [t.simbolo, t.lato, t.quantita, t.entrata.t, t.entrata.p, t.uscita?.t ?? '', t.uscita?.p ?? ''].join('|');
