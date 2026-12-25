import { FUTURES, leggibile, normalizza } from './dati/simboli';
import { PERIODI, type Periodo, type Risultato } from './dati/tipi';
import { INDICATORI } from './grafico/indicatori';

/**
 * Una riga sola per fare tutto: «aapl», «aapl 5m», «5m», «ema 20», «avviso 184.5»,
 * «livello 180», «vai 24/12/2026», «replay», «dividi 4». Pura: decide cosa proporre.
 */
export type Azione =
  | { fai: 'apri'; simbolo: string; periodo?: Periodo }
  | { fai: 'periodo'; periodo: Periodo }
  | { fai: 'indicatore'; nome: string; parametri?: number[] }
  | { fai: 'strumento'; tipo: string }
  | { fai: 'avviso' | 'livello'; prezzo: number }
  | { fai: 'vai'; t: number }
  | { fai: 'dividi'; n: 1 | 2 | 4 }
  | { fai: 'tipo'; tipo: 'candle_solid' | 'candle_stroke' | 'ohlc' | 'area' }
  | { fai: 'scala'; scala: 'normal' | 'logarithm' | 'percentage' }
  | { fai: 'salva-spazio' | 'apri-spazio' | 'togli-spazio'; nome: string }
  | { fai: 'replay' | 'oggi' | 'foto' | 'impostazioni' | 'importa' | 'tema' | 'indicatori' | 'salva-copia' | 'aiuto' | 'ricarica' | 'copia-foto' | 'nascondi-disegni' | 'togli-disegni' };
export interface Proposta { titolo: string; nota?: string; azione: Azione; gruppo: string }

export const STRUMENTI: { tipo: string; titolo: string; tasto?: string; aiuto: string }[] = [
  { tipo: 'segment', titolo: 'Trendline', tasto: 'T', aiuto: 'Clicca due punti' },
  { tipo: 'rayLine', titolo: 'Semiretta', aiuto: 'Clicca due punti' },
  { tipo: 'horizontalStraightLine', titolo: 'Livello', tasto: 'H', aiuto: 'Clicca sul prezzo' },
  { tipo: 'verticalStraightLine', titolo: 'Linea verticale', tasto: 'V', aiuto: 'Clicca sul momento' },
  { tipo: 'parallelStraightLine', titolo: 'Canale', aiuto: 'Clicca tre punti' },
  { tipo: 'ggRettangolo', titolo: 'Zona', tasto: 'R', aiuto: 'Clicca due angoli' },
  { tipo: 'fibonacciLine', titolo: 'Fibonacci', tasto: 'F', aiuto: 'Clicca due punti' },
  { tipo: 'ggPosizione', titolo: 'Rischio e target', tasto: 'P', aiuto: 'Clicca entrata, stop e target' },
  { tipo: 'ggMisura', titolo: 'Misura', tasto: 'M', aiuto: 'Clicca partenza e arrivo' },
  { tipo: 'simpleAnnotation', titolo: 'Testo', aiuto: 'Clicca dove vuoi il testo' },
];

