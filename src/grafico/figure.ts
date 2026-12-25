import { registerOverlay, type Coordinate, type OverlayCreateFiguresCallbackParams, type OverlayFigure } from 'klinecharts';
import type { Trade } from '../trade/trade';
import { erre } from '../trade/trade';

export const LAVANDA = '#C4A0E8';
export const VERDE = '#22C55E';
export const ROSSO = '#EF4444';
export const COLORI = [LAVANDA, '#F5A524', VERDE, ROSSO, '#60A5FA', '#8E8E99'];
/** le medie: nessuna col verde o il rosso delle candele */
export const LINEE = [LAVANDA, '#F5A524', '#60A5FA', '#F472B6', '#2DD4BF'];
const MONO = "'Space Mono', monospace";

const riquadro = (a: Coordinate, b: Coordinate) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) });
const alfa = (c: string, a: string) => c + a;
const testo = (x: number, y: number, t: string, sfondo: string, colore = '#fff', baseline: 'top' | 'bottom' | 'middle' = 'middle', align: 'left' | 'center' | 'right' = 'center', key?: string): OverlayFigure => ({
  key, type: 'text', ignoreEvent: true, attrs: { x, y, text: t, align, baseline },
  styles: { color: colore, size: 11, family: MONO, backgroundColor: sfondo, borderSize: 0, borderRadius: 3, paddingLeft: 6, paddingRight: 6, paddingTop: 3, paddingBottom: 3 },
});
const linea = (a: Coordinate, b: Coordinate, color: string, size = 1, tratteggio = false): OverlayFigure => ({
  type: 'line', ignoreEvent: true, attrs: { coordinates: [a, b] }, styles: { color, size, style: tratteggio ? 'dashed' : 'solid', dashedValue: [4, 3] },
});

export interface DatiPosizione { capitale: number; rischio: number; decimali: number; punto: number; unita: string }
/** Quante unità comprare per rischiare la % scelta. Pura. */
export function quantitaPerRischio(d: Pick<DatiPosizione, 'capitale' | 'rischio' | 'punto'>, entrata: number, stop: number): number {
  const perUnita = Math.abs(entrata - stop) * d.punto;
  return perUnita > 0 ? (d.capitale * d.rischio) / 100 / perUnita : 0;
}

export interface DatiTrade { trade: Trade; scelto: boolean; decimali: number }

