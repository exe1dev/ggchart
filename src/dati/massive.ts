import type { Limite } from './limite';
import { classe, FUTURES, leggibile } from './simboli';
import { DURATA, ErroreDati, GIORNO, type Barra, type Battito, type Classe, type Fonte, type Periodo, type StatoVivo } from './tipi';

const BASE = 'https://api.massive.com';
export type PianoMassive = 'basic' | 'ritardo' | 'realtime';
const GAMMA: Record<Periodo, [number, string]> = { '1m': [1, 'minute'], '5m': [5, 'minute'], '15m': [15, 'minute'], '30m': [30, 'minute'], '1h': [1, 'hour'], '4h': [4, 'hour'], '1D': [1, 'day'], '1W': [1, 'week'] };
const RISOLUZIONE: Record<Periodo, string> = { '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '1hour', '4h': '4hour', '1D': '1session', '1W': '1week' };

export function leggiAggregati(j: any): Barra[] {
  return (Array.isArray(j?.results) ? j.results : [])
    .map((r: any) => ({ timestamp: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v ?? 0 }))
    .sort((a: Barra, b: Barra) => a.timestamp - b.timestamp);
}

/** Mezzanotte di New York del giorno in cui cade `t`: i piani gratuiti si fermano lì. */
export function inizioGiornoNY(t: number): number {
  const ore = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', hourCycle: 'h23' }).format(t));
  const min = new Date(t).getUTCMinutes();
  return Math.floor(t / 60_000) * 60_000 - ore * 3_600_000 - min * 60_000;
}

const MESI = 'FGHJKMNQUVXZ';
const LIQUIDI: Record<string, string> = {
  ES: 'HMUZ', NQ: 'HMUZ', YM: 'HMUZ', RTY: 'HMUZ', MES: 'HMUZ', MNQ: 'HMUZ', MYM: 'HMUZ', M2K: 'HMUZ', GC: 'GJMQVZ', MGC: 'GJMQVZ', SI: 'HKNUZ', HG: 'HKNUZ',
};
interface Contratto { ticker: string; product_code: string; last_trade_date?: string }

/** Il contratto da mostrare: quello scritto (ESZ26) o il mese davanti, saltando chi scade a giorni. */
export function scegliContratto(lista: Contratto[], simbolo: string, giorno: string): string | null {
  const m = simbolo.match(/^([A-Z0-9]{2,3}?)([FGHJKMNQUVXZ])(\d{2})$/);
  const radice = m && FUTURES[m[1]] ? m[1] : simbolo;
  const validi = lista
    .filter((c) => c.product_code === radice && c.last_trade_date && c.ticker.startsWith(radice))
    .map((c) => {
      const x = c.ticker.slice(radice.length).match(/^([FGHJKMNQUVXZ])(\d{1,2})$/);
      return x && { t: c.ticker, mese: x[1], anno: x[2].slice(-1), annoLungo: x[2].length === 2 ? x[2] : null, fine: c.last_trade_date! };
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => a.fine.localeCompare(b.fine));
  if (m && radice === m[1]) {
    return validi.find((c) => c.mese === m[2] && (c.annoLungo ? c.annoLungo === m[3] : c.anno === m[3].slice(-1)))?.t ?? null;
  }
  const mesi = LIQUIDI[radice] ?? MESI;
  const limite = new Date(Date.parse(giorno) + (mesi === 'HMUZ' ? 8 : 5) * GIORNO).toISOString().slice(0, 10);
  return (validi.find((c) => mesi.includes(c.mese) && c.fine >= limite) ?? validi.find((c) => c.fine >= giorno))?.t ?? null;
}

const CANALE: Partial<Record<Classe, [string, string]>> = { azioni: ['stocks', 'AM'], crypto: ['crypto', 'XA'], forex: ['forex', 'CA'], indici: ['indices', 'AM'] };

/** Massive accetta una connessione per tipo di mercato: questa la condivide fra i grafici. */
class Presa {
  private ws: WebSocket | null = null;
  private pronta = false;
  private tentativi = 0;
  private ascolti = new Map<string, Set<{ cb: (b: Battito) => void; stato: (s: StatoVivo) => void }>>();
  constructor(private url: string, private canale: string, private chiave: string, private ritardo: boolean) {}

  ascolta(sim: string, cb: (b: Battito) => void, stato: (s: StatoVivo) => void) {
    const voce = { cb, stato };
    const g = this.ascolti.get(sim) ?? new Set();
    const nuovo = g.size === 0;
    g.add(voce);
    this.ascolti.set(sim, g);
    stato('collegamento');
    if (!this.ws) this.apri();
    else if (nuovo && this.pronta) this.manda('subscribe', sim);
    return () => {
      g.delete(voce);
      if (g.size) return;
      this.ascolti.delete(sim);
      if (this.pronta) this.manda('unsubscribe', sim);
      if (!this.ascolti.size) this.chiudi();
    };
  }
  private manda(action: string, sim: string) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ action, params: `${this.canale}.${sim}` }));
  }
  private apri() {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    this.pronta = false;
    let negato = false;
    ws.onmessage = (e) => {
      let lista: any[];
      try { lista = [JSON.parse(e.data)].flat(); } catch { return; }
      for (const m of lista) {
        if (m.ev === 'status') {
          if (m.status === 'connected') ws.send(JSON.stringify({ action: 'auth', params: this.chiave }));
          else if (m.status === 'auth_success') {
            this.pronta = true;
            this.tentativi = 0;
            this.ascolti.forEach((g, s) => { this.manda('subscribe', s); g.forEach((a) => a.stato(this.ritardo ? 'ritardo' : 'vivo')); });
          } else if (m.status === 'auth_failed') negato = true;
          continue;
        }
        const chi = String(m.sym ?? m.pair ?? '').replace('/', '-');
        this.ascolti.get(chi)?.forEach((a) => a.cb({ t: m.s, o: m.o, h: m.h, l: m.l, c: m.c, v: m.v ?? 0 }));
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.pronta = false;
      this.ascolti.forEach((g) => g.forEach((a) => a.stato('fermo')));
      if (this.ascolti.size && !negato) setTimeout(() => !this.ws && this.ascolti.size && this.apri(), Math.min(60_000, 2000 * 2 ** this.tentativi++));
    };
  }
  chiudi() {
    const ws = this.ws;
    this.ws = null;
    this.pronta = false;
    ws?.close();
  }
}

