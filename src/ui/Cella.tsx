import { useEffect, useRef, useState } from 'react';
import { esegui, iniziaDisegno, mettiAvviso } from '../azioni';
import { STRUMENTI } from '../comandi';
import { leggibile } from '../dati/simboli';
import type { StatoVivo } from '../dati/tipi';
import { COLORI } from '../grafico/figure';
import { Controllo, grafici, type Avviso } from '../grafico/controllo';
import { adesso, cambia, muovi, usaStato, usaVivo } from '../stato';

const VIVO: Record<StatoVivo, string> = { vivo: 'Dal vivo', ritardo: 'In ritardo', collegamento: 'Mi collego…', fermo: 'Non dal vivo' };

export function Cella({ i }: { i: number }) {
  const dom = useRef<HTMLDivElement>(null);
  const cella = usaStato((s) => s.celle[i]);
  const attiva = usaStato((s) => s.attiva === i);
  const sola = usaStato((s) => s.disposizione === 1);
  const disegni = usaStato((s) => s.disegni[cella.simbolo]);
  const avvisi = usaStato((s) => s.avvisi);
  const trade = usaStato((s) => s.trade);
  const mostraTrade = usaStato((s) => s.mostraTrade);
  const conto = usaStato((s) => s.conto);
  const tema = usaStato((s) => s.tema);
  const quattro = usaStato((s) => s.disposizione === 4);
  const fuso = usaStato((s) => s.fuso);
  const magnete = usaStato((s) => s.magnete);
  const tradeScelto = usaVivo((v) => v.tradeScelto);
  const replay = usaVivo((v) => (v.replay?.cella === i ? v.replay.fase : null));
  const strumento = usaVivo((v) => v.strumento);
  const scelto = usaVivo((v) => (v.disegnoScelto?.cella === i ? v.disegnoScelto.id : null));
  const prezzo = usaVivo((v) => v.prezzi[cella.simbolo]);
  const [avviso, setAvviso] = useState<Avviso | null>(null);
  const [vivo, setVivo] = useState<StatoVivo>('fermo');
  const [menu, setMenu] = useState<{ x: number; y: number; prezzo: number; t?: number } | null>(null);

  useEffect(() => {
    const g = new Controllo(i, dom.current!, setAvviso, setVivo);
    return () => g.distruggi();
  }, [i]);
  const g = () => grafici.get(i);
  const indicatori = JSON.stringify(cella.indicatori);
  useEffect(() => { g()?.indicatori(JSON.parse(indicatori)); }, [i, indicatori]);
  useEffect(() => { g()?.mostra(cella); }, [i, cella]);
  useEffect(() => { g()?.vesti(); }, [i, tema, fuso, quattro, cella.tipo, cella.scala]);
  const nascosti = usaStato((s) => s.disegniNascosti);
  useEffect(() => { g()?.rimettiDisegni(); }, [i, disegni, conto, nascosti]);
  useEffect(() => { g()?.trade(); }, [i, trade, mostraTrade, tradeScelto]);
  useEffect(() => { g()?.avvisi(); }, [i, avvisi]);
  useEffect(() => { if (adesso().strumento && adesso().strumento !== 'testo?' && attiva) g()?.disegna(adesso().strumento!); }, [magnete]);
  useEffect(() => { if (!attiva) g()?.annullaDisegno(); }, [attiva]);
  useEffect(() => {
    if (!menu) return;
    const via = () => setMenu(null);
    addEventListener('pointerdown', via);
    return () => removeEventListener('pointerdown', via);
  }, [menu]);

  const punto = (e: React.MouseEvent) => {
    const r = dom.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const var_ = prezzo?.prima ? ((prezzo.ultimo - prezzo.prima) / prezzo.prima) * 100 : null;
  const simulato = cella.simbolo.startsWith('DEMO:');
  const aiuto = strumento && attiva ? STRUMENTI.find((s) => s.tipo === strumento)?.aiuto : null;
  const dec = g()?.decimali ?? 2;

  return (
    <section
      className={`cella${attiva && !sola ? ' attiva' : ''}${replay === 'scegli' ? ' scegli' : ''}${strumento && attiva ? ' disegna' : ''}`}
      aria-label={`Grafico ${leggibile(cella.simbolo)} ${cella.periodo}`}
      onPointerDownCapture={() => { if (!attiva) cambia({ attiva: i }); }}
    >
      <header className="cella-testa">
        <button className="simbolo" title="Cambia simbolo: puoi anche solo scrivere" onClick={() => { cambia({ attiva: i }); muovi({ finestra: 'comandi', testoComandi: '' }); }}>
          {leggibile(cella.simbolo)}
        </button>
        <span className="muto">{cella.periodo}</span>
        {!replay && prezzo && <span className="num">{prezzo.ultimo.toFixed(dec)}</span>}
        {!replay && var_ != null && <span className={`num ${var_ >= 0 ? 'su' : 'giu'}`}>{var_ >= 0 ? '+' : ''}{var_.toFixed(2)}%</span>}
        {simulato ? <span className="segno avvertenza">Dati simulati</span> : !replay && !cella.ancora && <span className={`segno ${vivo}`}>{VIVO[vivo]}</span>}
        {cella.ancora && !replay && <button className="segno tasto-segno" onClick={() => esegui({ fai: 'oggi' })}>Torna a oggi</button>}
      </header>
      <div
        className="tela" ref={dom}
        onPointerDownCapture={(e) => {
          // Maiusc e clic: misura al volo, senza passare dalla barra
          if (e.shiftKey && e.button === 0 && !strumento && !replay) { cambia({ attiva: i }); iniziaDisegno('ggMisura'); }
        }}
        onClickCapture={(e) => {
          if (replay !== 'scegli') return;
          const p = punto(e);
          const t = g()?.istanteDa(p.x, p.y);
          if (t) g()!.avviaReplay(t);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (adesso().disegnoScelto || strumento) return;
          const p = punto(e);
          const v = (g()!.chart.convertFromPixel([p], { paneId: 'candle_pane' }) as { value?: number; timestamp?: number }[])[0];
          if (v?.value != null) setMenu({ ...p, prezzo: v.value, t: v.timestamp });
        }}
      />
      {avviso && (
        <div className={`avviso-cella ${avviso.tipo}`} role={avviso.tipo === 'errore' ? 'alert' : 'status'}>
          <p>{avviso.testo}</p>
          {avviso.tipo !== 'carica' && (
            <div className="fila">
              {avviso.tipo === 'errore' && <button className="tasto" onClick={() => g()?.ricarica()}>Riprova</button>}
              <button className="tasto pieno" onClick={() => muovi({ finestra: 'impostazioni' })}>Chiavi dati</button>
            </div>
          )}
        </div>
      )}
      {replay === 'scegli' && <p className="aiuto">Clicca la candela da cui ripartire · Esc per annullare</p>}
      {aiuto && <p className="aiuto">{aiuto} · Esc per annullare</p>}
      {strumento === 'testo?' && attiva && (
        <form className="aiuto con-campo" onSubmit={(e) => {
          e.preventDefault();
          const t = String(new FormData(e.currentTarget).get('t')).trim();
          muovi({ strumento: null });
          if (t) g()?.disegna('simpleAnnotation', t);
        }}>
          <input name="t" autoFocus maxLength={120} placeholder="Scrivi il testo e premi Invio" aria-label="Testo da mettere sul grafico" />
        </form>
      )}
      {scelto && !strumento && (
        <div className="disegno-scelto" role="group" aria-label="Disegno scelto">
          {disegni?.find((d) => d.id === scelto)?.tipo !== 'ggPosizione' && COLORI.map((c) => (
            <button key={c} className="colore" style={{ background: c }} aria-label={`Colore ${c}`} onClick={() => g()?.colora(scelto, c)} />
          ))}
          <button className="tasto piatto" onClick={() => g()?.togliDisegno(scelto)}>Togli</button>
        </div>
      )}
      {menu && (
        <div className="menu" style={{ left: Math.min(menu.x, (dom.current?.clientWidth ?? 0) - 230), top: Math.min(menu.y, (dom.current?.clientHeight ?? 0) - 150) }} onPointerDown={(e) => e.stopPropagation()}>
          <button onClick={() => { mettiAvviso(+menu.prezzo.toFixed(dec)); setMenu(null); }}>Avvisami a {menu.prezzo.toFixed(dec)}</button>
          <button onClick={() => { g()?.livello(+menu.prezzo.toFixed(dec)); setMenu(null); }}>Metti un livello qui</button>
          <button onClick={() => { iniziaDisegno('ggPosizione'); setMenu(null); }}>Calcola rischio e target</button>
          {menu.t && <button onClick={() => { muovi({ replay: { cella: i, fase: 'scegli', gioca: false, velocita: 1, chiusi: [] } }); g()?.avviaReplay(menu.t!); setMenu(null); }}>Replay da questa candela</button>}
        </div>
      )}
    </section>
  );
}
