import type { Limite } from './limite';
import { classe, leggibile } from './simboli';
import { DURATA, ErroreDati, GIORNO, ORA, type Barra, type Battito, type Classe, type Fonte, type Periodo, type StatoVivo } from './tipi';

const BASE = 'https://api.twelvedata.com';
const INTERVALLO: Record<Periodo, string> = { '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '1h', '4h': '4h', '1D': '1day', '1W': '1week' };

/** «2026-12-24 15:30:00» in UTC; le giornaliere arrivano senza ora e si ancorano alle 05:00 UTC. */
export function istante(d: string): number {
  const [g, o] = d.split(' ');
  return Date.parse(`${g}T${o ?? '05:00:00'}Z`);
}
const testoUtc = (t: number) => new Date(t).toISOString().slice(0, 19).replace('T', ' ');

export function leggiSerie(json: any): Barra[] {
  if (json?.status === 'error' || (json?.code && json.code >= 400)) {
    const m = String(json.message ?? '');
    if (json.code === 400 && /no data is available/i.test(m)) return [];
    if (json.code === 401) throw new ErroreDati('Twelve Data non accetta questa chiave. Controllala nelle impostazioni.', 'chiave');
    if (json.code === 429) throw new ErroreDati('Twelve Data: crediti finiti per ora.', 'limite');
    if (json.code === 403 || /plan|upgrade/i.test(m)) throw new ErroreDati('Questo simbolo non è nel tuo piano Twelve Data.', 'piano');
    if (json.code === 404 || /symbol/i.test(m)) throw new ErroreDati('Twelve Data non ha questo simbolo.', 'non-trovato');
    throw new ErroreDati(`Twelve Data: ${m || 'errore'}`);
  }
  const v: any[] = Array.isArray(json?.values) ? json.values : [];
  return v
    .map((x) => ({ timestamp: istante(String(x.datetime)), open: +x.open, high: +x.high, low: +x.low, close: +x.close, volume: +(x.volume ?? 0) || 0 }))
    .filter((b) => Number.isFinite(b.timestamp) && Number.isFinite(b.close))
    .sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * Il giornaliero forex del fornitore ha chiusure sbagliate negli anni passati: si costruisce dalle orarie. La domenica sera sta nel lunedì.
 */
export function giornaliereDaOrarie(ore: Barra[]): Barra[] {
  const giorni = new Map<number, Barra>();
  for (const b of ore) {
    const d = new Date(b.timestamp);
    let g = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 5);
    if (d.getUTCDay() === 0) g += GIORNO;
    const c = giorni.get(g);
    if (!c) giorni.set(g, { ...b, timestamp: g });
    else {
      c.high = Math.max(c.high, b.high);
      c.low = Math.min(c.low, b.low);
      c.close = b.close;
      c.volume += b.volume;
    }
  }
  return [...giorni.values()].sort((a, b) => a.timestamp - b.timestamp);
}

/** Una sola connessione per tutti i grafici: i simboli si aggiungono e si tolgono. */
class Presa {
  private ws: WebSocket | null = null;
  private ascolti = new Map<string, Set<{ cb: (b: Battito) => void; stato: (s: StatoVivo) => void }>>();
  private tentativi = 0;
  private battito: ReturnType<typeof setInterval> | undefined;
  constructor(private chiave: string) {}

  ascolta(simbolo: string, cb: (b: Battito) => void, stato: (s: StatoVivo) => void) {
    const voce = { cb, stato };
    const gruppo = this.ascolti.get(simbolo) ?? new Set();
    const nuovo = gruppo.size === 0;
    gruppo.add(voce);
    this.ascolti.set(simbolo, gruppo);
    stato('collegamento');
    if (!this.ws) this.apri();
    else if (nuovo) this.manda('subscribe', simbolo);
    return () => {
      gruppo.delete(voce);
      if (gruppo.size) return;
      this.ascolti.delete(simbolo);
      this.manda('unsubscribe', simbolo);
      if (this.ascolti.size === 0) this.chiudi();
    };
  }

  private manda(action: string, simboli: string) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ action, params: { symbols: simboli } }));
  }

  private apri() {
    const ws = new WebSocket(`wss://ws.twelvedata.com/v1/quotes/price?apikey=${encodeURIComponent(this.chiave)}`);
    this.ws = ws;
    ws.onopen = () => {
      this.tentativi = 0;
      if (this.ascolti.size) this.manda('subscribe', [...this.ascolti.keys()].join(','));
      this.battito = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('{"action":"heartbeat"}'), 10_000);
    };
    ws.onmessage = (e) => {
      let m: any;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.event === 'price') {
        const p = +m.price;
        const t = +m.timestamp * 1000;
        if (!Number.isFinite(p) || !Number.isFinite(t)) return;
        this.ascolti.get(m.symbol)?.forEach((a) => { a.stato('vivo'); a.cb({ t, o: p, h: p, l: p, c: p, v: 0 }); });
      } else if (m.event === 'subscribe-status') {
        for (const f of m.fails ?? []) this.ascolti.get(f.symbol)?.forEach((a) => a.stato('fermo'));
      }
    };
    ws.onclose = () => {
      clearInterval(this.battito);
      if (this.ws !== ws) return;
      this.ws = null;
      if (!this.ascolti.size) return;
      this.ascolti.forEach((g) => g.forEach((a) => a.stato('fermo')));
      // riprova sempre più di rado: 2, 4, 8… fino a 60 secondi
      setTimeout(() => !this.ws && this.ascolti.size && this.apri(), Math.min(60_000, 2000 * 2 ** this.tentativi++));
    };
  }

  chiudi() {
    const ws = this.ws;
    this.ws = null;
    clearInterval(this.battito);
    ws?.close();
  }
}

