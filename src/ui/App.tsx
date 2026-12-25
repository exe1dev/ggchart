import { haChiave } from '../dati/gestore';
import { Bell, Bookmark, Camera, ChartCandlestick, Check, Eye, EyeOff, PenLine, SlidersHorizontal, Trash2, ChevronLeft, ChevronRight, Columns2, Equal, Grid2x2, List, Magnet, Menu, Minus, MousePointer2, MoveUpRight, Pause, Play, RectangleHorizontal, Rewind, Ruler, Search, Settings, Slash, Square, Target, Type, Undo2, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { esegui, iniziaDisegno, iniziaReplay } from '../azioni';
import { STRUMENTI } from '../comandi';
import { limiti, seguiConsumo } from '../dati/gestore';
import { PERIODI } from '../dati/tipi';
import { attivo, grafici } from '../grafico/controllo';
import { adesso, cambia, cambiaCella, muovi, usaStato, usaVivo, type Pannello } from '../stato';
import { Cella } from './Cella';
import { Comandi } from './Comandi';
import { Aiuto, Importa, Impostazioni, Indicatori } from './Finestre';
import { Avvisi, Lista, Prezzi, Trades } from './Pannelli';

/** la pagina di prova: niente rete, quindi niente chiavi */
/** la versione che vive dentro il sito di GG Tracker */
const SITO = import.meta.env.MODE === 'sito';
export const ANTEPRIMA = import.meta.env.MODE === 'anteprima';

const ICONE: Record<string, LucideIcon> = {
  segment: Slash, rayLine: MoveUpRight, horizontalStraightLine: Minus, verticalStraightLine: Minus, parallelStraightLine: Equal, ggRettangolo: RectangleHorizontal,
  fibonacciLine: Menu, ggPosizione: Target, ggMisura: Ruler, simpleAnnotation: Type,
};

function usaTasti() {
  useEffect(() => {
    const giu = (e: KeyboardEvent) => {
      const v = adesso();
      const scrive = (e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]');
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return muovi({ finestra: 'comandi', testoComandi: '' }); }
      if (e.key === 'Escape') {
        if (v.finestra === 'comandi') return muovi({ finestra: null });
        if (v.finestra) return;
        attivo()?.annullaDisegno();
        if (v.replay?.fase === 'scegli') muovi({ replay: null });
        return muovi({ strumento: null });
      }
      if (scrive || v.finestra) return;
      const g = attivo();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return g?.annullaUltimo(); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && v.disegnoScelto) { e.preventDefault(); return grafici.get(v.disegnoScelto.cella)?.togliDisegno(v.disegnoScelto.id); }
      if (e.altKey && !e.ctrlKey) {
        const s = STRUMENTI.find((x) => x.tasto && e.code === `Key${x.tasto}`);
        if (s) { e.preventDefault(); return iniziaDisegno(s.tipo); }
        return;
      }
      if (v.replay?.fase === 'attivo') {
        const r = grafici.get(v.replay.cella);
        if (e.code === 'Space') { e.preventDefault(); return r?.giocaReplay(!v.replay.gioca); }
        if (e.key === 'ArrowRight' && !e.shiftKey) { e.preventDefault(); return r?.passoReplay(); }
        if (e.key === 'ArrowLeft' && !e.shiftKey) { e.preventDefault(); return r?.passoIndietro(); }
      }
      // si scrive e basta: la prima lettera apre la ricerca con dentro quella lettera
      if (!e.ctrlKey && !e.metaKey && /^[a-z0-9/]$/i.test(e.key)) { e.preventDefault(); muovi({ finestra: 'comandi', testoComandi: e.key }); }
    };
    addEventListener('keydown', giu);
    return () => removeEventListener('keydown', giu);
  }, []);
}

