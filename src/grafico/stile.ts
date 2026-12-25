import type { DeepPartial, KLineData, Styles } from 'klinecharts';

const MONO = "'Space Mono', monospace";
const TESTO = "'DM Sans Variable', sans-serif";

export function stile(tema: 'scuro' | 'chiaro', dec: number, giorn: boolean, fuso: string, stretto = false, tipo: 'candle_solid' | 'candle_stroke' | 'ohlc' | 'area' = 'candle_solid'): DeepPartial<Styles> {
  const s = tema === 'scuro';
  const su = s ? '#22C55E' : '#15803D';
  const giu = s ? '#DC2626' : '#C81E1E';
  const muto = s ? '#9A9AA4' : '#5F636B';
  const riga = s ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
  const bordo = s ? '#2D2D32' : '#DADCE2';
  const mirino = s ? '#6A3D8F' : '#8A66AE';
  const etichetta = { color: '#fff', backgroundColor: '#46265F', borderColor: '#46265F', family: MONO, size: 11, paddingLeft: 6, paddingRight: 6, paddingTop: 4, paddingBottom: 4 };
  const asse = { axisLine: { color: bordo }, tickLine: { show: false }, tickText: { color: muto, family: MONO, size: 11 } };
  const quando = new Intl.DateTimeFormat('it-IT', giorn
    ? { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }
    : { timeZone: fuso, weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  return {
    grid: { horizontal: { color: riga }, vertical: { color: riga } },
    candle: {
      type: tipo,
      area: { lineColor: s ? '#EDE7F6' : '#2B1840', lineSize: 1.6, smooth: false, point: { show: true, color: s ? '#C4A0E8' : '#6A3D8F', radius: 4, rippleColor: 'rgba(196,160,232,0.3)', rippleRadius: 8, animation: true, animationDuration: 1000 }, backgroundColor: [{ offset: 0, color: s ? 'rgba(106,61,143,0.02)' : 'rgba(106,61,143,0.02)' }, { offset: 1, color: s ? 'rgba(106,61,143,0.38)' : 'rgba(106,61,143,0.22)' }] },
      bar: { upColor: su, downColor: giu, noChangeColor: muto, upBorderColor: su, downBorderColor: giu, noChangeBorderColor: muto, upWickColor: su, downWickColor: giu, noChangeWickColor: muto },
      priceMark: {
        high: { color: muto, textFamily: MONO, textSize: 10 },
        low: { color: muto, textFamily: MONO, textSize: 10 },
        last: { upColor: su, downColor: giu, noChangeColor: muto, text: { family: MONO, size: 11, paddingLeft: 6, paddingRight: 6, paddingTop: 4, paddingBottom: 4 } },
      },
      tooltip: {
        offsetTop: 40, offsetLeft: 12,
        title: { show: false },
        legend: {
          color: muto, family: MONO, size: 12, marginLeft: 0, marginRight: 10,
          template: ({ prev, current: b }: { prev: KLineData | null; current: KLineData | null }) => {
            if (!b) return [];
            const c = b.close >= b.open ? su : giu;
            const v = prev ? ((b.close - prev.close) / prev.close) * 100 : null;
            const voce = (t: string, n: number) => ({ title: { text: t, color: muto }, value: { text: n.toFixed(dec), color: c } });
            // con quattro grafici la riga intera andrebbe a capo sopra le candele
            if (stretto) return [voce('Mx ', b.high), voce('Mn ', b.low), voce('C ', b.close)];
            return [
              { title: '', value: { text: quando.format(b.timestamp), color: muto } },
              voce('A ', b.open), voce('Mx ', b.high), voce('Mn ', b.low), voce('C ', b.close),
              ...(v != null ? [{ title: '', value: { text: `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`, color: v >= 0 ? su : giu } }] : []),
            ];
          },
        },
      },
    },
    indicator: {
      lines: [s ? '#C4A0E8' : '#6A3D8F', '#F5A524', '#60A5FA', '#F472B6', '#2DD4BF'].map((color) => ({ color, size: 1.5 })),
      bars: [{ upColor: s ? 'rgba(34,197,94,.4)' : 'rgba(21,128,61,.4)', downColor: s ? 'rgba(220,38,38,.45)' : 'rgba(200,30,30,.4)', noChangeColor: muto }],
      lastValueMark: { show: false },
      tooltip: { offsetLeft: 12, title: { color: muto, family: TESTO, size: 12, marginLeft: 0 }, legend: { color: muto, family: MONO, size: 12, marginLeft: 6 } },
    },
    xAxis: asse,
    yAxis: asse,
    separator: { color: bordo, activeBackgroundColor: 'rgba(106,61,143,.2)' },
    crosshair: {
      horizontal: { line: { color: mirino }, text: etichetta },
      vertical: { line: { color: mirino }, text: etichetta },
    },
    overlay: { text: { family: MONO }, point: { color: '#C4A0E8', borderColor: 'rgba(196,160,232,.35)', activeColor: '#C4A0E8', activeBorderColor: 'rgba(196,160,232,.35)' } },
  };
}
