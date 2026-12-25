export interface Barra {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type Periodo = '1m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1D' | '1W';
export const PERIODI: Periodo[] = ['1m', '5m', '15m', '30m', '1h', '4h', '1D', '1W'];

export const MINUTO = 60_000;
export const ORA = 60 * MINUTO;
export const GIORNO = 24 * ORA;
export const DURATA: Record<Periodo, number> = {
  '1m': MINUTO, '5m': 5 * MINUTO, '15m': 15 * MINUTO, '30m': 30 * MINUTO, '1h': ORA, '4h': 4 * ORA, '1D': GIORNO, '1W': 7 * GIORNO,
};
export const giornaliero = (p: Periodo) => p === '1D' || p === '1W';

export type Classe = 'azioni' | 'forex' | 'crypto' | 'futures' | 'indici' | 'esempio';
export type NomeFonte = 'massive' | 'twelve' | 'esempio';

/** Un aggiornamento dal vivo: un prezzo (o === c) oppure una candela da un minuto. */
export interface Battito { t: number; o: number; h: number; l: number; c: number; v: number }

export interface Risultato { simbolo: string; nome: string; classe: Classe; borsa?: string }

export class ErroreDati extends Error {
  constructor(message: string, public tipo: 'chiave' | 'piano' | 'limite' | 'non-trovato' | 'rete' | 'altro' = 'altro') {
    super(message);
  }
}

export interface Fonte {
  nome: NomeFonte;
  supporta(simbolo: string): boolean;
  /** quanto tempo copre una pagina di storico, per non superare i limiti di una chiamata */
  passo(simbolo: string, p: Periodo): number;
  /** le candele con timestamp in [da, a) */
  barre(simbolo: string, p: Periodo, da: number, a: number): Promise<Barra[]>;
  cerca(testo: string): Promise<Risultato[]>;
  /** null = questa fonte, con questo piano, non ha il prezzo dal vivo */
  dalVivo(simbolo: string, cb: (b: Battito) => void, stato: (s: StatoVivo) => void): (() => void) | null;
}

export type StatoVivo = 'collegamento' | 'vivo' | 'ritardo' | 'fermo';
