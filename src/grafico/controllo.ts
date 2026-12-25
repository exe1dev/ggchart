import { dispose, init, type Chart, type DataLoaderGetBarsParams, type KLineData, type OverlayEvent, type Period } from 'klinecharts';
import { avanza, fontePer, pagina, paginaLocale, scaricaPagina, segui } from '../dati/gestore';
import { classe, decimali, leggibile, valorePunto } from '../dati/simboli';
import { DURATA, giornaliero, type Barra, type Battito, type Fonte, type Periodo, type StatoVivo } from '../dati/tipi';
import { adesso, cambia, messaggio, muovi, nuovoId, ora, type Cella, type Disegno } from '../stato';
import { escursioni, type Trade } from '../trade/trade';
import { COLORI, LINEE, registraFigure, type DatiPosizione, type DatiTrade } from './figure';
import { INDICATORI, registraIndicatori } from './indicatori';
import { stile } from './stile';

const PERIODO: Record<Periodo, Period> = {
  '1m': { type: 'minute', span: 1 }, '5m': { type: 'minute', span: 5 }, '15m': { type: 'minute', span: 15 }, '30m': { type: 'minute', span: 30 },
  '1h': { type: 'hour', span: 1 }, '4h': { type: 'hour', span: 4 }, '1D': { type: 'day', span: 1 }, '1W': { type: 'week', span: 1 },
};
/** quante candele servono per aprire un grafico leggibile */
const MINIMO = 300;

export const grafici = new Map<number, Controllo>();
export const attivo = () => grafici.get(ora().attiva);

export interface Avviso { tipo: 'carica' | 'errore' | 'vuoto'; testo: string }

/** Un grafico: candele, disegni, trade, replay. React gli passa solo cosa mostrare. */
export class Controllo {
  chart: Chart;
  private simbolo = '';
  private periodo: Periodo = '15m';
  private ancora: number | undefined;
  private fonte: Fonte | null = null;
  /** cambia a ogni caricamento: le risposte di quello prima si buttano */
  private giro = 0;
  private muto = false;
  private prima = 0;
  private ultima = 0;
  private spingi: ((b: KLineData) => void) | null = null;
  private smettiVivo: (() => void) | null = null;
  private replay: { tutte: KLineData[]; i: number; orologio?: ReturnType<typeof setInterval> } | null = null;
  private inCorso: string | null = null;
  private annulli: { fai: 'togli' | 'rimetti'; d: Disegno; simbolo: string }[] = [];
  private detto = '';
  private osserva: ResizeObserver;

  private stretto = false;
  /** altezza, in pixel, delle scritte sopra le candele: titolo, valori e una riga per ogni media */
  private get sopra() {
    const medie = (ora().celle[this.i]?.indicatori ?? []).filter((x) => INDICATORI.find((d) => d.nome === x.nome)?.sopra).length;
    return 62 + 20 * medie + (this.stretto ? 4 : 0);
  }
  constructor(private i: number, private dom: HTMLElement, private avvisa: (a: Avviso | null) => void, private suVivo: (s: StatoVivo) => void) {
    registraIndicatori();
    registraFigure();
    this.chart = init(dom, {
      locale: 'it-IT', zoomAnchor: 'cursor', hotkey: { enabled: true },
      formatter: { formatDate: ({ timestamp, template, type }) => this.data(timestamp, template, type) },
      layout: { pane: { minHeight: 56 } },
    })!;
    this.chart.setOffsetRightDistance(90);
    this.chart.setDataLoader({
      getBars: (p) => void this.carica(p),
      subscribeBar: ({ callback }) => { this.spingi = callback; this.ascolta(); },
      unsubscribeBar: () => { this.spingi = null; this.smettiVivo?.(); this.smettiVivo = null; },
    });
    this.chart.subscribeAction('onCrosshairChange', (c) => this.mirino(c as { x?: number; y?: number; paneId?: string } | undefined));
    dom.addEventListener('wheel', this.rotella, { capture: true, passive: false });
    dom.addEventListener('pointerleave', () => { if (grafici.size > 1) grafici.forEach((g) => g !== this && g.chart.executeAction('onCrosshairChange', {})); });
    // l'altezza nuova del riquadro delle candele si conosce solo dopo che la libreria si è ridisposta
    this.osserva = new ResizeObserver(() => { this.chart.resize(); this.respiro(); requestAnimationFrame(() => { if (grafici.get(this.i) === this) this.respiro(); }); });
    this.osserva.observe(dom);
    grafici.set(i, this);
  }

