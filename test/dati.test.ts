import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { interpreta } from '../src/comandi';
import { avanza } from '../src/dati/gestore';
import { Limite } from '../src/dati/limite';
import { creaMassive, inizioGiornoNY, scegliContratto } from '../src/dati/massive';
import { leggibile, normalizza } from '../src/dati/simboli';
import { creaTwelve, giornaliereDaOrarie, leggiSerie } from '../src/dati/twelve';
import { quantitaPerRischio } from '../src/grafico/figure';
import { atr, vwap } from '../src/grafico/indicatori';
import { istanteIn, leggiCsv } from '../src/trade/csv';
import { erre, escursioni, pnl, riepiloga } from '../src/trade/trade';

const B = (timestamp: number, open: number, high: number, low: number, close: number, volume = 1) => ({ timestamp, open, high, low, close, volume });

describe('simboli', () => {
  it.each([['aapl', 'AAPL'], ['EUR/USD', 'C:EURUSD'], ['EURUSD+', 'C:EURUSD'], ['XAUUSD.r', 'C:XAUUSD'], ['BTCUSDT', 'X:BTCUSDT'], ['btc-usd', 'X:BTCUSD'], ['US30.cash', 'I:DJI'], ['ESZ6', 'F:ESZ26'], ['BRK.B', 'BRK.B'], ['/ES', 'F:ES'], ['GOOGL', 'GOOGL']])('%s → %s', (a, b) => expect(normalizza(a)).toBe(b));
  it('ES nudo è un future solo dove lo si sa', () => { expect(normalizza('ES')).toBe('ES'); expect(normalizza('ES', true)).toBe('F:ES'); });
  it('si legge con la barra', () => expect(leggibile('X:BTCUSDT')).toBe('BTC/USDT'));
});

describe('candele', () => {
  const o = 3_600_000;
  it('le orarie che partono alle :30 restano alle :30', () => {
    const u = B(Date.UTC(2026, 11, 23, 14, 30), 1, 2, 1, 2);
    expect(avanza(u, { t: u.timestamp + o + 5, o: 3, h: 3, l: 3, c: 3, v: 0 }, '1h')!.timestamp).toBe(u.timestamp + o);
    expect(avanza(u, { t: u.timestamp + 5, o: 3, h: 3, l: 3, c: 3, v: 4 }, '1h')).toMatchObject({ high: 3, close: 3, volume: 5, timestamp: u.timestamp });
    expect(avanza(u, { t: u.timestamp - 5, o: 3, h: 3, l: 3, c: 3, v: 0 }, '1h')).toBeNull();
  });
  it('il giorno cambia col giorno, non dopo 24 ore', () => {
    const u = B(Date.UTC(2026, 11, 23, 5), 1, 2, 1, 2);
    expect(avanza(u, { t: Date.UTC(2026, 11, 24, 1), o: 3, h: 3, l: 3, c: 3, v: 0 }, '1D')!.timestamp).toBe(Date.UTC(2026, 11, 24, 5));
  });
  it('Twelve Data: errori veri e giorni vuoti sono cose diverse', () => {
    expect(leggiSerie({ status: 'error', code: 400, message: 'No data is available on the specified dates' })).toEqual([]);
    expect(() => leggiSerie({ status: 'error', code: 401, message: 'x' })).toThrow(/chiave/);
    expect(leggiSerie({ values: [{ datetime: '2026-12-24 15:30:00', open: '1', high: '2', low: '0.5', close: '1.5' }] })[0]).toMatchObject({ timestamp: Date.UTC(2026, 11, 24, 15, 30), volume: 0 });
  });
  it('forex: la domenica sera sta nel lunedì', () => {
    const g = giornaliereDaOrarie([B(Date.UTC(2026, 11, 20, 22), 1, 5, 1, 2), B(Date.UTC(2026, 11, 21, 10), 2, 3, 0.5, 2.5)]);
    expect(g).toEqual([B(Date.UTC(2026, 11, 21, 5), 1, 5, 0.5, 2.5, 2)]);
  });
  it('mezzanotte di New York, estate e inverno', () => {
    expect(inizioGiornoNY(Date.UTC(2026, 6, 1, 15, 42))).toBe(Date.UTC(2026, 6, 1, 4));
    expect(inizioGiornoNY(Date.UTC(2026, 11, 1, 3, 10))).toBe(Date.UTC(2026, 10, 30, 5));
  });
  it('ATR e VWAP', () => {
    expect(atr([B(0, 1, 3, 1, 2), B(1, 2, 4, 2, 3), B(2, 3, 9, 3, 8)], 2)).toEqual([undefined, 2, 4]);
    const v = vwap([B(Date.UTC(2026, 11, 23, 15), 1, 1, 1, 1, 1), B(Date.UTC(2026, 11, 23, 16), 3, 3, 3, 3, 3), B(Date.UTC(2026, 11, 24, 15), 7, 7, 7, 7, 1)]);
    expect(v).toEqual([1, 2.5, 7]);
  });
});