function Consumo() {
  const i = usaStato((s) => s.impostazioni);
  const testo = useSyncExternalStore(seguiConsumo, () => [
    i.chiavi.twelve && `Twelve Data: ${limiti.twelve.alMinuto - limiti.twelve.libere}/${limiti.twelve.alMinuto} al minuto${limiti.twelve.alGiorno < Infinity ? `, ${limiti.twelve.oggi}/${limiti.twelve.alGiorno} oggi` : ''}`,
    i.chiavi.massive && `Massive: ${limiti.massive.alMinuto - limiti.massive.libere}/${limiti.massive.alMinuto} al minuto`,
    limiti.twelve.inAttesa + limiti.massive.inAttesa > 1 && `${limiti.twelve.inAttesa + limiti.massive.inAttesa} richieste in fila`,
  ].filter(Boolean).join(' · '));
  if (ANTEPRIMA) return <span>Anteprima con prezzi simulati. Quelli veri si collegano nell'app sul computer.</span>;
  if (!i.chiavi.twelve && !i.chiavi.massive) return <span>Stai usando dati simulati. <button className="link" onClick={() => muovi({ finestra: 'impostazioni' })}>Collega i prezzi veri</button></span>;
  return <span>{testo}</span>;
}

function BarraReplay() {
  const r = usaVivo((v) => v.replay);
  const fuso = usaStato((s) => s.fuso);
  const ultimo = r?.posizione ? grafici.get(r.cella)?.barre().at(-1)?.close : undefined;
  if (r?.fase !== 'attivo') return null;
  const g = grafici.get(r.cella);
  const perc = r.posizione && ultimo != null ? ((ultimo - r.posizione.prezzo) / r.posizione.prezzo) * 100 * (r.posizione.lato === 'long' ? 1 : -1) : null;
  return (
    <div className="replay" role="toolbar" aria-label="Replay">
      <span className="num">{r.ora && new Intl.DateTimeFormat('it-IT', { timeZone: fuso, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(r.ora)}</span>
      <button className="icona" aria-label="Una candela indietro" title="Freccia sinistra" onClick={() => g?.passoIndietro()}><ChevronLeft size={18} /></button>
      <button className="icona grande" aria-label={r.gioca ? 'Ferma' : 'Avvia'} title="Spazio" disabled={r.fine} onClick={() => g?.giocaReplay(!r.gioca)}>{r.gioca ? <Pause size={18} /> : <Play size={18} />}</button>
      <button className="icona" aria-label="Una candela avanti" title="Freccia destra" disabled={r.fine} onClick={() => g?.passoReplay()}><ChevronRight size={18} /></button>
      <select value={r.velocita} aria-label="Velocità" onChange={(e) => g?.giocaReplay(r.gioca, +e.target.value)}>{[1, 2, 5, 10, 20].map((v) => <option key={v} value={v}>{v} al sec</option>)}</select>
      <i />
      {r.posizione ? (
        <>
          <span>{r.posizione.lato === 'long' ? 'Long' : 'Short'} <span className={`num ${perc! >= 0 ? 'su' : 'giu'}`}>{perc! >= 0 ? '+' : ''}{perc!.toFixed(2)}%</span></span>
          <button className="tasto pieno" onClick={() => g?.ordine('chiudi')}>Chiudi</button>
        </>
      ) : (
        <>
          <button className="tasto" onClick={() => g?.ordine('long')}>Long</button>
          <button className="tasto" onClick={() => g?.ordine('short')}>Short</button>
          {r.chiusi.length > 0 && <span className="muto">{r.chiusi.length} di prova, {r.chiusi.filter((x) => x > 0).length} vinti</span>}
        </>
      )}
      {r.fine && <span className="muto">Sei arrivato all'ultima candela</span>}
      <i />
      <button className="icona" aria-label="Esci dal replay" onClick={() => g?.esciReplay()}><X size={18} /></button>
    </div>
  );
}

/** Un bottone che apre un piccolo menu; si chiude cliccando fuori o con Esc. */
function Tendina({ etichetta, icona, children }: { etichetta: string; icona: ReactNode; children: (chiudi: () => void) => ReactNode }) {
  const [aperta, setAperta] = useState(false);
  const dom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aperta) return;
    const fuori = (e: PointerEvent) => { if (!dom.current?.contains(e.target as Node)) setAperta(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setAperta(false); } };
    addEventListener('pointerdown', fuori);
    addEventListener('keydown', esc, true);
    return () => { removeEventListener('pointerdown', fuori); removeEventListener('keydown', esc, true); };
  }, [aperta]);
  return (
    <div className="tendina" ref={dom}>
      <button className="icona" title={etichetta} aria-label={etichetta} aria-haspopup="menu" aria-expanded={aperta} onClick={() => setAperta(!aperta)}>{icona}</button>
      {aperta && <div className="menu" role="menu">{children(() => setAperta(false))}</div>}
    </div>
  );
}