  distruggi() {
    this.giro++;
    this.fermaOrologio();
    this.smettiVivo?.();
    this.osserva.disconnect();
    if (grafici.get(this.i) === this) grafici.delete(this.i);
    dispose(this.chart);
  }

  /** Le candele stanno sotto le scritte in alto, anche nei grafici piccoli. */
  private respiro() {
    const h = this.chart.getSize('candle_pane')?.height ?? 0;
    // scala e margini insieme: cambiare la scala da sola azzererebbe i margini
    if (h > 0) this.chart.overrideYAxis({ paneId: 'candle_pane', name: this.scala, gap: { top: Math.min(0.4, Math.max(0.12, this.sopra / h)), bottom: 0.08 } });
    const stretto = this.dom.clientWidth < 560;
    if (stretto !== this.stretto) { this.stretto = stretto; this.vesti(); }
  }

  // rotella in verticale = zoom sul punto del mouse, in orizzontale = si scorre
  private rotella = (e: WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return this.chart.scrollByDistance(-e.deltaX);
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const f = Math.min(0.25, Math.abs(e.deltaY) / 800);
    this.chart.zoomAtCoordinate(e.deltaY < 0 ? 1 + f : 1 / (1 + f), { x: e.clientX - r.left, y: e.clientY - r.top });
  };

