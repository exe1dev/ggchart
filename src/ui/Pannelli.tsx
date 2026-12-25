import { Bell, Plus, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { apriSimbolo, controllaAvvisi, vaiAlTrade } from '../azioni';
import { chiusure, segui } from '../dati/gestore';
import { leggibile, normalizza } from '../dati/simboli';
import { cambia, muovi, ora, usaStato, usaVivo } from '../stato';
import { erre, pnl, riepiloga, type Trade } from '../trade/trade';

const n2 = (n: number) => n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const prezzo = (p: number) => p.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: p < 10 ? 5 : 2 });

/** Tiene aggiornati i prezzi di lista e avvisi, anche se il pannello è chiuso. */
export function Prezzi() {
  const lista = usaStato((s) => s.lista);
  const avvisi = usaStato((s) => s.avvisi);
  const impostazioni = usaStato((s) => s.impostazioni);
  const conAvviso = useMemo(() => [...new Set(avvisi.filter((a) => !a.scattato).map((a) => a.simbolo))].sort().join('|'), [avvisi]);
  const nellaLista = lista.join('|');
  useEffect(() => {
    let valido = true;
    const importanti = new Set(conAvviso.split('|').filter(Boolean));
    const tutti = [...new Set([...nellaLista.split('|').filter(Boolean), ...importanti])];
    const metti = (s: string, x: { ultimo: number; prima?: number }) => muovi((v) => ({ prezzi: { ...v.prezzi, [s]: { ...v.prezzi[s], ...x } } }));
    const smetti = tutti.map((s) => segui(s, (b) => { metti(s, { ultimo: b.c }); controllaAvvisi(s, b.c); }, () => {}, importanti.has(s)));
    void (async () => {
      for (const s of tutti) {
        const c = await chiusure(s).catch(() => null);
        if (!valido) return;
        if (c) metti(s, c);
      }
    })();
    return () => { valido = false; smetti.forEach((f) => f()); };
  }, [nellaLista, conAvviso, impostazioni]);
  return null;
}

