import type { Azione } from './comandi';
import { svuotaCandele } from './dati/archivio';
import { cerca, configura, haChiave } from './dati/gestore';
import { leggibile } from './dati/simboli';
import type { Periodo } from './dati/tipi';
import { attivo, grafici } from './grafico/controllo';
import { adesso, cambia, cambiaCella, messaggio, muovi, nuovoId, ora, type Stato } from './stato';
import { impronta, leggiCsv } from './trade/csv';
import { tradeDaLink } from './trade/da-link';
import type { Trade } from './trade/trade';

export function apriSimbolo(simbolo: string, periodo?: Periodo) {
  const { attiva, celle } = ora();
  cambiaCella(attiva, { simbolo, periodo: periodo ?? celle[attiva].periodo, ancora: undefined });
}

export function mettiAvviso(prezzo: number) {
  const { celle, attiva } = ora();
  const simbolo = celle[attiva].simbolo;
  const ultimo = attivo()?.barre().at(-1)?.close;
  if (ultimo == null) return messaggio('Aspetta che il grafico abbia un prezzo.');
  cambia((s) => ({ avvisi: [...s.avvisi, { id: nuovoId(), simbolo, prezzo, da: ultimo < prezzo ? 'sotto' : 'sopra' }] }));
  if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
  messaggio(`Avviso su ${leggibile(simbolo)}. Suona solo con l'app aperta.`);
}

/** Un trade dell'elenco: il grafico va al suo simbolo, al suo momento, col timeframe giusto. */
export function vaiAlTrade(t: Trade) {
  const { attiva, celle } = ora();
  const c = celle[attiva];
  const durata = (t.uscita?.t ?? Date.now()) - t.entrata.t;
  const h = durata / 3_600_000;
  const periodo: Periodo = t.senzaOra ? '1D' : h < 1.5 ? '1m' : h < 8 ? '5m' : h < 30 ? '15m' : h < 240 ? '1h' : '1D';
  const meta = t.entrata.t + durata / 2;
  muovi({ tradeScelto: t.id });
  const g = attivo();
  const b = g?.barre();
  // se il trade è già nelle candele aperte, basta spostarsi: niente chiamate
  if (g && !g.inReplay && c.simbolo === t.simbolo && c.periodo === periodo && b?.length && b[0].timestamp <= t.entrata.t && b.at(-1)!.timestamp >= t.entrata.t) return g.centra(meta);
  const recente = Date.now() - t.entrata.t < 2 * 86_400_000;
  cambiaCella(attiva, { simbolo: t.simbolo, periodo, ancora: recente ? undefined : Math.round(meta) });
}

export function importaCsv(testo: string, fuso: string): string {
  const e = leggiCsv(testo, fuso);
  const ci = new Set(ora().trade.map(impronta));
  const nuovi = e.trade.filter((t) => { const k = impronta(t); if (ci.has(k)) return false; ci.add(k); return true; });
  cambia((s) => ({ trade: [...s.trade, ...nuovi], pannello: 'trade' }));
  const doppi = e.trade.length - nuovi.length;
  return [
    `${nuovi.length} trade importati.`,
    doppi ? `${doppi} c'erano già.` : '',
    e.scartate.length ? `${e.scartate.length} righe saltate: riga ${e.scartate[0].riga}, ${e.scartate[0].motivo}.` : '',
    e.senzaOra ? `${e.senzaOra} senza orario: si vedono sul giornaliero.` : '',
    e.dateAmbigue ? 'Le date sono lette come giorno/mese.' : '',
  ].filter(Boolean).join(' ');
}

/** «#trade?simbolo=…»: apre il grafico su quel trade. Se c'è già non lo ripete. */
export function apriDaLink(indirizzo: string) {
  if (!indirizzo.startsWith('#trade?')) return;
  try {
    const nuovo: Trade = { ...tradeDaLink(indirizzo), id: nuovoId() };
    const gia = ora().trade.find((t) => impronta(t) === impronta(nuovo));
    cambia((s) => ({ trade: gia ? s.trade : [...s.trade, nuovo], pannello: 'trade', mostraTrade: true, benvenuto: false }));
    if (!gia) messaggio('Trade aggiunto ai tuoi.');
    vaiAlTrade(gia ?? nuovo);
  } catch (e) {
    messaggio(`Non riesco ad aprire il trade. ${e instanceof Error ? e.message : ''}`);
  }
}

