import { expect, test } from 'vitest';
import { tradeDaLink } from '../src/trade/da-link';

const base = '#trade?simbolo=aapl&lato=long&entrata=230.5&entrataOra=2026-12-23T15:30:00Z';
test('un trade da un link', () => {
  const t = tradeDaLink(`${base}&quantita=10&stop=228&uscita=234&uscitaOra=2026-12-23T19:00:00%2B01:00`);
  expect(t).toMatchObject({ simbolo: 'AAPL', lato: 'long', quantita: 10, stop: 228, entrata: { p: 230.5, t: Date.UTC(2026, 11, 23, 15, 30) }, uscita: { p: 234, t: Date.UTC(2026, 11, 23, 18) } });
});
test('un trade ancora aperto', () => expect(tradeDaLink(base).uscita).toBeUndefined());
test('quello che manca si dice', () => {
  expect(() => tradeDaLink(base.replace('Z', ''))).toThrow('fuso');
  expect(() => tradeDaLink(`${base}&uscita=234`)).toThrow('uscita');
  expect(() => tradeDaLink(base.replace('230.5', 'abc'))).toThrow('entrata');
  expect(() => tradeDaLink(`${base}&uscita=234&uscitaOra=2026-12-22T15:30:00Z`)).toThrow('prima');
});