const ALTRI: { parole: string; titolo: string; azione: Azione }[] = [
  { parole: 'replay riavvolgi allenamento', titolo: 'Replay da un punto del passato', azione: { fai: 'replay' } },
  { parole: 'oggi adesso ultimo', titolo: 'Torna a oggi', azione: { fai: 'oggi' } },
  { parole: 'dividi 1 singolo', titolo: 'Un grafico', azione: { fai: 'dividi', n: 1 } },
  { parole: 'dividi 2 due', titolo: 'Due grafici', azione: { fai: 'dividi', n: 2 } },
  { parole: 'dividi 4 quattro', titolo: 'Quattro grafici', azione: { fai: 'dividi', n: 4 } },
  { parole: 'candele piene', titolo: 'Candele piene', azione: { fai: 'tipo', tipo: 'candle_solid' } },
  { parole: 'candele vuote', titolo: 'Candele vuote', azione: { fai: 'tipo', tipo: 'candle_stroke' } },
  { parole: 'barre ohlc', titolo: 'Barre', azione: { fai: 'tipo', tipo: 'ohlc' } },
  { parole: 'linea area', titolo: 'Linea con area', azione: { fai: 'tipo', tipo: 'area' } },
  { parole: 'scala normale lineare', titolo: 'Scala normale', azione: { fai: 'scala', scala: 'normal' } },
  { parole: 'scala logaritmica log', titolo: 'Scala logaritmica', azione: { fai: 'scala', scala: 'logarithm' } },
  { parole: 'scala percentuale percento', titolo: 'Scala in percentuale', azione: { fai: 'scala', scala: 'percentage' } },
  { parole: 'nascondi mostra disegni', titolo: 'Nascondi o mostra i disegni', azione: { fai: 'nascondi-disegni' } },
  { parole: 'cancella togli disegni tutti', titolo: 'Togli tutti i disegni di questo simbolo', azione: { fai: 'togli-disegni' } },
  { parole: 'copia immagine appunti', titolo: 'Copia il grafico negli appunti', azione: { fai: 'copia-foto' } },
  { parole: 'importa trade csv', titolo: 'Importa i tuoi trade', azione: { fai: 'importa' } },
  { parole: 'indicatori', titolo: 'Indicatori', azione: { fai: 'indicatori' } },
  { parole: 'foto immagine png screenshot', titolo: 'Salva il grafico come immagine', azione: { fai: 'foto' } },
  { parole: 'copia backup salva esporta', titolo: 'Salva una copia dei tuoi dati', azione: { fai: 'salva-copia' } },
  { parole: 'tema chiaro scuro', titolo: 'Cambia tema chiaro o scuro', azione: { fai: 'tema' } },
  { parole: 'ricarica dati', titolo: 'Scarica di nuovo le candele', azione: { fai: 'ricarica' } },
  { parole: 'impostazioni chiave dati conto fuso', titolo: 'Impostazioni e chiavi dati', azione: { fai: 'impostazioni' } },
  { parole: 'aiuto tasti scorciatoie', titolo: 'Tasti rapidi', azione: { fai: 'aiuto' } },
];

/** «5», «5m», «1h», «h4», «d» → il timeframe. */
export function leggiPeriodo(t: string): Periodo | null {
  const s = t.toLowerCase().replace(/^([hmdw])(\d+)$/, '$2$1');
  const m: Record<string, Periodo> = { d: '1D', '1d': '1D', w: '1W', '1w': '1W', h: '1h', '60': '1h', '240': '4h', '1': '1m', '5': '5m', '15': '15m', '30': '30m' };
  return m[s] ?? PERIODI.find((p) => p.toLowerCase() === s) ?? null;
}
const numero = (t: string) => { const n = Number(t.replace(',', '.')); return t && Number.isFinite(n) ? n : null; };