describe('fornitori', () => {
  beforeEach(() => { vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  const lim = () => new Limite('prova', 100, Infinity);

  it('Massive: segue le pagine ma la chiave va solo a Massive', async () => {
    const chiamate: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => { chiamate.push(u); return { ok: true, status: 200, json: async () => chiamate.length === 1 ? { results: [{ t: 1e12, o: 1, h: 1, l: 1, c: 1, v: 1 }], next_url: 'https://altrove.example/x' } : { results: [] } }; });
    const r = await creaMassive('SEGRETA', 'basic', lim()).barre('AAPL', '5m', 1e12 - 5, 1e12 + 5);
    expect(r).toHaveLength(1);
    expect(chiamate).toHaveLength(1);
    expect(chiamate[0]).toContain('/v2/aggs/ticker/AAPL/range/5/minute/');
  });
  it('Massive gratuito non chiede oggi', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const m = inizioGiornoNY(Date.now());
    expect(await creaMassive('K', 'basic', lim()).barre('AAPL', '1m', m, m + 1000)).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });
  it('Twelve Data: simbolo, date e fuso giusti', async () => {
    let url = new URL('http://x');
    vi.stubGlobal('fetch', async (u: string) => { url = new URL(u); return { json: async () => ({ values: [] }) }; });
    await creaTwelve('K', lim()).barre('C:EURUSD', '5m', Date.UTC(2026, 11, 1), Date.UTC(2026, 11, 2));
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ symbol: 'EUR/USD', interval: '5min', start_date: '2026-12-01 00:00:00', end_date: '2026-12-01 23:59:59', timezone: 'UTC' });
  });
  it('il future giusto: mese davanti, scadenza vicina saltata, scadenza scritta', () => {
    const l = [{ ticker: 'ESZ6', product_code: 'ES', last_trade_date: '2026-12-18' }, { ticker: 'ESH7', product_code: 'ES', last_trade_date: '2027-03-19' }];
    expect(scegliContratto(l, 'ES', '2026-12-01')).toBe('ESZ6');
    expect(scegliContratto(l, 'ES', '2026-12-14')).toBe('ESH7');
    expect(scegliContratto(l, 'ESZ26', '2026-12-14')).toBe('ESZ6');
  });
  it('la sesta chiamata aspetta il minuto dopo', async () => {
    vi.useFakeTimers();
    const l = new Limite('t', 5, Infinity);
    let fatte = 0;
    for (let i = 0; i < 6; i++) void l.turno().then(() => fatte++);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fatte).toBe(5);
    expect(l.inAttesa).toBe(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fatte).toBe(6);
  });
});

