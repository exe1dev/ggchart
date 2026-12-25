import { useEffect, useMemo, useRef, useState } from 'react';
import { esegui } from '../azioni';
import { interpreta } from '../comandi';
import { cerca } from '../dati/gestore';
import type { Risultato } from '../dati/tipi';
import { attivo } from '../grafico/controllo';
import { adesso, muovi, ora } from '../stato';

export function Comandi() {
  const [testo, setTesto] = useState(adesso().testoComandi);
  const [trovati, setTrovati] = useState<Risultato[]>([]);
  const [k, setK] = useState(0);
  const elenco = useRef<HTMLUListElement>(null);

  useEffect(() => {
    // la ricerca costa una chiamata: si aspetta che si finisca di scrivere e si cerca solo il simbolo
    const q = testo.trim().split(/\s+/)[0] ?? '';
    if (q.length < 2 || /^\d/.test(q)) { setTrovati([]); return; }
    let valido = true;
    const id = setTimeout(() => void cerca(q).then((r) => valido && setTrovati(r)), 350);
    return () => { valido = false; clearTimeout(id); };
  }, [testo]);

  const proposte = useMemo(() => interpreta(testo, trovati, attivo()?.decimali, ora().spazi.map((s) => s.nome)), [testo, trovati]);
  const scelta = Math.min(k, proposte.length - 1);
  useEffect(() => { elenco.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [scelta]);
  const vai = (i: number) => {
    const p = proposte[i];
    if (!p) return;
    muovi({ finestra: null, testoComandi: '' });
    esegui(p.azione);
  };

  return (
    <div className="velo" onPointerDown={(e) => e.target === e.currentTarget && muovi({ finestra: null })}>
      <div className="comandi" role="dialog" aria-label="Cerca o comanda">
        <input
          autoFocus value={testo} spellCheck={false} autoComplete="off" role="combobox" aria-expanded aria-controls="proposte" aria-activedescendant={`p${scelta}`}
          placeholder="Simbolo, timeframe, indicatore o comando" aria-label="Simbolo, timeframe, indicatore o comando"
          onChange={(e) => { setTesto(e.target.value); setK(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setK((scelta + 1) % Math.max(1, proposte.length)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setK((scelta - 1 + proposte.length) % Math.max(1, proposte.length)); }
            else if (e.key === 'Enter') { e.preventDefault(); vai(scelta); }
          }}
        />
        <ul id="proposte" role="listbox" ref={elenco}>
          {proposte.map((p, i) => (
            <li key={`${p.gruppo}${p.titolo}${p.nota ?? ''}`} id={`p${i}`} role="option" aria-selected={i === scelta} onPointerMove={() => setK(i)} onClick={() => vai(i)}>
              <span>{p.titolo}</span>
              <span className="muto">{p.nota ?? p.gruppo}</span>
            </li>
          ))}
          {!proposte.length && <li className="muto">Niente con questo nome. Prova «aapl 5m», «ema 20» o «avviso 180».</li>}
        </ul>
        {!testo && <p className="esempi muto">Prova: <kbd>aapl 5m</kbd> <kbd>ema 20</kbd> <kbd>avviso 180</kbd> <kbd>vai 24/12/2026</kbd></p>}
      </div>
    </div>
  );
}
