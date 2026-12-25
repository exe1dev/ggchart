import { registerIndicator, type KLineData } from 'klinecharts';

/** Quelli che si scelgono: nome della libreria, parole con cui si trovano, dove stanno. */
export interface VoceIndicatore { nome: string; titolo: string; parole: string; sopra: boolean; parametri: number[]; etichette?: string[] }
export const INDICATORI: VoceIndicatore[] = [
  { nome: 'EMA', titolo: 'Media esponenziale', parole: 'ema media mobile', sopra: true, parametri: [20] },
  { nome: 'MA', titolo: 'Media semplice', parole: 'ma sma media mobile', sopra: true, parametri: [50] },
  { nome: 'VWAP', titolo: 'VWAP di giornata', parole: 'vwap prezzo medio volume', sopra: true, parametri: [] },
  { nome: 'BOLL', titolo: 'Bande di Bollinger', parole: 'boll bollinger bande', sopra: true, parametri: [20, 2], etichette: ['Periodo', 'Deviazioni'] },
  { nome: 'SAR', titolo: 'Parabolic SAR', parole: 'sar parabolico', sopra: true, parametri: [2, 2, 20], etichette: ['Inizio', 'Passo', 'Massimo'] },
  { nome: 'VOL', titolo: 'Volume', parole: 'vol volume', sopra: false, parametri: [] },
  { nome: 'RSI', titolo: 'RSI', parole: 'rsi forza relativa', sopra: false, parametri: [14] },
  { nome: 'MACD', titolo: 'MACD', parole: 'macd', sopra: false, parametri: [12, 26, 9], etichette: ['Veloce', 'Lenta', 'Segnale'] },
  { nome: 'ATR', titolo: 'ATR', parole: 'atr volatilita range', sopra: false, parametri: [14] },
  { nome: 'KDJ', titolo: 'Stocastico', parole: 'kdj stocastico stochastic', sopra: false, parametri: [14, 3, 3], etichette: ['Periodo', 'K', 'D'] },
  { nome: 'CCI', titolo: 'CCI', parole: 'cci', sopra: false, parametri: [20] },
  { nome: 'DMI', titolo: 'DMI e ADX', parole: 'dmi adx tendenza', sopra: false, parametri: [14, 14], etichette: ['Periodo', 'ADX'] },
  { nome: 'OBV', titolo: 'OBV', parole: 'obv volume', sopra: false, parametri: [30] },
  { nome: 'ROC', titolo: 'ROC', parole: 'roc variazione momentum', sopra: false, parametri: [12, 6], etichette: ['Periodo', 'Media'] },
  { nome: 'WR', titolo: 'Williams %R', parole: 'wr williams', sopra: false, parametri: [14] },
];

/** ATR con la media di Wilder. Pura. */
export function atr(barre: Pick<KLineData, 'high' | 'low' | 'close'>[], n: number): (number | undefined)[] {
  let media = 0;
  return barre.map((b, i) => {
    const tr = i === 0 ? b.high - b.low : Math.max(b.high - b.low, Math.abs(b.high - barre[i - 1].close), Math.abs(b.low - barre[i - 1].close));
    if (i < n) media += tr / n;
    else media = (media * (n - 1) + tr) / n;
    return i >= n - 1 ? media : undefined;
  });
}

/** VWAP che riparte a ogni giorno di New York, dove si apre la giornata di azioni e futures. Pura. */
export function vwap(barre: Pick<KLineData, 'timestamp' | 'high' | 'low' | 'close' | 'volume'>[], fuso = 'America/New_York'): (number | undefined)[] {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: fuso });
  let giorno = '', pv = 0, v = 0, ora = NaN;
  return barre.map((b) => {
    // il giorno si ricalcola solo quando cambia l'ora: formattare ogni candela è lento
    const h = Math.floor(b.timestamp / 3_600_000);
    if (h !== ora) {
      ora = h;
      const g = f.format(b.timestamp);
      if (g !== giorno) { giorno = g; pv = 0; v = 0; }
    }
    pv += ((b.high + b.low + b.close) / 3) * (b.volume ?? 0);
    v += b.volume ?? 0;
    return v > 0 ? pv / v : undefined;
  });
}

let fatto = false;
export function registraIndicatori() {
  if (fatto) return;
  fatto = true;
  registerIndicator<{ atr?: number }, number>({
    name: 'ATR', shortName: 'ATR', calcParams: [14], figures: [{ key: 'atr', title: 'ATR: ', type: 'line' }],
    calc: (d, i) => atr(d, i.calcParams[0] || 14).map((x) => ({ atr: x })),
  });
  registerIndicator<{ vwap?: number }>({
    name: 'VWAP', shortName: 'VWAP', series: 'price', figures: [{ key: 'vwap', title: 'VWAP: ', type: 'line' }],
    calc: (d) => vwap(d).map((x) => ({ vwap: x })),
  });
}