export function interpreta(testo: string, trovati: Risultato[], decimali = 2, spazi: string[] = []): Proposta[] {
  const t = testo.trim();
  const b = t.toLowerCase();
  if (!b) {
    return ALTRI.map((a) => ({ titolo: a.titolo, azione: a.azione, gruppo: 'Comandi' }));
  }
  const [capo, ...coda] = b.split(/\s+/);
  const out: Proposta[] = [];
  const p = leggiPeriodo(b);
  if (p) out.push({ titolo: `Timeframe ${p}`, azione: { fai: 'periodo', periodo: p }, gruppo: 'Timeframe' });

  const n = coda.length === 1 ? numero(coda[0]) : null;
  if (n != null && n > 0) {
    if ('avviso'.startsWith(capo) && capo.length > 1 || capo === 'alert') out.push({ titolo: `Avvisami a ${n.toFixed(Math.max(decimali, coda[0].split(/[.,]/)[1]?.length ?? 0))}`, azione: { fai: 'avviso', prezzo: n }, gruppo: 'Avvisi' });
    if ('livello'.startsWith(capo) && capo.length > 1) out.push({ titolo: `Metti un livello a ${coda[0]}`, azione: { fai: 'livello', prezzo: n }, gruppo: 'Disegni' });
  }
  if (capo === 'vai' && coda[0]) {
    const g = coda[0].match(/^(\d{4})-(\d\d?)-(\d\d?)$/) ?? coda[0].match(/^(\d\d?)[/.-](\d\d?)[/.-](\d{4})$/);
    if (g) {
      const [a, m, d] = g[1].length === 4 ? [+g[1], +g[2], +g[3]] : [+g[3], +g[2], +g[1]];
      const ist = Date.UTC(a, m - 1, d, 14, 30);
      if (m <= 12 && d <= 31 && ist < Date.now()) out.push({ titolo: `Vai al ${d}/${m}/${a}`, azione: { fai: 'vai', t: ist }, gruppo: 'Tempo' });
    }
  }

  // «salva spazio mattina» tiene da parte la disposizione; poi basta scriverne il nome
  const ms = t.match(/^salva(?:\s+spazio)?\s+(.{1,30})$/i);
  if (ms && ms[1].toLowerCase() !== 'spazio' && !/^cop/i.test(ms[1])) out.push({ titolo: `Salva questo spazio come «${ms[1].trim()}»`, azione: { fai: 'salva-spazio', nome: ms[1].trim() }, gruppo: 'Spazi' });
  for (const n of spazi) if (n.toLowerCase().includes(b) || b.startsWith('spaz')) out.push({ titolo: `Apri lo spazio «${n}»`, azione: { fai: 'apri-spazio', nome: n }, gruppo: 'Spazi' });

  const param = coda.map(numero);
  const conNumeri = coda.length > 0 && param.every((x) => x != null && x > 0);
  for (const i of INDICATORI) {
    if (!i.parole.split(' ').some((w) => w.startsWith(capo)) && !i.titolo.toLowerCase().includes(b)) continue;
    if (coda.length && !conNumeri && !i.titolo.toLowerCase().includes(b)) continue;
    const parametri = conNumeri ? i.parametri.map((d, k) => param[k] ?? d) : i.parametri;
    out.push({ titolo: `${i.titolo}${parametri.length ? ` ${parametri.join(', ')}` : ''}`, nota: i.nome, azione: { fai: 'indicatore', nome: i.nome, parametri }, gruppo: 'Indicatori' });
  }

  // «aapl 5m»: l'ultima parola può essere il timeframe
  const per = coda.length ? leggiPeriodo(coda.at(-1)!) : null;
  const sim = (per ? t.split(/\s+/).slice(0, -1).join('') : t).toUpperCase();
  const visti = new Set<string>();
  const apri = (simbolo: string, nota?: string) => {
    if (visti.has(simbolo)) return;
    visti.add(simbolo);
    out.push({ titolo: `${leggibile(simbolo)}${per ? ` · ${per}` : ''}`, nota, azione: { fai: 'apri', simbolo, ...(per ? { periodo: per } : {}) }, gruppo: 'Simboli' });
  };
  trovati.forEach((r) => apri(r.simbolo, [r.nome, r.borsa].filter(Boolean).join(' · ')));
  for (const [k, f] of Object.entries(FUTURES)) if (k.startsWith(sim) || f.nome.toLowerCase().includes(b)) apri(`F:${k}`, `${f.nome} · future`);
  if (/^[A-Z][A-Z0-9.\-/:]{0,11}$/.test(sim) && !p) apri(normalizza(sim), 'Apri così com\'è scritto');

  for (const s of STRUMENTI) if (s.titolo.toLowerCase().includes(b)) out.push({ titolo: s.titolo, nota: s.aiuto, azione: { fai: 'strumento', tipo: s.tipo }, gruppo: 'Disegni' });
  for (const a of ALTRI) if (a.parole.split(' ').some((w) => w.startsWith(capo)) && (!coda.length || coda.every((c) => a.parole.split(' ').some((w) => w.startsWith(c)))) || a.titolo.toLowerCase().includes(b)) out.push({ titolo: a.titolo, azione: a.azione, gruppo: 'Comandi' });
  return out.slice(0, 14);
}