const TIPI = [['candle_solid', 'Candele piene'], ['candle_stroke', 'Candele vuote'], ['ohlc', 'Barre'], ['area', 'Linea con area']] as const;
const SCALE = [['normal', 'Normale'], ['logarithm', 'Logaritmica'], ['percentage', 'In percentuale']] as const;

function MenuGrafico() {
  const cella = usaStato((s) => s.celle[s.attiva]);
  const voce = (acceso: boolean, testo: string, fai: () => void) => <button key={testo} role="menuitemradio" aria-checked={acceso} onClick={fai}><span>{testo}</span>{acceso && <Check size={15} />}</button>;
  return (
    <Tendina etichetta="Tipo di grafico e scala" icona={<SlidersHorizontal size={17} />}>
      {() => (
        <>
          <p>Grafico</p>
          {TIPI.map(([t, n]) => voce((cella.tipo ?? 'candle_solid') === t, n, () => esegui({ fai: 'tipo', tipo: t })))}
          <p>Scala dei prezzi</p>
          {SCALE.map(([t, n]) => voce((cella.scala ?? 'normal') === t, n, () => esegui({ fai: 'scala', scala: t })))}
        </>
      )}
    </Tendina>
  );
}

function MenuSpazi() {
  const spazi = usaStato((s) => s.spazi);
  const [nome, setNome] = useState('');
  return (
    <Tendina etichetta="Spazi salvati" icona={<Bookmark size={17} />}>
      {(chiudi) => (
        <>
          <p>Spazi salvati</p>
          {spazi.map((s) => (
            <div key={s.nome} className="voce-doppia">
              <button role="menuitem" onClick={() => { esegui({ fai: 'apri-spazio', nome: s.nome }); chiudi(); }}><span>{s.nome}</span><small className="muto">{s.disposizione === 1 ? '1 grafico' : `${s.disposizione} grafici`}</small></button>
              <button className="icona" aria-label={`Togli lo spazio ${s.nome}`} onClick={() => esegui({ fai: 'togli-spazio', nome: s.nome })}><Trash2 size={14} /></button>
            </div>
          ))}
          {!spazi.length && <p className="nota">Uno spazio ricorda simboli, timeframe e indicatori di tutti i grafici aperti.</p>}
          <form onSubmit={(e) => { e.preventDefault(); if (nome.trim()) { esegui({ fai: 'salva-spazio', nome }); setNome(''); chiudi(); } }}>
            <input value={nome} maxLength={30} placeholder="Nome dello spazio" aria-label="Nome del nuovo spazio" onChange={(e) => setNome(e.target.value)} />
            <button className="tasto pieno" disabled={!nome.trim()}>Salva</button>
          </form>
        </>
      )}
    </Tendina>
  );
}

const PANNELLI: { id: Exclude<Pannello, null>; titolo: string; icona: LucideIcon }[] = [
  { id: 'lista', titolo: 'Lista', icona: List }, { id: 'trade', titolo: 'I tuoi trade', icona: ChartCandlestick }, { id: 'avvisi', titolo: 'Avvisi', icona: Bell },
];