export function creaMassive(chiave: string, piano: PianoMassive, limite: Limite): Fonte & { chiudi(): void } {
  const prese = new Map<string, Presa>();
  const contratti = new Map<string, Promise<string>>();

  const chiama = async (url: string): Promise<any> => {
    try { await limite.turno(); } catch { throw new ErroreDati('Massive: chiamate finite per oggi.', 'limite'); }
    let r: Response;
    try {
      r = await fetch(`${url}${url.includes('?') ? '&' : '?'}apiKey=${encodeURIComponent(chiave)}`);
    } catch {
      throw new ErroreDati('Massive non risponde. Controlla la connessione.', 'rete');
    }
    const j: any = await r.json().catch(() => ({}));
    if (r.status === 401) throw new ErroreDati('Massive non accetta questa chiave. Controllala nelle impostazioni.', 'chiave');
    if (r.status === 403 || j.status === 'NOT_AUTHORIZED') throw new ErroreDati('Il tuo piano Massive non include questi dati.', 'piano');
    if (r.status === 429) throw new ErroreDati('Massive: troppe richieste, riprova fra un minuto.', 'limite');
    if (r.status === 404) throw new ErroreDati('Massive non ha questo simbolo.', 'non-trovato');
    if (!r.ok || j.status === 'ERROR') throw new ErroreDati(`Massive: ${j.error || j.message || `errore ${r.status}`}`);
    return j;
  };

  /** Tutte le pagine di una risposta: `next_url` c'è quando i dati non stanno in una sola. */
  const tutte = async (url: string): Promise<any[]> => {
    const out: any[] = [];
    let prossima: string | undefined = url;
    for (let i = 0; prossima && i < 6; i++) {
      // la chiave viaggia solo verso Massive, qualunque cosa dica la risposta
      if (new URL(prossima).origin !== BASE) break;
      const j: any = await chiama(prossima);
      out.push(...(j.results ?? []));
      prossima = j.next_url;
    }
    return out;
  };

  const contratto = (s: string, a: number) => {
    const giorno = new Date(Math.min(a, Date.now())).toISOString().slice(0, 10);
    // la chiave è il mese: lo stesso contratto vale per le pagine vicine
    const k = `${s}|${giorno.slice(0, 7)}`;
    let p = contratti.get(k);
    if (!p) {
      const radice = Object.keys(FUTURES).sort((x, y) => y.length - x.length).find((r) => s === r || new RegExp(`^${r}[${MESI}]\\d{2}$`).test(s)) ?? s;
      p = tutte(`${BASE}/futures/v1/contracts?product_code=${encodeURIComponent(radice)}&date=${giorno}&active=true&type=single&limit=1000`).then((l) => {
        const t = scegliContratto(l, s, giorno);
        if (!t) throw new ErroreDati(`Massive non ha il contratto ${s}.`, 'non-trovato');
        return t;
      });
      p.catch(() => contratti.delete(k));
      contratti.set(k, p);
    }
    return p;
  };

  return {
    nome: 'massive',
    supporta: (s) => classe(s) !== 'esempio',
    passo(s, p) {
      if (p === '1D') return 1825 * GIORNO;
      if (p === '1W') return 7300 * GIORNO;
      // il limite di 50.000 si conta in candele da un minuto, anche per le orarie
      const massimo = classe(s) === 'azioni' ? 70 * GIORNO : 34 * GIORNO;
      return Math.min(4800 * DURATA[p], massimo);
    },
    async barre(s, p, da, a) {
      const fine = piano === 'basic' && classe(s) !== 'futures' ? Math.min(a, inizioGiornoNY(Date.now())) : Math.min(a, Date.now() + GIORNO);
      if (fine <= da) return [];
      if (classe(s) === 'futures') {
        const t = await contratto(s.slice(2), a);
        const ns = (x: number) => `${x}000000`;
        const righe = await tutte(`${BASE}/futures/v1/aggs/${encodeURIComponent(t)}?resolution=${RISOLUZIONE[p]}&window_start.gte=${ns(da)}&window_start.lt=${ns(fine)}&limit=50000&sort=window_start.asc`);
        return righe
          .map((r) => ({ timestamp: p === '1D' && r.session_end_date ? Date.parse(`${r.session_end_date}T05:00:00Z`) : Math.round(r.window_start / 1e6), open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume ?? 0 }))
          .filter((b) => b.timestamp >= da && b.timestamp < a)
          .sort((x, y) => x.timestamp - y.timestamp);
      }
      const [n, tipo] = GAMMA[p];
      const righe = await tutte(`${BASE}/v2/aggs/ticker/${encodeURIComponent(s)}/range/${n}/${tipo}/${da}/${fine - 1}?adjusted=true&sort=asc&limit=50000`);
      return leggiAggregati({ results: righe }).filter((b) => b.timestamp >= da && b.timestamp < a);
    },
    async cerca(q) {
      const j = await chiama(`${BASE}/v3/reference/tickers?search=${encodeURIComponent(q)}&active=true&limit=12`);
      const classi: Record<string, Classe> = { stocks: 'azioni', otc: 'azioni', crypto: 'crypto', fx: 'forex', indices: 'indici' };
      return (j.results ?? []).map((r: any) => ({ simbolo: r.ticker, nome: r.name, classe: classi[r.market] ?? 'azioni', borsa: r.primary_exchange }));
    },
    dalVivo(s, cb, stato) {
      const c = CANALE[classe(s)];
      if (piano === 'basic' || !c) return null;
      // il ritardo di 15 minuti vale per le azioni; valute e crypto a pagamento sono in tempo reale
      const inRitardo = piano === 'ritardo' && c[0] === 'stocks';
      const url = `wss://${inRitardo ? 'delayed' : 'socket'}.massive.com/${c[0]}`;
      let presa = prese.get(url);
      if (!presa) prese.set(url, (presa = new Presa(url, c[1], chiave, inRitardo)));
      const nome = c[0] === 'stocks' || c[0] === 'indices' ? s : leggibile(s).replace('/', '-');
      return presa.ascolta(nome, cb, stato);
    },
    chiudi: () => prese.forEach((p) => p.chiudi()),
  };
}