let fatto = false;
export function registraFigure() {
  if (fatto) return;
  fatto = true;

  registerOverlay<{ colore?: string }>({
    name: 'ggRettangolo', totalStep: 3, needDefaultPointFigure: true,
    createPointFigures: ({ coordinates: c, overlay }) => {
      if (c.length < 2) return [];
      const k = overlay.extendData?.colore ?? LAVANDA;
      return { type: 'rect', attrs: riquadro(c[0], c[1]), styles: { style: 'stroke_fill', color: alfa(k, '1F'), borderColor: k, borderSize: 1 } };
    },
  });

  registerOverlay<{ decimali?: number }>({
    name: 'ggMisura', totalStep: 3, needDefaultPointFigure: true,
    createPointFigures: ({ coordinates: c, overlay }) => {
      const [a, b] = overlay.points;
      if (c.length < 2 || a?.value == null || b?.value == null) return [];
      const d = b.value - a.value;
      const k = d >= 0 ? VERDE : ROSSO;
      const r = riquadro(c[0], c[1]);
      const candele = a.dataIndex != null && b.dataIndex != null ? ` · ${Math.abs(b.dataIndex - a.dataIndex)} candele` : '';
      const t = `${d >= 0 ? '+' : ''}${d.toFixed(overlay.extendData?.decimali ?? 2)} (${((d / a.value) * 100).toFixed(2)}%)${candele}`;
      return [
        { type: 'rect', attrs: r, styles: { style: 'stroke_fill', color: alfa(k, '1C'), borderColor: k, borderSize: 1 } },
        linea(c[0], c[1], k, 1, true),
        testo(r.x + r.width / 2, d >= 0 ? r.y - 6 : r.y + r.height + 6, t, d >= 0 ? '#15803D' : '#B91C1C', '#fff', d >= 0 ? 'bottom' : 'top'),
      ];
    },
  });

  // Entrata, stop, target: tre clic, poi si trascina. La quantità esce dal rischio scelto.
  registerOverlay<DatiPosizione>({
    name: 'ggPosizione', totalStep: 4, needDefaultPointFigure: true, needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates: c, overlay, bounding }) => {
      const p = overlay.points;
      if (c.length < 2 || p[0]?.value == null || p[1]?.value == null) return [];
      const d = overlay.extendData;
      const x0 = c[0].x;
      const x1 = Math.max(x0 + 120, ...c.map((k) => k.x));
      const box = (y: number, k: string): OverlayFigure => ({ type: 'rect', attrs: { x: x0, y: Math.min(c[0].y, y), width: x1 - x0, height: Math.abs(y - c[0].y) }, styles: { style: 'fill', color: alfa(k, '24') } });
      const rischio = Math.abs(p[0].value - p[1].value);
      const q = quantitaPerRischio(d, p[0].value, p[1].value);
      const quantita = d.unita === 'lotti' ? q.toFixed(2) : q >= 10 ? Math.floor(q).toString() : q.toFixed(d.unita === 'contratti' ? 1 : 4);
      const out: OverlayFigure[] = [
        box(c[1].y, ROSSO), linea({ x: x0, y: c[1].y }, { x: x1, y: c[1].y }, ROSSO),
        testo(x0 + (x1 - x0) / 2, c[1].y, `Stop ${p[1].value.toFixed(d.decimali)} · ${((rischio / p[0].value) * 100).toFixed(2)}%`, '#B91C1C', '#fff', c[1].y > c[0].y ? 'top' : 'bottom'),
      ];
      if (c[2] && p[2]?.value != null) {
        const giusto = (p[2].value - p[0].value) * (p[0].value - p[1].value) > 0;
        const rr = rischio ? Math.abs(p[2].value - p[0].value) / rischio : 0;
        out.push(box(c[2].y, VERDE), linea({ x: x0, y: c[2].y }, { x: x1, y: c[2].y }, VERDE),
          testo(x0 + (x1 - x0) / 2, c[2].y, giusto ? `Target ${p[2].value.toFixed(d.decimali)} · ${rr.toFixed(2)}R` : 'Target e stop dalla stessa parte', '#15803D', '#fff', c[2].y > c[0].y ? 'top' : 'bottom'));
      }
      out.push(linea({ x: x0, y: c[0].y }, { x: x1, y: c[0].y }, '#F8F8FF'),
        testo(Math.min(x0 + 4, bounding.width - 270), c[0].y, `${p[0].value > p[1].value ? 'Long' : 'Short'} · ${quantita} ${d.unita} per rischiare ${d.rischio}%`, '#2D2D32', '#F8F8FF', 'middle', 'left'));
      return out;
    },
  });

  registerOverlay<DatiTrade>({
    name: 'ggTrade', totalStep: 3, needDefaultPointFigure: false,
    createPointFigures: ({ coordinates: c, overlay, yAxis }: OverlayCreateFiguresCallbackParams<DatiTrade>) => {
      if (!c.length || !Number.isFinite(c[0].x)) return [];
      const { trade: t, scelto, decimali } = overlay.extendData;
      const su = t.lato === 'long' ? 1 : -1;
      const chiuso = !!t.uscita && !!c[1];
      const vinto = chiuso ? (t.uscita!.p - t.entrata.p) * su >= 0 : null;
      const k = vinto == null ? LAVANDA : vinto ? VERDE : ROSSO;
      const out: OverlayFigure[] = [];
      const x1 = chiuso ? Math.max(c[1].x, c[0].x + 2) : c[0].x + 60;
      if (scelto && chiuso) out.push({ type: 'rect', ignoreEvent: true, attrs: riquadro(c[0], { x: x1, y: c[1].y }), styles: { style: 'fill', color: alfa(k, '1C') } });
      if (chiuso) out.push(linea(c[0], c[1], alfa(k, scelto ? 'FF' : 'AA'), scelto ? 2 : 1, true));
      if (scelto && yAxis) {
        for (const [v, colore, nome] of [[t.stop, ROSSO, 'Stop'], [t.target, VERDE, 'Target']] as const) {
          if (v == null) continue;
          const y = yAxis.convertToPixel(v);
          out.push(linea({ x: c[0].x, y }, { x: x1 + 24, y }, colore, 1, true), testo(x1 + 28, y, `${nome} ${v.toFixed(decimali)}`, '#1C1C1F', colore, 'middle', 'left'));
        }
      }
      // l'entrata: un triangolo che dice da che parte si è entrati, appena fuori dal prezzo
      const g = scelto ? 9 : 6;
      const y0 = c[0].y + su * 4;
      out.push({ key: 'entrata', type: 'polygon', attrs: { coordinates: [{ x: c[0].x, y: y0 }, { x: c[0].x - g, y: y0 + su * g * 1.5 }, { x: c[0].x + g, y: y0 + su * g * 1.5 }] }, styles: { style: 'stroke_fill', color: LAVANDA, borderColor: '#0F0F11', borderSize: 1 } });
      if (chiuso) out.push({ key: 'uscita', type: 'circle', attrs: { x: c[1].x, y: c[1].y, r: scelto ? 6 : 4 }, styles: { style: 'stroke_fill', color: k, borderColor: '#0F0F11', borderSize: 2 } });
      if (scelto) {
        out.push(testo(c[0].x, y0 + su * (g * 1.5 + 5), `${t.lato === 'long' ? 'Long' : 'Short'} ${t.entrata.p.toFixed(decimali)}`, '#46265F', '#fff', su > 0 ? 'top' : 'bottom'));
        if (chiuso) {
          const r = erre(t);
          const perc = ((t.uscita!.p - t.entrata.p) / t.entrata.p) * 100 * su;
          out.push(testo(c[1].x + 12, c[1].y, `${perc >= 0 ? '+' : ''}${perc.toFixed(2)}%${r != null ? ` · ${r.toFixed(1)}R` : ''}`, vinto ? '#15803D' : '#B91C1C', '#fff', 'middle', 'left'));
        }
      }
      return out;
    },
  });

  registerOverlay<{ prezzo: number; decimali: number }>({
    name: 'ggAvviso', totalStep: 2, needDefaultPointFigure: false,
    createPointFigures: ({ coordinates: c, bounding, overlay }) => c.length ? [
      { type: 'line', attrs: { coordinates: [{ x: 0, y: c[0].y }, { x: bounding.width, y: c[0].y }] }, styles: { color: '#F5A524', size: 1, style: 'dashed', dashedValue: [2, 4] } },
      testo(bounding.width - 6, c[0].y, `Avviso ${(overlay.points[0].value ?? 0).toFixed(overlay.extendData.decimali)}`, '#3A2A0C', '#F5A524', 'middle', 'right'),
    ] : [],
  });
}
