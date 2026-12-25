import { X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { applicaImpostazioni, importaCsv, rimettiCopia, salvaCopia } from '../azioni';
import { STRUMENTI } from '../comandi';
import { svuotaCandele } from '../dati/archivio';
import { INDICATORI } from '../grafico/indicatori';
import { cambia, cambiaCella, messaggio, muovi, ora, usaStato } from '../stato';

function Finestra({ titolo, children }: { titolo: string; children: ReactNode }) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => { d.current?.showModal(); }, []);
  return (
    <dialog ref={d} className="finestra" aria-label={titolo} onClose={() => muovi({ finestra: null })} onPointerDown={(e) => e.target === e.currentTarget && d.current?.close()}>
      <div className="corpo">
        <header className="fila spazio"><h2>{titolo}</h2><button className="icona" aria-label="Chiudi" onClick={() => d.current?.close()}><X size={18} /></button></header>
        {children}
      </div>
    </dialog>
  );
}

const FUSI = [...new Set([Intl.DateTimeFormat().resolvedOptions().timeZone, 'Europe/Rome', 'America/New_York', 'America/Chicago', 'Europe/London', 'Europe/Athens', 'UTC'])];
const NOME_FUSO: Record<string, string> = { 'Europe/Rome': 'Roma', 'America/New_York': 'New York', 'America/Chicago': 'Chicago', 'Europe/London': 'Londra', 'Europe/Athens': 'Atene, server MT4 e MT5', UTC: 'UTC' };
const Fusi = () => <>{FUSI.map((f) => <option key={f} value={f}>{NOME_FUSO[f] ?? f}</option>)}</>;

export function Impostazioni() {
  const i = usaStato((s) => s.impostazioni);
  const { fuso, tema, conto } = usaStato((s) => s);
  const [b, setB] = useState(i);
  const file = useRef<HTMLInputElement>(null);
  const salva = () => {
    cambia({ impostazioni: { ...b, chiavi: { massive: b.chiavi.massive.trim(), twelve: b.chiavi.twelve.trim() } } });
    applicaImpostazioni();
    messaggio('Fonti dati aggiornate.');
    muovi({ finestra: null });
  };
  return (
    <Finestra titolo="Impostazioni">
      {import.meta.env.MODE === 'anteprima' ? <p className="muto">Questa è un'anteprima con prezzi simulati: le chiavi si mettono nell'app sul computer.</p> : <>
      <h3>I tuoi dati di mercato</h3>
      <p className="muto">GG Chart parla direttamente con chi fornisce i prezzi, con la tua chiave personale. {window.ggdesktop ? 'La chiave è cifrata dal portachiavi del computer.' : 'La chiave resta in questo browser, non cifrata: non usare un computer condiviso.'}</p>
      <label>Chiave Twelve Data
        <input type="password" autoComplete="off" value={b.chiavi.twelve} onChange={(e) => setB({ ...b, chiavi: { ...b.chiavi, twelve: e.target.value } })} />
      </label>
      <label>Piano Twelve Data
        <select value={b.creditiTwelve} onChange={(e) => setB({ ...b, creditiTwelve: +e.target.value })}>
          <option value={8}>Basic, 8 crediti al minuto</option>
          <option value={55}>Grow, 55</option><option value={144}>Grow, 144</option><option value={377}>Grow, 377</option>
          <option value={610}>Pro, 610 o più</option>
        </select>
      </label>
      <label>Chiave Massive
        <input type="password" autoComplete="off" value={b.chiavi.massive} onChange={(e) => setB({ ...b, chiavi: { ...b.chiavi, massive: e.target.value } })} />
      </label>
      <label>Piano Massive
        <select value={b.pianoMassive} onChange={(e) => setB({ ...b, pianoMassive: e.target.value as typeof b.pianoMassive })}>
          <option value="basic">Basic: 5 chiamate al minuto, fino a ieri</option>
          <option value="ritardo">Con 15 minuti di ritardo</option>
          <option value="realtime">In tempo reale</option>
        </select>
      </label>
      <label>Quale usare per prima
        <select value={b.preferita} onChange={(e) => setB({ ...b, preferita: e.target.value as typeof b.preferita })}>
          <option value="auto">Automatico: Massive per futures e indici, Twelve Data per il resto</option>
          <option value="twelve">Twelve Data</option>
          <option value="massive">Massive</option>
        </select>
      </label>
      <div className="fila"><button className="tasto pieno" onClick={salva}>Salva le chiavi</button></div>
      </>}

      <h3>Il tuo conto</h3>
      <p className="muto">Serve allo strumento «Rischio e target» per dirti la quantità, nella valuta del simbolo.</p>
      <div className="due">
        <label>Capitale<input type="number" min={0} value={conto.capitale} onChange={(e) => cambia({ conto: { ...conto, capitale: Math.max(0, +e.target.value) } })} /></label>
        <label>Rischio per trade, %<input type="number" min={0} max={100} step={0.1} value={conto.rischio} onChange={(e) => cambia({ conto: { ...conto, rischio: Math.min(100, Math.max(0, +e.target.value)) } })} /></label>
      </div>

      <h3>Aspetto</h3>
      <div className="due">
        <label>Orario del grafico<select value={fuso} onChange={(e) => cambia({ fuso: e.target.value })}><Fusi /></select></label>
        <label>Tema<select value={tema} onChange={(e) => cambia({ tema: e.target.value as 'scuro' | 'chiaro' })}><option value="scuro">Scuro</option><option value="chiaro">Chiaro</option></select></label>
      </div>

      <h3>La tua copia</h3>
      <p className="muto">Trade, disegni, avvisi e grafici stanno solo su questo computer. Salva una copia ogni tanto. Le chiavi non ci finiscono dentro.</p>
      <p className="muto">Il motore dei grafici è KLineChart, codice aperto con licenza Apache 2.0.</p>
      <div className="fila">
        <button className="tasto" onClick={salvaCopia}>Salva una copia</button>
        <button className="tasto" onClick={() => file.current?.click()}>Rimetti una copia</button>
        <button className="tasto" onClick={() => void svuotaCandele().then(() => messaggio('Candele salvate cancellate.'))}>Cancella le candele salvate</button>
        <input ref={file} hidden type="file" accept=".json" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f || !confirm('La copia prende il posto di trade, disegni e avvisi di adesso. Continuo?')) return;
          try { rimettiCopia(await f.text()); applicaImpostazioni(); messaggio('Copia rimessa.'); } catch (x) { messaggio(x instanceof Error ? x.message : 'File non leggibile.'); }
        }} />
      </div>
    </Finestra>
  );
}

