# GG Chart

I grafici di GG Tracker, sul tuo computer. App desktop e app web installabile, con lo stesso codice.

## Avvio

Serve Node.js 22 o più recente.

| Comando | Cosa fa |
|---|---|
| `npm install` | scarica le librerie |
| `npm run dev` | apre l'app nel browser mentre la modifichi |
| `npm run build` | crea la versione da pubblicare in `dist/` |
| `npm run desktop` | apre l'app desktop |
| `npm run pacchetto:win` | crea installazione e zip per Windows (da un PC Windows) |
| `npm run pacchetto:mac` | crea il pacchetto Mac (da un Mac) |
| `npm run sito` | crea la versione che vive dentro GG Tracker, all'indirizzo `/chart` (cartella `sito/`, da copiare in `public/chart` del sito) |
| `makensis -DVERSIONE=0.2.0 installazione/windows.nsi` | crea l'installazione Windows senza un PC Windows, dopo `npm run build && npx electron-builder --win dir` |
| `npm test` | controlla dati, comandi, CSV e link |

Con l'app avviata da `npm run build && npm run preview`, altre tre prove usano un Chrome vero: `node test/giro.mjs`, `node test/fornitori.mjs` (Twelve Data e Massive finti) e `node test/link.mjs`.

## Cosa c'è nella 0.2

- Tipo di grafico (candele piene o vuote, barre, linea) e scala del prezzo normale, logaritmica o in percentuale, dal menu accanto a Replay o scrivendo `log`, `barre`, `linea`.
- Spazi salvati: `salva spazio Mattina` conserva grafici, simboli, tempi e indicatori; scrivendo `Mattina` si riapre.
- Misura al volo: Maiusc e clic sul grafico.
- Occhio per nascondere i disegni senza perderli, copia dell'immagine negli appunti.
- Curva dei risultati sopra l'elenco dei trade.
- Telefono: barra in basso, pannelli a foglio, finestre a tutto schermo.

## Prezzi

Ognuno usa la propria chiave di Twelve Data o Massive. Le candele vanno dal fornitore al computer dell'utente, senza passare da GG Tracker. Nell'app desktop la chiave è cifrata dal sistema; nel browser resta nel browser, non cifrata. Senza chiave si vedono prezzi simulati, sempre dichiarati.

Le licenze personali valgono per l'uso proprio: le candele non si pubblicano e non si rivendono.

## Aprire un trade da fuori

Dal registro costruito con la skill, o da qualunque pagina:

```
https://<indirizzo di GG Chart>/#trade?simbolo=AAPL&lato=long&quantita=10&entrata=230.5&entrataOra=2026-12-23T15:30:00Z&stop=228&target=236&uscita=234&uscitaOra=2026-12-23T18:00:00Z&strategia=Breakout
ggchart://trade?simbolo=AAPL&lato=long&entrata=230.5&entrataOra=2026-12-23T15:30:00Z
```

Obbligatori: `simbolo`, `lato` (`long` o `short`), `entrata`, `entrataOra`. Le ore vogliono il fuso (`Z` o `+01:00`). Il trade si aggiunge a quelli dell'utente una volta sola.

Per più trade insieme c'è il CSV esportato da GG Tracker. Dentro la pagina, `window.ggchart` dà gli stessi comandi: `esegui`, `cerca`, `stato`, `barre`, `trade`, `apriTrade`, `importaTrade`. Le chiavi non passano mai di lì.

## Dove sta cosa

- `src/dati/` fornitori, limiti di chiamate, archivio delle candele
- `src/grafico/` grafico, disegni, indicatori, replay
- `src/trade/` lettura CSV, link, conti in R
- `src/ui/` schermate
- `electron/` app desktop

## Attribuzioni

Il motore dei grafici è [KLineChart](https://github.com/klinecharts/KLineChart), licenza Apache 2.0: vedi `public/NOTICE.txt` e `public/LICENZA-KLineChart.txt`. La licenza del codice di GG Chart è ancora da scegliere.