export function Lista() {
  const lista = usaStato((s) => s.lista);
  const aperto = usaStato((s) => s.celle[s.attiva].simbolo);
  const prezzi = usaVivo((v) => v.prezzi);
  return (
    <>
      <form className="aggiungi" onSubmit={(e) => {
        e.preventDefault();
        const f = e.currentTarget;
        const s = normalizza(String(new FormData(f).get('s')));
        if (s) cambia((x) => ({ lista: x.lista.includes(s) ? x.lista : [...x.lista, s] }));
        f.reset();
      }}>
        <input name="s" placeholder="Aggiungi un simbolo" aria-label="Aggiungi un simbolo" autoComplete="off" />
        <button className="icona" aria-label="Aggiungi"><Plus size={16} /></button>
      </form>
      <ul className="righe">
        {lista.map((s) => {
          const p = prezzi[s];
          const v = p?.prima ? ((p.ultimo - p.prima) / p.prima) * 100 : null;
          return (
            <li key={s} className={s === aperto ? 'scelta' : ''}>
              <button className="riga" onClick={() => apriSimbolo(s)}>
                <span>{leggibile(s)}</span>
                <span className="num">{p ? prezzo(p.ultimo) : '–'}</span>
                <span className={`num ${v == null ? 'muto' : v >= 0 ? 'su' : 'giu'}`}>{v == null ? '–' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`}</span>
              </button>
              <button className="icona togli" aria-label={`Togli ${leggibile(s)}`} onClick={() => cambia((x) => ({ lista: x.lista.filter((y) => y !== s) }))}><X size={14} /></button>
            </li>
          );
        })}
      </ul>
      {!lista.length && <p className="vuoto">La lista è vuota. Scrivi un simbolo qui sopra.</p>}
    </>
  );
}

/** Somma dei risultati trade dopo trade: in R se ci sono gli stop, altrimenti in denaro. */
function Curva({ lista }: { lista: Trade[] }) {
  const punti = useMemo(() => {
    const chiusi = lista.filter((t) => t.uscita).sort((a, b) => a.uscita!.t - b.uscita!.t);
    const inR = chiusi.length > 0 && chiusi.every((t) => erre(t) != null);
    let somma = 0;
    return { inR, v: chiusi.map((t) => (somma += (inR ? erre(t) : pnl(t)) ?? 0)) };
  }, [lista]);
  if (punti.v.length < 3) return null;
  const v = [0, ...punti.v];
  const min = Math.min(...v), max = Math.max(...v), alto = max - min || 1;
  const x = (k: number) => (k / (v.length - 1)) * 100;
  const y = (n: number) => 38 - ((n - min) / alto) * 34;
  const linea = v.map((n, k) => `${k ? 'L' : 'M'}${x(k).toFixed(2)},${y(n).toFixed(2)}`).join('');
  const fine = v.at(-1)!;
  return (
    <figure className="curva" title="Somma dei risultati, un trade dopo l'altro">
      <figcaption><span className="muto">Andamento</span><span className={`num ${fine >= 0 ? 'su' : 'giu'}`}>{fine >= 0 ? '+' : ''}{punti.inR ? `${fine.toFixed(1)}R` : n2(fine)}</span></figcaption>
      <svg viewBox="0 0 100 42" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" x2="100" y1={y(0)} y2={y(0)} className="zero" />
        <path d={`${linea}L100,${y(0)}L0,${y(0)}Z`} className={`area ${fine >= 0 ? 'su' : 'giu'}`} />
        <path d={linea} className={`linea ${fine >= 0 ? 'su' : 'giu'}`} />
      </svg>
    </figure>
  );
}

export function Trades() {
  const trade = usaStato((s) => s.trade);
  const mostra = usaStato((s) => s.mostraTrade);
  const fuso = usaStato((s) => s.fuso);
  const scelto = usaVivo((v) => v.tradeScelto);
  const [origine, setOrigine] = useState<'veri' | 'prova'>('veri');
  const [strategia, setStrategia] = useState('');
  const [quanti, setQuanti] = useState(150);
  const diQua = useMemo(() => trade.filter((t) => (t.origine === 'prova') === (origine === 'prova')), [trade, origine]);
  const strategie = useMemo(() => [...new Set(diQua.map((t) => t.strategia).filter((x): x is string => !!x))].sort(), [diQua]);
  const lista = useMemo(() => diQua.filter((t) => !strategia || t.strategia === strategia).sort((a, b) => b.entrata.t - a.entrata.t), [diQua, strategia]);
  const r = useMemo(() => riepiloga(lista), [lista]);
  const giorno = useMemo(() => new Intl.DateTimeFormat('it-IT', { timeZone: fuso, day: '2-digit', month: 'short', year: '2-digit' }), [fuso]);
  const t = lista.find((x) => x.id === scelto);

  const muoviti = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const k = lista.findIndex((x) => x.id === scelto);
    const altro = lista[Math.max(0, Math.min(lista.length - 1, k + (e.key === 'ArrowDown' ? 1 : -1)))];
    if (altro) { vaiAlTrade(altro); document.getElementById(`r-${altro.id}`)?.focus(); }
  };

  if (!trade.length) {
    return (
      <div className="vuoto">
        <p>Qui i tuoi trade si vedono sulle candele: dove sei entrato, dove sei uscito, quanto è andato contro.</p>
        <button className="tasto pieno" onClick={() => muovi({ finestra: 'importa' })}><Upload size={15} /> Importa un CSV</button>
        <p className="muto">Il file che esporti da GG Tracker si legge così com'è.</p>
      </div>
    );
  }
  return (
    <>
      <div className="fila spazio">
        <div className="segmenti" role="group" aria-label="Quali trade">
          <button aria-pressed={origine === 'veri'} onClick={() => setOrigine('veri')}>I tuoi</button>
          <button aria-pressed={origine === 'prova'} onClick={() => setOrigine('prova')}>Replay</button>
        </div>
        <button className="icona" title="Importa un CSV" aria-label="Importa un CSV" onClick={() => muovi({ finestra: 'importa' })}><Upload size={16} /></button>
      </div>
      {strategie.length > 0 && (
        <select value={strategia} onChange={(e) => setStrategia(e.target.value)} aria-label="Strategia">
          <option value="">Tutte le strategie</option>
          {strategie.map((s) => <option key={s}>{s}</option>)}
        </select>
      )}
      <dl className="numeri">
        <div><dt>Trade chiusi</dt><dd>{r.chiusi}</dd></div>
        <div><dt>Vinti</dt><dd>{r.winRate == null ? '–' : `${r.winRate.toFixed(0)}%`}</dd></div>
        {origine === 'veri' && <div><dt>Profit factor</dt><dd>{r.profitFactor == null ? '–' : r.profitFactor.toFixed(2)}</dd></div>}
        <div title={`Calcolato sui ${r.conErre} trade che hanno uno stop`}><dt>R medio</dt><dd>{r.erreMedio == null ? '–' : `${r.erreMedio >= 0 ? '+' : ''}${r.erreMedio.toFixed(2)}`}</dd></div>
      </dl>
      <Curva lista={lista} />
      <label className="spunta"><input type="checkbox" checked={mostra} onChange={(e) => cambia({ mostraTrade: e.target.checked })} /> Mostrali sul grafico</label>
      <ul className="righe trade" onKeyDown={muoviti}>
        {lista.slice(0, quanti).map((x) => {
          const perc = x.uscita ? ((x.uscita.p - x.entrata.p) / x.entrata.p) * 100 * (x.lato === 'long' ? 1 : -1) : null;
          const e = erre(x);
          const p = pnl(x);
          return (
            <li key={x.id} className={x.id === scelto ? 'scelta' : ''}>
              <button className="riga" id={`r-${x.id}`} onClick={() => vaiAlTrade(x)}>
                <span>{leggibile(x.simbolo)} <small className="muto">{x.lato === 'long' ? 'Long' : 'Short'}</small></span>
                <span className="muto num">{giorno.format(x.entrata.t)}</span>
                <span className={`num ${p == null ? 'muto' : p >= 0 ? 'su' : 'giu'}`}>{perc == null ? 'aperto' : e != null ? `${e >= 0 ? '+' : ''}${e.toFixed(1)}R` : `${perc >= 0 ? '+' : ''}${perc.toFixed(2)}%`}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {lista.length > quanti && <button className="tasto" onClick={() => setQuanti(quanti + 300)}>Mostrane altri</button>}
      {!lista.length && <p className="vuoto">{origine === 'prova' ? 'Nessun trade di prova. Si fanno nel replay, con Long e Short.' : 'Nessun trade con questo filtro.'}</p>}
      {t && <Dettaglio t={t} />}
    </>
  );
}

function Dettaglio({ t }: { t: Trade }) {
  const p = pnl(t);
  const e = usaVivo((v) => (v.escursione?.id === t.id ? v.escursione : null));
  const cambiaTrade = (c: Partial<Trade>) => cambia((s) => ({ trade: s.trade.map((x) => (x.id === t.id ? { ...x, ...c } : x)) }));
  return (
    <div className="dettaglio">
      <div className="fila spazio">
        <strong>{leggibile(t.simbolo)} {t.lato === 'long' ? 'long' : 'short'}</strong>
        {p != null && t.origine !== 'prova' && <span className={`num ${p >= 0 ? 'su' : 'giu'}`}>{p >= 0 ? '+' : ''}{n2(p)}</span>}
      </div>
      <p className="muto num">{prezzo(t.entrata.p)} → {t.uscita ? prezzo(t.uscita.p) : 'aperto'}{t.stop ? ` · stop ${prezzo(t.stop)}` : ''}</p>
      {e && <p title="Misurato sulle candele aperte, dall'entrata all'uscita">Contro <span className="num giu">{e.contro.toFixed(2)}%</span> · a favore <span className="num su">{e.favore.toFixed(2)}%</span></p>}
      {t.strategia && <p className="muto">{t.strategia}</p>}
      {t.senzaOra && <p className="muto">Il file non aveva l'orario: la posizione vale solo sul giornaliero.</p>}
      <textarea key={t.id} defaultValue={t.nota} rows={3} placeholder="Cosa hai visto, perché sei entrato" aria-label="Nota sul trade" onBlur={(e) => e.target.value !== (t.nota ?? '') && cambiaTrade({ nota: e.target.value })} />
      <button className="tasto piatto" onClick={() => { cambia((s) => ({ trade: s.trade.filter((x) => x.id !== t.id) })); muovi({ tradeScelto: null }); }}><Trash2 size={14} /> Togli da GG Chart</button>
    </div>
  );
}

export function Avvisi() {
  const avvisi = usaStato((s) => s.avvisi);
  return (
    <>
      <ul className="righe">
        {[...avvisi].reverse().map((a) => (
          <li key={a.id}>
            <button className="riga" onClick={() => apriSimbolo(a.simbolo)}>
              <span>{leggibile(a.simbolo)}</span>
              <span className="num">{prezzo(a.prezzo)}</span>
              <span className="muto">{a.scattato ? 'Raggiunto' : 'Attivo'}</span>
            </button>
            <button className="icona togli" aria-label="Togli avviso" onClick={() => cambia((s) => ({ avvisi: s.avvisi.filter((x) => x.id !== a.id) }))}><X size={14} /></button>
          </li>
        ))}
      </ul>
      {!avvisi.length && <div className="vuoto"><Bell size={18} /><p>Nessun avviso. Tasto destro su un prezzo, oppure scrivi «avviso» e il prezzo.</p></div>}
      <p className="muto piccolo">Gli avvisi suonano solo mentre GG Chart è aperto e il prezzo arriva dal vivo.</p>
    </>
  );
}