export function Importa() {
  const [fuso, setFuso] = useState(ora().fuso);
  const [esito, setEsito] = useState<{ t: string; errore?: boolean } | null>(null);
  const [sopra, setSopra] = useState(false);
  const leggi = async (f?: File) => {
    if (!f) return;
    try { setEsito({ t: importaCsv(await f.text(), fuso) }); } catch (e) { setEsito({ t: e instanceof Error ? e.message : 'File non leggibile.', errore: true }); }
  };
  return (
    <Finestra titolo="Importa i tuoi trade">
      <p className="muto">Va bene il CSV esportato da GG Tracker, o un file con simbolo, direzione, data e prezzo di entrata. Resta su questo computer.</p>
      <label>Gli orari del file sono di
        <select value={fuso} onChange={(e) => setFuso(e.target.value)}><Fusi /></select>
      </label>
      <label className={`zona-file${sopra ? ' sopra' : ''}`} onDragOver={(e) => { e.preventDefault(); setSopra(true); }} onDragLeave={() => setSopra(false)} onDrop={(e) => { e.preventDefault(); setSopra(false); void leggi(e.dataTransfer.files[0]); }}>
        <input type="file" accept=".csv,text/csv" onChange={(e) => { void leggi(e.target.files?.[0]); e.target.value = ''; }} />
        <span>Trascina qui il file, o clicca per sceglierlo</span>
      </label>
      {esito && <p role="status" className={esito.errore ? 'giu' : ''}>{esito.t}</p>}
    </Finestra>
  );
}

export function Indicatori() {
  const attiva = usaStato((s) => s.attiva);
  const lista = usaStato((s) => s.celle[s.attiva].indicatori);
  const metti = (l: typeof lista) => cambiaCella(attiva, { indicatori: l });
  return (
    <Finestra titolo="Indicatori">
      {lista.length > 0 && <ul className="attivi">
        {lista.map((x, k) => {
          const v = INDICATORI.find((i) => i.nome === x.nome)!;
          return (
            <li key={k}>
              <span>{v.titolo}</span>
              <span className="fila">
                {(x.parametri ?? v.parametri).map((p, j) => (
                  <input key={j} type="number" min={1} defaultValue={p} aria-label={`${v.titolo}: ${v.etichette?.[j] ?? 'Periodo'}`} title={v.etichette?.[j] ?? 'Periodo'}
                    onChange={(e) => { const n = +e.target.value; if (n > 0) metti(lista.map((y, m) => (m === k ? { ...y, parametri: (y.parametri ?? v.parametri).map((q, z) => (z === j ? n : q)) } : y))); }} />
                ))}
                <button className="icona" aria-label={`Togli ${v.titolo}`} onClick={() => metti(lista.filter((_, m) => m !== k))}><X size={15} /></button>
              </span>
            </li>
          );
        })}
      </ul>}
      <h3>Aggiungi</h3>
      <div className="scelte">{INDICATORI.map((i) => <button key={i.nome} className="tasto" onClick={() => metti([...lista, { nome: i.nome, parametri: i.parametri }])}>{i.titolo}</button>)}</div>
      <p className="muto">Nessun limite di quantità. Più in fretta: scrivi «ema 20» sul grafico.</p>
    </Finestra>
  );
}

export function Aiuto() {
  const righe: [string, string][] = [
    ['Una lettera o un numero', 'Cerca simboli, timeframe, indicatori, comandi'], ['Ctrl K', 'Apre la stessa ricerca'],
    ...STRUMENTI.filter((s) => s.tasto).map((s) => [`Alt ${s.tasto}`, s.titolo] as [string, string]),
    ['Spazio', 'Nel replay: avvia e ferma'], ['Freccia destra e sinistra', 'Nel replay: una candela avanti o indietro'],
    ['Freccia su e giù', "Nell'elenco trade: passa da uno all'altro"], ['Tasto destro', 'Sul grafico: avviso, livello, replay. Su un disegno: lo toglie'],
    ['Maiusc e clic', 'Misura al volo da quel punto'],
    ['Canc', 'Toglie il disegno scelto'], ['Ctrl Z', "Annulla l'ultimo disegno"], ['Esc', 'Annulla'],
  ];
  return <Finestra titolo="Tasti rapidi"><dl className="tasti">{righe.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl></Finestra>;
}