export function App() {
  usaTasti();
  const { disposizione, attiva, pannello, tema, magnete, benvenuto, mirinoInsieme, disegniNascosti } = usaStato((s) => s);
  const disegnaAperto = usaVivo((v) => v.disegnaAperto);
  const cella = usaStato((s) => s.celle[s.attiva]);
  const finestra = usaVivo((v) => v.finestra);
  const strumento = usaVivo((v) => v.strumento);
  const replay = usaVivo((v) => v.replay);
  const messaggi = usaVivo((v) => v.messaggi);
  useEffect(() => { document.documentElement.dataset.tema = tema; }, [tema]);

  return (
    <div className="app">
      <Prezzi />
      <header className="testa">
        {SITO ? <a className="marchio" href="/" title="Torna a GG Tracker"><img src="./logo.svg" alt="GG Tracker" width={30} height={30} /></a> : <img className="marchio" src="./logo.svg" alt="GG Chart" width={30} height={30} />}
        <button className="cerca" onClick={() => muovi({ finestra: 'comandi', testoComandi: '' })}><Search size={15} /><span>Scrivi un simbolo o un comando</span><kbd>Ctrl K</kbd></button>
        <div className="barra2">
          <nav className="periodi" aria-label="Timeframe">
            {PERIODI.map((p) => <button key={p} aria-pressed={cella.periodo === p} onClick={() => cambiaCella(attiva, { periodo: p })}>{p}</button>)}
          </nav>
          <button className="tasto piatto" onClick={() => muovi({ finestra: 'indicatori' })}>Indicatori</button>
          <button className="tasto piatto" aria-pressed={!!replay} onClick={iniziaReplay}><Rewind size={15} /> Replay</button>
          <MenuGrafico />
        </div>
        <span className="molla" />
        <MenuSpazi />
        <div className="segmenti" role="group" aria-label="Quanti grafici">
          {([[1, Square], [2, Columns2], [4, Grid2x2]] as const).map(([n, I]) => <button key={n} aria-pressed={disposizione === n} aria-label={n === 1 ? 'Un grafico' : `${n} grafici`} title={n === 1 ? 'Un grafico' : `${n} grafici`} onClick={() => esegui({ fai: 'dividi', n })}><I size={15} /></button>)}
        </div>
        <button className="icona" title="Salva immagine" aria-label="Salva immagine" onClick={() => esegui({ fai: 'foto' })}><Camera size={17} /></button>
        <button className="icona" title="Impostazioni" aria-label="Impostazioni" onClick={() => muovi({ finestra: 'impostazioni' })}><Settings size={17} /></button>
      </header>

      <div className="mezzo">
        <div className={`strumenti disegni${disegnaAperto || strumento ? ' aperti' : ''}`} role="toolbar" aria-label="Disegni" aria-orientation="vertical">
          <button className="icona" aria-label="Muovi il grafico" title="Muovi il grafico" aria-pressed={!strumento} onClick={() => { attivo()?.annullaDisegno(); muovi({ strumento: null }); }}><MousePointer2 size={17} /></button>
          <hr />
          {STRUMENTI.map((s) => {
            const I = ICONE[s.tipo];
            const acceso = strumento === s.tipo || (s.tipo === 'simpleAnnotation' && strumento === 'testo?');
            return <button key={s.tipo} className="icona" aria-label={s.titolo} title={s.tasto ? `${s.titolo} (Alt ${s.tasto})` : s.titolo} aria-pressed={acceso} onClick={() => { if (acceso) { attivo()?.annullaDisegno(); muovi({ strumento: null }); } else iniziaDisegno(s.tipo); }}><I size={17} style={{ rotate: s.tipo === 'verticalStraightLine' ? '90deg' : s.tipo === 'parallelStraightLine' ? '-30deg' : undefined }} /></button>;
          })}
          <hr />
          <button className="icona" aria-label="Magnete" title="Magnete: aggancia i disegni alle candele" aria-pressed={magnete} onClick={() => cambia({ magnete: !magnete })}><Magnet size={17} /></button>
          <button className="icona" aria-label={disegniNascosti ? 'Mostra i disegni' : 'Nascondi i disegni'} title={disegniNascosti ? 'Mostra i disegni' : 'Nascondi i disegni'} aria-pressed={disegniNascosti} onClick={() => esegui({ fai: 'nascondi-disegni' })}>{disegniNascosti ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          <button className="icona" aria-label="Annulla l'ultimo disegno" title="Annulla l'ultimo disegno (Ctrl Z)" onClick={() => attivo()?.annullaUltimo()}><Undo2 size={17} /></button>
        </div>

        <main className={`griglia g${disposizione}`}>
          {Array.from({ length: disposizione }, (_, i) => <Cella key={i} i={i} />)}
          <BarraReplay />
        </main>

        {pannello && (
          <aside className="pannello" aria-label={PANNELLI.find((p) => p.id === pannello)!.titolo}>
            <header className="fila spazio"><h2>{PANNELLI.find((p) => p.id === pannello)!.titolo}</h2><button className="icona solo-telefono" aria-label="Chiudi" onClick={() => cambia({ pannello: null })}><X size={18} /></button></header>
            {pannello === 'lista' ? <Lista /> : pannello === 'trade' ? <Trades /> : <Avvisi />}
          </aside>
        )}
        <div className="strumenti pannelli" role="toolbar" aria-label="Pannelli" aria-orientation="vertical">
          <button className="icona solo-telefono" title="Disegna" aria-label="Disegna" aria-pressed={disegnaAperto || !!strumento} onClick={() => { if (strumento) { attivo()?.annullaDisegno(); muovi({ strumento: null, disegnaAperto: false }); } else { muovi({ disegnaAperto: !disegnaAperto }); if (pannello) cambia({ pannello: null }); } }}><PenLine size={18} /><span>Disegna</span></button>
          {PANNELLI.map((p) => <button key={p.id} className="icona" title={p.titolo} aria-label={p.titolo} aria-pressed={pannello === p.id} onClick={() => { cambia({ pannello: pannello === p.id ? null : p.id }); muovi({ disegnaAperto: false }); }}><p.icona size={18} /><span>{p.id === 'trade' ? 'Trade' : p.titolo}</span></button>)}
        </div>
      </div>

      <footer className="piede">
        <Consumo />
        <span className="molla" />
        {disposizione > 1 && <label className="spunta"><input type="checkbox" checked={mirinoInsieme} onChange={(e) => cambia({ mirinoInsieme: e.target.checked })} /> Mirino insieme</label>}
        <button className="link" onClick={() => muovi({ finestra: 'aiuto' })}>Tasti rapidi</button>
      </footer>

      {finestra === 'comandi' && <Comandi />}
      {finestra === 'impostazioni' && <Impostazioni />}
      {finestra === 'importa' && <Importa />}
      {finestra === 'indicatori' && <Indicatori />}
      {finestra === 'aiuto' && <Aiuto />}
      {benvenuto && !finestra && !haChiave() && (
        <div className="benvenuto" role="dialog" aria-label="Benvenuto in GG Chart">
          <h2>Scrivi, e il grafico risponde</h2>
          <p>Prova adesso: premi <kbd>5</kbd> e Invio per il timeframe a 5 minuti, o scrivi <kbd>ema 50</kbd>.</p>
          <p className="muto">I prezzi che vedi sono simulati. {ANTEPRIMA ? 'Quelli veri si collegano nell\'app sul computer, con la tua chiave.' : 'Per quelli veri serve una chiave personale di Twelve Data o Massive.'}</p>
          <div className="fila">
            {!ANTEPRIMA && <button className="tasto pieno" onClick={() => { cambia({ benvenuto: false }); muovi({ finestra: 'impostazioni' }); }}>Collega i prezzi veri</button>}
            <button className="tasto" onClick={() => cambia({ benvenuto: false })}>{ANTEPRIMA ? 'Ho capito' : 'Resto sui simulati'}</button>
          </div>
        </div>
      )}
      <div className="messaggi" role="status">{messaggi.map((m) => <p key={m.id}>{m.testo}</p>)}</div>
    </div>
  );
}
