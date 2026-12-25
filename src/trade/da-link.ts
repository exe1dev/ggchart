import { normalizza } from '../dati/simboli';
import type { Trade } from './trade';

/**
 * Un trade passato da fuori, dal registro costruito con la skill o da qualunque pagina:
 * #trade?simbolo=AAPL&lato=long&quantita=10&entrata=230.5&entrataOra=2026-12-23T15:30:00Z&stop=228&target=236&uscita=234&uscitaOra=2026-12-23T18:00:00Z
 */
export function tradeDaLink(indirizzo: string): Omit<Trade, 'id'> {
  const q = new URLSearchParams(indirizzo.replace(/^[^?]*\?/, ''));
  const numero = (k: string) => {
    const v = q.get(k);
    if (!v) return undefined;
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) throw new Error(`«${k}» non è un numero valido.`);
    return n;
  };
  const quando = (k: string) => {
    const v = q.get(k);
    if (!v) return undefined;
    // senza fuso lo stesso trade finirebbe su candele diverse da un computer all'altro
    const t = /(Z|[+-]\d\d:\d\d)$/.test(v) ? Date.parse(v) : NaN;
    if (!Number.isFinite(t)) throw new Error(`«${k}» deve avere data, ora e fuso, per esempio 2026-12-23T15:30:00Z.`);
    return t;
  };
  const simbolo = q.get('simbolo')?.trim();
  const lato = q.get('lato');
  const [p, t, pu, tu] = [numero('entrata'), quando('entrataOra'), numero('uscita'), quando('uscitaOra')];
  if (!simbolo || simbolo.length > 40) throw new Error('Manca il simbolo.');
  if (lato !== 'long' && lato !== 'short') throw new Error('«lato» deve essere long o short.');
  if (p == null || t == null) throw new Error('Servono prezzo e ora di entrata.');
  if ((pu == null) !== (tu == null)) throw new Error('Per l\'uscita servono sia il prezzo sia l\'ora.');
  if (tu != null && tu < t) throw new Error('L\'uscita viene prima dell\'entrata.');
  return {
    simbolo: normalizza(simbolo), lato, quantita: numero('quantita') ?? 1, entrata: { t, p }, ...(pu != null && tu != null ? { uscita: { t: tu, p: pu } } : {}),
    stop: numero('stop'), target: numero('target'), commissioni: numero('commissioni') ?? 0,
    strategia: q.get('strategia')?.slice(0, 80) || undefined, nota: q.get('nota')?.slice(0, 2000) || undefined, origine: 'mano',
  };
}