  private data(t: number, modello: string, tipo: string): string {
    const g = giornaliero(this.periodo);
    // le candele giornaliere sono un giorno, non un'ora: niente fuso
    const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('it-IT', { timeZone: g ? 'UTC' : ora().fuso, ...o }).format(t);
    if (tipo === 'xAxis') {
      if (modello === 'YYYY') return f({ year: 'numeric' });
      if (modello === 'YYYY-MM') return f({ month: 'short', year: '2-digit' });
      if (modello === 'MM-DD') return f({ day: 'numeric', month: 'short' });
      return f({ hour: '2-digit', minute: '2-digit' });
    }
    return g ? f({ day: '2-digit', month: 'short', year: 'numeric' }) : f({ day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  // ─── dati ───────────────────────────────────────────────────────────────────
  mostra(c: Cella) {
    if (this.simbolo === c.simbolo && this.periodo === c.periodo && this.ancora === c.ancora) return;
    if (this.replay) this.esciReplay(false);
    this.simbolo = c.simbolo;
    this.periodo = c.periodo;
    this.ancora = c.ancora;
    this.annullaDisegno();
    this.chart.removeOverlay({ groupId: 'disegni' });
    this.chart.removeOverlay({ groupId: 'trade' });
    this.chart.removeOverlay({ groupId: 'avvisi' });
    this.ricarica();
  }

  ricarica() {
    this.giro++;
    this.fonte = fontePer(this.simbolo);
    // la libreria ricarica sia al cambio di simbolo sia di periodo: la prima volta si tace e si svuota,
    // la seconda serve un oggetto nuovo, perché con lo stesso periodo non farebbe niente
    this.zitto(() => this.chart.setSymbol({ ticker: this.simbolo, pricePrecision: decimali(this.simbolo, 100), volumePrecision: 0 }));
    this.chart.setPeriod({ ...PERIODO[this.periodo] });
    this.vesti();
  }

  private zitto(f: () => void) {
    this.muto = true;
    try { f(); } finally { this.muto = false; }
  }

  private async carica({ type, callback }: DataLoaderGetBarsParams) {
    if (this.muto) { callback([], false); return; }
    if (this.replay) {
      if (type === 'init') callback(this.replay.tutte.slice(0, this.replay.i + 1), { forward: false, backward: false });
      else callback([], false);
      return;
    }
    const f = this.fonte;
    const giro = type === 'init' ? ++this.giro : this.giro;
    const vecchio = () => giro !== this.giro;
    if (!f) {
      callback([], false);
      this.avvisa({ tipo: 'vuoto', testo: classe(this.simbolo) === 'futures' || classe(this.simbolo) === 'indici' ? 'Futures e indici arrivano da Massive: serve la sua chiave.' : 'Per i prezzi veri serve una chiave dati.' });
      return;
    }
    const { simbolo: s, periodo: p } = this;
    const adessoP = pagina(f, s, p, Date.now());
    try {
      if (type === 'forward') {
        const v = await this.indietro(f, this.prima - 1, 1);
        if (vecchio()) return;
        callback(v.barre as unknown as KLineData[], { forward: v.altre, backward: this.ultima < adessoP });
        return this.dopoDati();
      }
      if (type === 'backward') {
        let barre: Barra[] = [];
        while (!barre.length && this.ultima < adessoP) barre = await scaricaPagina(f, s, p, ++this.ultima);
        if (vecchio()) return;
        callback(barre as unknown as KLineData[], { forward: true, backward: this.ultima < adessoP });
        return this.dopoDati();
      }

      const inizio = this.ancora ? pagina(f, s, p, this.ancora) : adessoP;
      this.ultima = inizio;
      this.avvisa({ tipo: 'carica', testo: 'Carico le candele…' });
      const locale = this.ancora ? undefined : await paginaLocale(f, s, p, inizio);
      if (vecchio()) return;
      if (locale && locale.barre.length >= MINIMO) {
        // prima quello che c'è sul computer, poi si aggiunge quello che manca
        this.prima = inizio;
        this.metti(callback, locale.barre, true);
        const nuove = await scaricaPagina(f, s, p, inizio);
        if (vecchio()) return;
        const t = locale.barre.at(-1)!.timestamp;
        const mancano = nuove.filter((b) => b.timestamp >= t);
        if (mancano.length > 400) return this.chart.resetData();
        mancano.forEach((b) => this.spingi?.(b as unknown as KLineData));
        this.dopoDati();
        return;
      }
      const v = await this.indietro(f, inizio, MINIMO);
      // con un'ancora si guarda anche un po' dopo: serve a vedere come è andata a finire
      if (this.ancora && inizio < adessoP) {
        const dopo = await scaricaPagina(f, s, p, inizio + 1).catch(() => []);
        this.ultima = inizio + 1;
        v.barre.push(...dopo);
      }
      if (vecchio()) return;
      this.metti(callback, v.barre, v.altre, this.ultima < adessoP);
    } catch (e) {
      if (vecchio()) return;
      const locale = type === 'init' ? await paginaLocale(f, s, p, this.ultima) : undefined;
      if (vecchio()) return;
      const testo = e instanceof Error ? e.message : 'Errore nei dati.';
      if (type !== 'init') { callback([], false); messaggio(testo); return; }
      if (locale?.barre.length) { this.prima = this.ultima; this.metti(callback, locale.barre, false); messaggio(`${testo} Mostro le candele già salvate.`); return; }
      callback([], false);
      // l'altra fonte, se c'è, ha un'altra possibilità
      const altra = fontePer(s);
      if (altra && altra !== f) { this.fonte = altra; this.chart.resetData(); return; }
      this.avvisa({ tipo: 'errore', testo });
    }
  }

  /** Pagine all'indietro da `da`, finché ci sono `quante` candele. Quattro vuote di fila = la storia è finita. */
  private async indietro(f: Fonte, da: number, quante: number) {
    let barre: Barra[] = [];
    let vuote = 0;
    let i = da;
    for (; barre.length < quante && vuote < 4 && i >= 0; i--) {
      let pg: Barra[];
      try {
        pg = await scaricaPagina(f, this.simbolo, this.periodo, i);
      } catch (e) {
        // il piano non va più indietro: ci si ferma qui, ma quello che c'è si vede
        if (barre.length) { vuote = 4; break; }
        throw e;
      }
      vuote = pg.length ? 0 : vuote + 1;
      barre = [...pg, ...barre];
    }
    this.prima = i + 1;
    return { barre, altre: vuote < 4 && i >= 0 };
  }

  private metti(callback: DataLoaderGetBarsParams['callback'], barre: Barra[], altre: boolean, dopo = false) {
    const p = barre.at(-1)?.close ?? 100;
    if (decimali(this.simbolo, p) !== this.decimali) this.zitto(() => this.chart.setSymbol({ ...this.chart.getSymbol()!, pricePrecision: decimali(this.simbolo, p) }));
    callback(barre as unknown as KLineData[], { forward: altre, backward: dopo });
    this.vesti();
    this.avvisa(barre.length ? null : { tipo: 'vuoto', testo: 'Nessuna candela per questo simbolo e questo timeframe.' });
    if (this.ancora) requestAnimationFrame(() => this.centra(this.ancora!));
    this.dopoDati();
  }

  private dopoDati() {
    this.rimettiDisegni();
    this.trade();
    this.avvisi();
    const b = this.barre();
    if (b.length && !this.ancora) this.prezzo(b.at(-1)!.close);
  }

  private ascolta() {
    this.smettiVivo?.();
    this.smettiVivo = null;
    if (this.replay || this.ancora) { this.suVivo('fermo'); return; }
    this.smettiVivo = segui(this.simbolo, (b) => this.battito(b), this.suVivo);
  }

  private battito(b: Battito) {
    const n = avanza(this.barre().at(-1), b, this.periodo);
    if (n) this.spingi?.(n as unknown as KLineData);
    this.prezzo(b.c);
  }

  private prezzo(p: number) {
    const v = adesso().prezzi[this.simbolo];
    if (v?.ultimo !== p) muovi((x) => ({ prezzi: { ...x.prezzi, [this.simbolo]: { ...x.prezzi[this.simbolo], ultimo: p } } }));
  }

  barre(): Barra[] { return this.chart.getDataList() as unknown as Barra[]; }

  centra(t: number) {
    const lista = this.barre();
    if (!lista.length) return;
    const { from, to } = this.chart.getVisibleRange();
    let k = lista.findIndex((b) => b.timestamp > t);
    if (k < 0) k = lista.length;
    this.chart.scrollToDataIndex(Math.min(lista.length + 20, k + Math.round((to - from) / 2)));
  }
  adOggi() { this.chart.scrollToRealTime(200); }

  // ─── aspetto ────────────────────────────────────────────────────────────────
  vesti() {
    const s = ora();
    this.chart.setTimezone(s.fuso);
    const c = s.celle[this.i];
    this.chart.setStyles(stile(s.tema, this.decimali, giornaliero(this.periodo), s.fuso, s.disposizione === 4 || this.stretto, c?.tipo));
    const scala = c?.scala ?? 'normal';
    if (scala !== this.scala) { this.scala = scala; this.respiro(); }
  }
  private scala = 'normal';
  get decimali() { return this.chart.getSymbol()?.pricePrecision ?? 2; }

  indicatori(lista: Cella['indicatori']) {
    this.chart.removeIndicator({});
    let linea = 0;
    lista.forEach((x, k) => {
      const v = INDICATORI.find((d) => d.nome === x.nome);
      if (!v) return;
      const parametri = x.parametri ?? v.parametri;
      const id = `${x.nome}-${k}`;
      this.chart.createIndicator({
        name: x.nome, id, ...(v.sopra ? { paneId: 'candle_pane' } : {}), ...(x.nome === 'VOL' ? { calcParams: [] } : parametri.length ? { calcParams: parametri } : {}),
        // i valori degli oscillatori non hanno i decimali del prezzo
        ...(v.sopra ? {} : { precision: x.nome === 'VOL' ? 0 : x.nome === 'ATR' || x.nome === 'MACD' ? this.decimali : 1 }),
        styles: {
          // il nome accanto al valore basta, e il volume si legge dall'asse
          tooltip: { title: { show: !v.sopra }, },
          // due medie sullo stesso grafico devono avere colori diversi
          ...(v.sopra && x.nome !== 'BOLL' && x.nome !== 'SAR' ? { lines: [{ color: LINEE[linea++ % LINEE.length], size: 1.5 }] } : {}),
        },
        ...(x.nome === 'VOL' ? { createTooltipDataSource: () => ({ name: 'Volume', calcParamsText: '', features: [], legends: [] }) } : {}),
      }, true);
      const pannello = this.chart.getIndicators({ id })[0]?.paneId;
      if (!v.sopra && pannello) this.chart.setPaneOptions({ id: pannello, height: x.nome === 'VOL' ? 72 : 110 });
    });
    this.respiro();
  }

  // ─── mirino condiviso ───────────────────────────────────────────────────────
  private mirino(c?: { x?: number; y?: number; paneId?: string }) {
    if (!ora().mirinoInsieme || grafici.size < 2) return;
    const p = c?.x != null && c.y != null ? (this.chart.convertFromPixel([{ x: c.x, y: c.y }], { paneId: 'candle_pane' }) as { timestamp?: number; value?: number }[])[0] : null;
    grafici.forEach((g) => {
      if (g === this) return;
      if (!p?.timestamp) return g.chart.executeAction('onCrosshairChange', {});
      const q = g.chart.convertToPixel({ timestamp: p.timestamp, value: p.value }, { paneId: 'candle_pane' }) as { x?: number; y?: number };
      const h = g.chart.getSize('candle_pane')?.height ?? 0;
      // stesso simbolo: anche il prezzo. Simboli diversi: solo il momento
      const y = g.simbolo === this.simbolo && q.y != null && q.y > 0 && q.y < h ? q.y : -10;
      g.chart.executeAction('onCrosshairChange', { x: q.x, y, paneId: 'candle_pane' });
    });
  }

  // ─── disegni ────────────────────────────────────────────────────────────────
  private dati(tipo: string, colore: string, testo?: string): unknown {
    if (tipo === 'simpleAnnotation') return testo;
    if (tipo === 'ggPosizione') {
      const c = classe(this.simbolo);
      const { conto } = ora();
      return { ...conto, decimali: this.decimali, punto: valorePunto(this.simbolo), unita: c === 'forex' ? 'lotti' : c === 'futures' ? 'contratti' : c === 'crypto' ? leggibile(this.simbolo).split('/')[0] : 'azioni' } satisfies DatiPosizione;
    }
    return { colore, decimali: this.decimali };
  }

  private crea(d: { id?: string; tipo: string; punti?: Disegno['punti']; colore?: string; testo?: string }) {
    const colore = d.colore ?? COLORI[0];
    const simbolo = this.simbolo;
    const registra = (e: OverlayEvent<unknown>) => {
      const o = e.overlay;
      const nuovo: Disegno = { id: o.id, tipo: d.tipo, punti: o.points.map((x) => ({ timestamp: x.timestamp, value: x.value })), colore: ora().disegni[simbolo]?.find((x) => x.id === o.id)?.colore ?? colore, testo: d.testo };
      cambia((s) => ({ disegni: { ...s.disegni, [simbolo]: [...(s.disegni[simbolo] ?? []).filter((x) => x.id !== o.id), nuovo] } }));
      return nuovo;
    };
    return this.chart.createOverlay({
      name: d.tipo, groupId: 'disegni', id: d.id ?? nuovoId(), points: d.punti as never,
      mode: ora().magnete ? 'strong_magnet' : 'normal',
      extendData: this.dati(d.tipo, colore, d.testo),
      styles: { line: { color: colore, size: 1.5 }, polygon: { color: colore }, text: { color: '#0F0F11', backgroundColor: colore, borderColor: colore }, point: { color: colore, activeColor: colore } },
      onDrawEnd: (e) => {
        this.inCorso = null;
        this.annulli.push({ fai: 'togli', d: registra(e), simbolo });
        muovi({ strumento: null, disegnoScelto: { cella: this.i, id: e.overlay.id } });
      },
      onPressedMoveEnd: (e) => void registra(e),
      onSelected: (e) => muovi({ disegnoScelto: { cella: this.i, id: e.overlay.id } }),
      onDeselected: (e) => { if (adesso().disegnoScelto?.id === e.overlay.id) muovi({ disegnoScelto: null }); },
      onRightClick: (e) => { this.togliDisegno(e.overlay.id); },
    }) as string | null;
  }

  disegna(tipo: string, testo?: string) {
    this.annullaDisegno();
    this.inCorso = this.crea({ tipo, testo });
    muovi({ strumento: tipo, disegnoScelto: null });
  }
  annullaDisegno() {
    if (!this.inCorso) return;
    this.chart.removeOverlay({ id: this.inCorso });
    this.inCorso = null;
  }
  /** Un disegno già finito, messo da un comando: «livello 184.20». */
  livello(prezzo: number) {
    const d: Disegno = { id: nuovoId(), tipo: 'horizontalStraightLine', punti: [{ timestamp: this.barre().at(-1)?.timestamp, value: prezzo }] };
    cambia((s) => ({ disegni: { ...s.disegni, [this.simbolo]: [...(s.disegni[this.simbolo] ?? []), d] } }));
    this.annulli.push({ fai: 'togli', d, simbolo: this.simbolo });
  }
  togliDisegno(id: string) {
    const simbolo = this.simbolo;
    const d = ora().disegni[simbolo]?.find((x) => x.id === id);
    if (!d) return;
    this.annulli.push({ fai: 'rimetti', d, simbolo });
    cambia((s) => ({ disegni: { ...s.disegni, [simbolo]: s.disegni[simbolo].filter((x) => x.id !== id) } }));
    muovi({ disegnoScelto: null });
  }
  annullaUltimo() {
    const a = this.annulli.pop();
    if (!a) return;
    cambia((s) => {
      const l = (s.disegni[a.simbolo] ?? []).filter((x) => x.id !== a.d.id);
      return { disegni: { ...s.disegni, [a.simbolo]: a.fai === 'togli' ? l : [...l, a.d] } };
    });
  }
  colora(id: string, colore: string) {
    cambia((s) => ({ disegni: { ...s.disegni, [this.simbolo]: (s.disegni[this.simbolo] ?? []).map((d) => (d.id === id ? { ...d, colore } : d)) } }));
    this.chart.removeOverlay({ id });
    this.rimettiDisegni();
  }

  /** Porta il grafico ai disegni salvati: aggiunge quelli che mancano, toglie quelli in più. */
  rimettiDisegni() {
    if (!this.barre().length) return;
    const voluti = ora().disegniNascosti ? [] : ora().disegni[this.simbolo] ?? [];
    const ci = this.chart.getOverlays({ groupId: 'disegni' });
    for (const o of ci) if (o.id !== this.inCorso && !voluti.some((d) => d.id === o.id)) this.chart.removeOverlay({ id: o.id });
    for (const d of voluti) {
      const o = ci.find((x) => x.id === d.id);
      if (!o) this.crea(d);
      else if (d.punti.some((p, k) => p.timestamp !== o.points[k]?.timestamp || p.value !== o.points[k]?.value)) this.chart.overrideOverlay({ id: d.id, points: d.punti as never });
      else if (d.tipo === 'ggPosizione') this.chart.overrideOverlay({ id: d.id, extendData: this.dati(d.tipo, d.colore ?? COLORI[0]) });
    }
  }

  // ─── trade e avvisi ─────────────────────────────────────────────────────────
  trade() {
    this.chart.removeOverlay({ groupId: 'trade' });
    const b = this.barre();
    if (!b.length || !ora().mostraTrade) return;
    const d = DURATA[this.periodo];
    const da = b[0].timestamp;
    const a = b.at(-1)!.timestamp + d;
    const scelto = adesso().tradeScelto;
    const visibili = ora().trade.filter((t) => t.simbolo === this.simbolo && t.entrata.t >= da && t.entrata.t < a);
    // tanti trade: gli ultimi 400 bastano a disegnare, il resto si raggiunge dall'elenco
    const lista = visibili.sort((x, y) => x.entrata.t - y.entrata.t).slice(-400);
    this.chart.createOverlay(lista.map((t) => {
      // nel replay un trade ancora aperto non deve svelare come finisce
      const aperto = !t.uscita || (this.replay && t.uscita.t >= a);
      const visto: Trade = aperto ? { ...t, uscita: undefined, pnlFile: undefined } : t;
      const candela = (x: number) => { let k = b.length - 1; while (k > 0 && b[k].timestamp > x) k--; return b[k].timestamp; };
      return {
        name: 'ggTrade', groupId: 'trade', id: `t-${t.id}`, lock: true, zLevel: t.id === scelto ? 10 : 1,
        points: [{ timestamp: candela(t.entrata.t), value: t.entrata.p }, ...(visto.uscita ? [{ timestamp: candela(visto.uscita.t), value: visto.uscita.p }] : [{ timestamp: a - d, value: b.at(-1)!.close }])],
        extendData: { trade: visto, scelto: t.id === scelto, decimali: this.decimali } satisfies DatiTrade,
        onClick: () => muovi({ tradeScelto: t.id }),
      };
    }) as never);
    const t = lista.find((x) => x.id === scelto);
    // sul giornaliero le candele contengono anche ore in cui il trade non c'era: il numero sarebbe falso
    const e = t && !t.senzaOra && !this.replay && DURATA[this.periodo] * 3 <= (t.uscita?.t ?? 0) - t.entrata.t ? escursioni(t, b, d) : null;
    if (t && this.i === ora().attiva) muovi({ escursione: e && { id: t.id, ...e } });
    const c = t && !t.senzaOra && b.findLast((x) => x.timestamp <= t.entrata.t);
    // un prezzo fuori dalle candele (split, altro strumento, fuso sbagliato) va detto: il segno sarebbe nel posto sbagliato
    if (t && c && this.detto !== t.id && (t.entrata.p > c.high * 1.005 || t.entrata.p < c.low * 0.995)) {
      this.detto = t.id;
      messaggio('Il prezzo di questo trade non sta nelle candele di quel momento. Controlla il fuso scelto nell\'importazione, o se c\'è stato uno split.');
    }
  }

  avvisi() {
    this.chart.removeOverlay({ groupId: 'avvisi' });
    if (this.replay || !this.barre().length) return;
    for (const a of ora().avvisi) {
      if (a.simbolo !== this.simbolo || a.scattato) continue;
      this.chart.createOverlay({
        name: 'ggAvviso', groupId: 'avvisi', id: `a-${a.id}`, points: [{ value: a.prezzo }], extendData: { prezzo: a.prezzo, decimali: this.decimali },
        onPressedMoveEnd: (e) => {
          const prezzo = e.overlay.points[0].value;
          const p = this.barre().at(-1)?.close;
          if (prezzo != null && p != null) cambia((s) => ({ avvisi: s.avvisi.map((x) => (x.id === a.id ? { ...x, prezzo, da: p < prezzo ? 'sotto' : 'sopra' } : x)) }));
        },
        onRightClick: () => cambia((s) => ({ avvisi: s.avvisi.filter((x) => x.id !== a.id) })),
      });
    }
  }

  // ─── replay ─────────────────────────────────────────────────────────────────
  /** Riparte da un istante: le candele dopo spariscono e tornano una alla volta. */
  avviaReplay(t: number) {
    const tutte = (this.replay?.tutte ?? this.chart.getDataList()).slice();
    let i = tutte.findIndex((b) => b.timestamp > t) - 1;
    if (i < 0) i = tutte.length - 2;
    if (i < 1) return messaggio('Servono più candele prima di questo punto.');
    this.fermaOrologio();
    this.replay = { tutte, i };
    muovi({ replay: { cella: this.i, fase: 'attivo', gioca: false, velocita: adesso().replay?.velocita ?? 1, ora: tutte[i].timestamp, chiusi: [] } });
    this.chart.resetData();
    this.dopoDati();
    this.avvisa(null);
  }
  passoReplay() {
    const r = this.replay;
    if (!r) return;
    if (r.i >= r.tutte.length - 1) {
      this.fermaOrologio();
      return muovi((v) => ({ replay: v.replay && { ...v.replay, gioca: false, fine: true } }));
    }
    const b = r.tutte[++r.i];
    this.spingi?.(b);
    this.trade();
    muovi((v) => ({ replay: v.replay && { ...v.replay, ora: b.timestamp, fine: r.i >= r.tutte.length - 1 } }));
  }
  passoIndietro() {
    const r = this.replay;
    if (!r || r.i < 2) return;
    // con una posizione aperta tornare indietro vorrebbe dire sapere già come va
    if (adesso().replay?.posizione) return messaggio('Chiudi la posizione prima di tornare indietro.');
    r.i--;
    this.chart.resetData();
    this.dopoDati();
    muovi((v) => ({ replay: v.replay && { ...v.replay, ora: r.tutte[r.i].timestamp, fine: false } }));
  }
  giocaReplay(gioca: boolean, velocita = adesso().replay?.velocita ?? 1) {
    this.fermaOrologio();
    if (!this.replay) return;
    muovi((v) => ({ replay: v.replay && { ...v.replay, gioca, velocita } }));
    if (gioca) this.replay.orologio = setInterval(() => this.passoReplay(), 1000 / velocita);
  }
  private fermaOrologio() { clearInterval(this.replay?.orologio); }
  esciReplay(ridisegna = true) {
    this.fermaOrologio();
    const era = this.replay;
    this.replay = null;
    if (adesso().replay?.cella === this.i) muovi({ replay: null });
    if (era && ridisegna) this.chart.resetData();
  }
  /** Compra, vendi o chiudi al prezzo della candela a cui è fermo il replay. */
  ordine(cosa: 'long' | 'short' | 'chiudi') {
    const r = this.replay;
    const v = adesso().replay;
    if (!r || !v) return;
    const b = r.tutte[r.i];
    if (cosa !== 'chiudi') {
      if (!v.posizione) muovi({ replay: { ...v, posizione: { lato: cosa, prezzo: b.close, t: b.timestamp } } });
      return;
    }
    if (!v.posizione) return;
    const { lato, prezzo, t } = v.posizione;
    const perc = ((b.close - prezzo) / prezzo) * 100 * (lato === 'long' ? 1 : -1);
    cambia((s) => ({ trade: [...s.trade, { id: nuovoId(), simbolo: this.simbolo, lato, quantita: 1, entrata: { t, p: prezzo }, uscita: { t: b.timestamp, p: b.close }, commissioni: 0, origine: 'prova' }] }));
    muovi({ replay: { ...v, posizione: undefined, chiusi: [...v.chiusi, perc] } });
  }
  get inReplay() { return !!this.replay; }

  istanteDa(x: number, y: number): number | undefined {
    return (this.chart.convertFromPixel([{ x, y }], { paneId: 'candle_pane' }) as { timestamp?: number }[])[0]?.timestamp;
  }

  foto(): string {
    return this.chart.getConvertPictureUrl(true, 'png', ora().tema === 'scuro' ? '#0F0F11' : '#FFFFFF');
  }
  get nomeFonte() { return this.fonte?.nome; }
}
