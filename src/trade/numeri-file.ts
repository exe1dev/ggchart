/**
 * NUMERI DAI FILE (3 ott 2026) — una regola sola per CSV di casa, report
 * MT4/MT5 e CSV FTMO.
 *
 * Il problema: «5.000,25» (Excel italiano), «5,000.25» (americano),
 * «1.13762» (prezzo forex) e «38.500» (indice, migliaia all'italiana) usano
 * gli stessi due segni con significati opposti. Prima si sostituiva la prima
 * virgola con un punto e si chiamava parseFloat: «5.000,25» diventava 5.
 *
 * Regole, dalla più sicura alla più debole:
 *   1. ci sono SIA punto SIA virgola → l'ultimo dei due è il decimale,
 *      l'altro separa le migliaia («1.234,56», «-1,234.56»);
 *   2. lo stesso segno compare PIÙ volte → sono migliaia, ma solo se i gruppi
 *      sono da 3 cifre («1.234.567»); altrimenti non è un numero;
 *   3. un segno solo, una volta → è il DECIMALE («1.13762», «1234,56»,
 *      «0,5»), salvo quando il contesto della colonna dice che il decimale è
 *      l'ALTRO segno e i gruppi sono da 3 cifre: allora sono migliaia
 *      («38.500» in una colonna dove altrove c'è «38.600,0»).
 * Il contesto (`decimale`) si ricava dalle celle della stessa colonna con
 * `decimaleDaCelle`: conta solo l'evidenza non ambigua (rapporto 1-2 sopra,
 * o un segno seguito da un numero di cifre diverso da 3).
 *
 * Casi che restano ambigui senza contesto: «1,234» e «1.234» valgono 1,234
 * (decimale), come prima del 3 ott: per un prezzo forex o JPY è giusto.
 */

export type SegnoDecimale = ',' | '.';

/** Toglie spazi (anche non separabili e sottili) e apostrofi delle migliaia svizzere. */
function pulisci(s: string): string {
  return s.replace(/[\s   '’]/g, '');
}

/** Evidenza sul segno decimale data da UNA cella; undefined se ambigua o non numerica. */
export function evidenzaDecimale(cella: string | undefined): SegnoDecimale | undefined {
  if (cella == null) return undefined;
  const t = pulisci(String(cella)).replace(/^[+-]/, '');
  if (!/^\d[\d.,]*\d$|^\d$/.test(t)) return undefined;
  const punto = t.lastIndexOf('.');
  const virgola = t.lastIndexOf(',');
  if (punto >= 0 && virgola >= 0) return punto > virgola ? '.' : ',';
  const segno = punto >= 0 ? '.' : virgola >= 0 ? ',' : null;
  if (!segno) return undefined;
  const pezzi = t.split(segno);
  if (pezzi.length !== 2) return undefined; // «1.234.567»: migliaia, non dice il decimale
  return pezzi[1].length === 3 ? undefined : segno;
}

/**
 * Il segno decimale di un insieme di celle (una colonna): quello di cui c'è
 * evidenza, se l'evidenza è concorde; undefined se manca o è contraddittoria.
 */
export function decimaleDaCelle(celle: (string | undefined)[]): SegnoDecimale | undefined {
  let virgola = 0;
  let punto = 0;
  for (const c of celle) {
    const e = evidenzaDecimale(c);
    if (e === ',') virgola++;
    else if (e === '.') punto++;
  }
  if (virgola > 0 && punto === 0) return ',';
  if (punto > 0 && virgola === 0) return '.';
  return undefined;
}

/** Per ogni colonna di una tabella (esclusa l'intestazione) il suo segno decimale; ripiego: quello del file intero. */
export function decimaliPerColonna(righeDati: string[][]): (SegnoDecimale | undefined)[] {
  const nColonne = righeDati.reduce((m, r) => Math.max(m, r.length), 0);
  const delFile = decimaleDaCelle(righeDati.flat());
  return Array.from({ length: nColonne }, (_, i) => decimaleDaCelle(righeDati.map((r) => r[i])) ?? delFile);
}

/**
 * Testo → numero secondo le regole sopra; null se non è un numero.
 * Accetta segno davanti e parentesi contabili «(12,50)» = −12,5.
 */
export function numeroLocale(s: string | undefined | null, decimale?: SegnoDecimale): number | null {
  if (s == null) return null;
  let t = pulisci(String(s));
  if (!t) return null;
  let negativo = false;
  const par = /^\((.*)\)$/.exec(t);
  if (par) {
    negativo = true;
    t = par[1];
  }
  if (t.startsWith('-')) {
    negativo = !negativo;
    t = t.slice(1);
  } else if (t.startsWith('+')) {
    t = t.slice(1);
  }
  if (!/^(\d[\d.,]*)?\d$|^[.,]\d+$/.test(t)) {
    const n = Number(t); // «1e5» e simili
    return Number.isFinite(n) && t !== '' ? (negativo ? -n : n) : null;
  }

  const punto = t.lastIndexOf('.');
  const virgola = t.lastIndexOf(',');
  let normale: string;
  if (punto >= 0 && virgola >= 0) {
    const dec = punto > virgola ? '.' : ',';
    const mig = dec === '.' ? ',' : '.';
    const [intera, frazione, ...altro] = t.split(dec);
    if (altro.length) return null; // due decimali: «1.234,5,6»
    if (!gruppiDaTre(intera, mig)) return null;
    normale = `${intera.split(mig).join('')}.${frazione}`;
  } else if (punto >= 0 || virgola >= 0) {
    const segno: SegnoDecimale = punto >= 0 ? '.' : ',';
    const volte = t.split(segno).length - 1;
    if (volte > 1) {
      if (!gruppiDaTre(t, segno)) return null;
      normale = t.split(segno).join('');
    } else if (decimale && decimale !== segno && gruppiDaTre(t, segno)) {
      normale = t.split(segno).join(''); // migliaia: la colonna usa l'altro segno per i decimali
    } else {
      normale = t.replace(segno, '.');
    }
  } else {
    normale = t;
  }
  const n = Number(normale);
  if (!Number.isFinite(n)) return null;
  return negativo ? -n : n;
}

/** «1.234.567» con separatore «.»: primo gruppo da 1-3 cifre, gli altri da 3. */
function gruppiDaTre(t: string, sep: string): boolean {
  const pezzi = t.split(sep);
  if (pezzi.length === 1) return /^\d+$/.test(t);
  return /^\d{1,3}$/.test(pezzi[0]) && pezzi.slice(1).every((p) => /^\d{3}$/.test(p));
}