export function salvaFile(nome: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
export function salvaCopia() {
  const { impostazioni, ...resto } = ora();
  // le chiavi non escono mai dal computer
  const copia = { ggchart: 1, creata: new Date().toISOString(), stato: { ...resto, impostazioni: { ...impostazioni, chiavi: undefined } } };
  salvaFile(`gg-chart-${new Date().toISOString().slice(0, 10)}.json`, new Blob([JSON.stringify(copia, null, 1)], { type: 'application/json' }));
}
export function rimettiCopia(testo: string) {
  const j = JSON.parse(testo) as { ggchart?: number; stato?: Partial<Stato> };
  if (j.ggchart !== 1 || !j.stato || !Array.isArray(j.stato.trade) || !Array.isArray(j.stato.celle) || j.stato.celle.length !== 4) throw new Error('Questo file non è una copia di GG Chart.');
  cambia((s) => ({ ...s, ...j.stato, impostazioni: { ...s.impostazioni, ...j.stato!.impostazioni, chiavi: s.impostazioni.chiavi } }));
}

async function foto(appunti = false) {
  const g = attivo();
  if (!g) return;
  const r = await fetch(g.foto());
  if (appunti) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': r.blob() })]);
      return messaggio('Grafico copiato: incollalo dove vuoi.');
    } catch {
      return messaggio('Questo browser non lascia copiare le immagini. Usa «Salva immagine».');
    }
  }
  const c = ora().celle[ora().attiva];
  salvaFile(`gg-chart-${leggibile(c.simbolo).replace('/', '')}-${c.periodo}.png`, await r.blob());
  if (g.nomeFonte === 'massive' || g.nomeFonte === 'twelve') messaggio('Immagine salvata per te. I piani personali non permettono di pubblicare i loro dati.');
}

export function esegui(a: Azione) {
  const { attiva, celle } = ora();
  const g = attivo();
  switch (a.fai) {
    case 'apri': return apriSimbolo(a.simbolo, a.periodo);
    case 'periodo': return cambiaCella(attiva, { periodo: a.periodo });
    case 'indicatore': return cambiaCella(attiva, { indicatori: [...celle[attiva].indicatori, { nome: a.nome, parametri: a.parametri }] });
    case 'strumento': return iniziaDisegno(a.tipo);
    case 'avviso': return mettiAvviso(a.prezzo);
    case 'livello': return g?.livello(a.prezzo);
    case 'vai': return cambiaCella(attiva, { ancora: a.t });
    case 'dividi': return cambia({ disposizione: a.n, attiva: Math.min(attiva, a.n - 1) });
    case 'tipo': return cambiaCella(attiva, { tipo: a.tipo });
    case 'scala': return cambiaCella(attiva, { scala: a.scala });
    case 'salva-spazio': {
      const nome = a.nome.trim().slice(0, 30);
      if (!nome) return;
      cambia((s) => ({ spazi: [...s.spazi.filter((x) => x.nome.toLowerCase() !== nome.toLowerCase()), { nome, celle: s.celle.map((c) => ({ ...c, ancora: undefined })), disposizione: s.disposizione }] }));
      return messaggio(`Spazio «${nome}» salvato. Per riaprirlo scrivi il suo nome.`);
    }
    case 'apri-spazio': {
      const sp = ora().spazi.find((x) => x.nome === a.nome);
      if (!sp) return;
      if (adesso().replay) { grafici.get(adesso().replay!.cella)?.esciReplay(); muovi({ replay: null }); }
      return cambia({ celle: sp.celle, disposizione: sp.disposizione, attiva: 0 });
    }
    case 'togli-spazio': return cambia((s) => ({ spazi: s.spazi.filter((x) => x.nome !== a.nome) }));
    case 'nascondi-disegni': return cambia((s) => ({ disegniNascosti: !s.disegniNascosti }));
    case 'togli-disegni': {
      const sim = celle[attiva].simbolo;
      const n = ora().disegni[sim]?.length ?? 0;
      if (!n) return messaggio('Su questo simbolo non ci sono disegni.');
      cambia((s) => ({ disegni: { ...s.disegni, [sim]: [] } }));
      return messaggio(`${n} disegni tolti da ${leggibile(sim)}.`);
    }
    case 'copia-foto': return void foto(true);
    case 'replay': return iniziaReplay();
    case 'oggi': return celle[attiva].ancora ? cambiaCella(attiva, { ancora: undefined }) : g?.adOggi();
    case 'foto': return void foto();
    case 'tema': return cambia((s) => ({ tema: s.tema === 'scuro' ? 'chiaro' : 'scuro' }));
    case 'salva-copia': return salvaCopia();
    case 'ricarica': return void svuotaCandele(`${celle[attiva].simbolo}|`).then(() => g?.ricarica());
    case 'impostazioni': case 'importa': case 'indicatori': case 'aiuto': return muovi({ finestra: a.fai });
  }
}

