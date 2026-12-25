import { DURATA, type Barra, type Fonte, type Periodo } from './tipi';

/**
 * Dati simulati per provare l'app senza chiave. Il prezzo è una funzione del tempo:
 * tutti i timeframe raccontano la stessa storia. Sullo schermo è sempre dichiarato.
 */
export const ESEMPI = [
  { simbolo: 'DEMO:ALFA', nome: 'Titolo simulato A', base: 184 },
  { simbolo: 'DEMO:BETA', nome: 'Titolo simulato B', base: 42 },
  { simbolo: 'DEMO:GAMMA', nome: 'Titolo simulato C', base: 1.12 },
];

function caso(n: number, seme: number): number {
  let x = Math.imul((n | 0) ^ Math.imul(Math.floor(n / 4294967296) + seme, 0x9e3779b1), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
function onda(t: number, passo: number, seme: number): number {
  const x = t / passo;
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return (caso(i, seme) * (1 - s) + caso(i + 1, seme) * s) * 2 - 1;
}
const OTTAVE: [number, number][] = [[180, 0.16], [45, 0.09], [12, 0.05], [3, 0.026], [0.8, 0.012], [0.2, 0.0055], [0.05, 0.0028], [0.012, 0.0014], [0.003, 0.0007], [0.0007, 0.00035]];

export function prezzoEsempio(simbolo: string, t: number): number {
  const e = ESEMPI.find((x) => x.simbolo === simbolo) ?? ESEMPI[0];
  const seme = ESEMPI.indexOf(e) * 101 + 7;
  let y = 0;
  OTTAVE.forEach(([giorni, forza], k) => (y += onda(t, giorni * 86_400_000, seme + k * 13) * forza));
  return e.base * Math.exp(y);
}

function barra(simbolo: string, t: number, d: number, fino: number): Barra {
  const fine = Math.min(t + d, fino);
  const n = 24;
  const open = prezzoEsempio(simbolo, t);
  const close = prezzoEsempio(simbolo, fine);
  let high = Math.max(open, close);
  let low = Math.min(open, close);
  for (let i = 1; i < n; i++) {
    const p = prezzoEsempio(simbolo, t + ((fine - t) * i) / n);
    if (p > high) high = p;
    if (p < low) low = p;
  }
  const ampiezza = (high - low) / open;
  const volume = Math.round((d / 60_000) * 900 * (0.5 + caso(t / 60_000, 3)) * (1 + ampiezza * 60 * Math.sqrt(86_400_000 / d) * 0.05));
  return { timestamp: t, open, high, low, close, volume };
}

export const fonteEsempio: Fonte = {
  nome: 'esempio',
  supporta: (s) => s.startsWith('DEMO:'),
  passo: (_s, p: Periodo) => DURATA[p] * 1000,
  async barre(s, p, da, a) {
    const d = DURATA[p];
    // le settimane partono di lunedì, come nei dati veri (l'epoca era un giovedì)
    const scarto = p === '1W' ? 4 * 86_400_000 : 0;
    const ora = Date.now();
    const out: Barra[] = [];
    for (let t = Math.ceil((da - scarto) / d) * d + scarto; t < Math.min(a, ora); t += d) out.push(barra(s, t, d, ora));
    return out;
  },
  async cerca(q) {
    const t = q.toUpperCase();
    return ESEMPI.filter((e) => e.simbolo.includes(t) || e.nome.toUpperCase().includes(t)).map((e) => ({ simbolo: e.simbolo, nome: e.nome, classe: 'esempio' as const }));
  },
  dalVivo(s, cb, stato) {
    stato('vivo');
    const id = setInterval(() => {
      const t = Date.now();
      const p = prezzoEsempio(s, t);
      cb({ t, o: p, h: p, l: p, c: p, v: 15 });
    }, 1000);
    return () => clearInterval(id);
  },
};