describe('trade', () => {
  const T = 'Data,Ticker,Direzione,Quantita,Prezzo Entrata,Prezzo Uscita,Commissione,Swap,P&L,P&L %,Ora Entrata,Ora Uscita,Data Entrata,Stop Loss,Take Profit,Strategia,Note,Stato\n';
  it('il CSV di GG Tracker: «Data» è l\'uscita, «Data Entrata» solo se diversa', () => {
    const { trade: [a, b], scartate } = leggiCsv(`${T}2026-12-24,AAPL,LONG,10,100,110,1,0,99,9.9,15:45,16:30,,95,,Breakout,"Prima riga, poi\nseconda",chiusa\n2026-12-22,EURUSD,SHORT,1,1.17,1.16,0,0,,,22:10,09:00,2026-12-21,,,,,chiusa\n2026-12-22,,LONG,1,5,6`, 'Europe/Rome');
    expect(a).toMatchObject({ simbolo: 'AAPL', lato: 'long', entrata: { t: Date.UTC(2026, 11, 24, 14, 45), p: 100 }, uscita: { t: Date.UTC(2026, 11, 24, 15, 30), p: 110 }, stop: 95, pnlFile: 99, nota: 'Prima riga, poi\nseconda' });
    expect(erre(a)).toBe(2);
    expect(b.entrata.t).toBe(Date.UTC(2026, 11, 21, 21, 10));
    expect(pnl(b)).toBeCloseTo(1000, 6);
    expect(scartate).toHaveLength(1);
  });
  it('l\'export dei Report: punto e virgola, virgola decimale, solo l\'ora d\'entrata', () => {
    const { trade: [a] } = leggiCsv('\uFEFFdata;ora;ticker;direzione;quantita;prezzo_entrata;prezzo_uscita;pnl;pnl_percentuale;commissione;strategia;tag;sessione;note\r\n2026-12-24;15:45;AAPL;LONG;10;100,5;101,25;7,5;0,7;0;;;;', 'Europe/Rome');
    expect(a).toMatchObject({ entrata: { p: 100.5 }, uscita: { p: 101.25 }, senzaOra: true, pnlFile: 7.5 });
  });
  it('date americane riconosciute da tutto il file', () => {
    const r = leggiCsv('Symbol,Side,Entry Date,Entry Price\nAAPL,buy,12/05/2026,1\nAAPL,sell,12/24/2026,1', 'UTC');
    expect(new Date(r.trade[0].entrata.t).toISOString()).toBe('2026-12-05T12:00:00.000Z');
    expect(leggiCsv('Symbol,Side,Entry Date,Entry Price\nAAPL,buy,12/05/2026,1', 'UTC').dateAmbigue).toBe(true);
  });
  it('dice cosa manca', () => expect(() => leggiCsv('a,b\n1,2', 'UTC')).toThrow(/simbolo, direzione, prezzo di entrata, data/));
  it('ora legale', () => { expect(istanteIn('Europe/Rome', 2026, 7, 1, 15, 30)).toBe(Date.UTC(2026, 6, 1, 13, 30)); expect(istanteIn('Europe/Rome', 2026, 12, 1, 15, 30)).toBe(Date.UTC(2026, 11, 1, 14, 30)); });
  it('contro e a favore solo se le candele coprono tutto il trade', () => {
    const t = { id: '', simbolo: 'AAPL', lato: 'short' as const, quantita: 1, entrata: { t: 10, p: 100 }, uscita: { t: 25, p: 90 }, commissioni: 0, origine: 'file' as const };
    const b = [B(0, 100, 101, 99, 100), B(10, 100, 104, 98, 99), B(20, 99, 99, 85, 90)];
    expect(escursioni(t, b, 10)).toEqual({ favore: 15, contro: 4 });
    expect(escursioni(t, b.slice(2), 10)).toBeNull();
    expect(riepiloga([t]).profitFactor).toBeNull();
  });
  it('quantità dal rischio', () => { expect(quantitaPerRischio({ capitale: 10_000, rischio: 1, punto: 1 }, 100, 98)).toBe(50); expect(quantitaPerRischio({ capitale: 10_000, rischio: 1, punto: 1 }, 100, 100)).toBe(0); });
});

describe('comandi', () => {
  const primo = (t: string) => interpreta(t, [])[0]?.azione;
  it.each([
    ['5', { fai: 'periodo', periodo: '5m' }], ['h4', { fai: 'periodo', periodo: '4h' }], ['ema 20', { fai: 'indicatore', nome: 'EMA', parametri: [20] }],
    ['macd 8 17', { fai: 'indicatore', nome: 'MACD', parametri: [8, 17, 9] }], ['aapl 5m', { fai: 'apri', simbolo: 'AAPL', periodo: '5m' }], ['eurusd', { fai: 'apri', simbolo: 'C:EURUSD' }],
    ['avviso 184,5', { fai: 'avviso', prezzo: 184.5 }], ['livello 180', { fai: 'livello', prezzo: 180 }], ['dividi 4', { fai: 'dividi', n: 4 }], ['vai 01/12/2025', { fai: 'vai', t: Date.UTC(2025, 11, 1, 14, 30) }],
  ])('%s', (t, a) => expect(primo(t)).toEqual(a));
});