export function iniziaDisegno(tipo: string) {
  if (tipo === 'simpleAnnotation') {
    muovi({ strumento: 'testo?' });
    return;
  }
  attivo()?.disegna(tipo);
}

export function iniziaReplay() {
  const { attiva } = ora();
  if (adesso().replay) { grafici.get(adesso().replay!.cella)?.esciReplay(); muovi({ replay: null }); return; }
  attivo()?.annullaDisegno();
  muovi({ strumento: null, replay: { cella: attiva, fase: 'scegli', gioca: false, velocita: 1, chiusi: [] } });
}

let audio: AudioContext | undefined;
function suona() {
  audio ??= new AudioContext();
  [660, 880].forEach((f, i) => {
    const o = audio!.createOscillator();
    const v = audio!.createGain();
    o.frequency.value = f;
    v.gain.setValueAtTime(0.0001, audio!.currentTime + i * 0.16);
    v.gain.exponentialRampToValueAtTime(0.2, audio!.currentTime + i * 0.16 + 0.02);
    v.gain.exponentialRampToValueAtTime(0.0001, audio!.currentTime + i * 0.16 + 0.3);
    o.connect(v).connect(audio!.destination);
    o.start(audio!.currentTime + i * 0.16);
    o.stop(audio!.currentTime + i * 0.16 + 0.32);
  });
}

/** Un prezzo nuovo: quali avvisi ha raggiunto. */
export function controllaAvvisi(simbolo: string, prezzo: number) {
  const scattati = ora().avvisi.filter((a) => !a.scattato && a.simbolo === simbolo && (a.da === 'sotto' ? prezzo >= a.prezzo : prezzo <= a.prezzo));
  if (!scattati.length) return;
  const id = new Set(scattati.map((a) => a.id));
  cambia((s) => ({ avvisi: s.avvisi.map((a) => (id.has(a.id) ? { ...a, scattato: Date.now() } : a)) }));
  for (const a of scattati) {
    const t = `${leggibile(simbolo)} ha raggiunto ${a.prezzo}`;
    messaggio(t);
    if ('Notification' in window && Notification.permission === 'granted') new Notification('GG Chart', { body: t, icon: './icone/icona-192.png' });
  }
  suona();
}

export function applicaImpostazioni() {
  configura(ora().impostazioni);
  grafici.forEach((g) => g.ricarica());
}

/**
 * La porta per la skill e per Claude: gli stessi comandi della riga di ricerca.
 * Le chiavi non passano mai di qui.
 */
declare global { interface Window { ggchart: typeof porta } }
export const porta = {
  versione: 1,
  esegui,
  cerca,
  stato() {
    const s = ora();
    const c = s.celle[s.attiva];
    return { grafico: c, prezzo: adesso().prezzi[c.simbolo]?.ultimo, disegni: s.disegni[c.simbolo] ?? [], avvisi: s.avvisi, dati: haChiave() ? grafici.get(s.attiva)?.nomeFonte : 'esempio' };
  },
  /** le candele aperte adesso, per ragionarci sopra senza riscaricarle */
  barre: () => attivo()?.barre() ?? [],
  trade: () => ora().trade,
  apriTrade: (parametri: Record<string, string>) => apriDaLink(`#trade?${new URLSearchParams(parametri)}`),
  importaTrade: (csv: string) => importaCsv(csv, ora().fuso),
};