const CLASSI: Record<string, Classe> = { 'Digital Currency': 'crypto', 'Physical Currency': 'forex' };

export function creaTwelve(chiave: string, limite: Limite): Fonte & { chiudi(): void } {
  const presa = new Presa(chiave);
  const chiama = async (percorso: string, q: Record<string, string>) => {
    try { await limite.turno(); } catch { throw new ErroreDati('Twelve Data: hai finito i crediti di oggi.', 'limite'); }
    try {
      const r = await fetch(`${BASE}/${percorso}?${new URLSearchParams({ ...q, apikey: chiave })}`);
      return await r.json();
    } catch {
      throw new ErroreDati('Twelve Data non risponde. Controlla la connessione.', 'rete');
    }
  };
  const serie = async (s: string, intervallo: string, da: number, a: number) =>
    leggiSerie(await chiama('time_series', {
      symbol: leggibile(s), interval: intervallo, start_date: testoUtc(da), end_date: testoUtc(a - 1000), timezone: 'UTC', order: 'asc', outputsize: '5000',
    }));

  return {
    nome: 'twelve',
    // futures no; gli indici USA non sono nei suoi piani individuali e la sigla nuda è un altro titolo
    supporta: (s) => ['azioni', 'forex', 'crypto'].includes(classe(s)),
    passo(s, p) {
      if (p === '1D') return classe(s) === 'forex' ? 200 * GIORNO : 3650 * GIORNO;
      if (p === '1W') return 10_950 * GIORNO;
      return Math.min(4800 * DURATA[p], 730 * GIORNO);
    },
    async barre(s, p, da, a) {
      if (classe(s) === 'forex' && p === '1D') {
        // un'ora di margine per lato non basta: si parte dalla domenica prima
        const g = giornaliereDaOrarie(await serie(s, '1h', da - ORA * 8, a));
        return g.filter((b) => b.timestamp >= da && b.timestamp < a);
      }
      return (await serie(s, INTERVALLO[p], da, a)).filter((b) => b.timestamp >= da && b.timestamp < a);
    },
    async cerca(q) {
      const j = await chiama('symbol_search', { symbol: q, outputsize: '12' });
      const righe: any[] = Array.isArray(j?.data) ? j.data : [];
      return righe.map((r) => {
        const c = CLASSI[r.instrument_type] ?? 'azioni';
        const [b, k] = String(r.symbol).split('/');
        return { simbolo: k ? `${c === 'crypto' ? 'X' : 'C'}:${b}${k}` : r.symbol, nome: r.instrument_name || (r.currency_base ?? ''), classe: c, borsa: r.exchange };
      });
    },
    dalVivo: (s, cb, stato) => presa.ascolta(leggibile(s), cb, stato),
    chiudi: () => presa.chiudi(),
  };
}
