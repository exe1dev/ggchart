const { app, BrowserWindow, ipcMain, Menu, net, protocol, safeStorage, session, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const RADICE = path.join(__dirname, '..', 'dist');
const ORIGINE = 'app://ggchart';
const PROVA = process.env.GGCHART_PROVA;

// un'origine vera, non file://: serve perché l'archivio resti sempre lo stesso
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

app.setAsDefaultProtocolClient('ggchart');

let finestra;
// ggchart://trade?simbolo=… : la skill apre un trade nell'app, che legge e controlla i valori
const daLink = (argomenti) => { const u = argomenti.find((a) => a.startsWith('ggchart://trade')); return u ? `#trade?${u.split('?')[1] ?? ''}` : ''; };
const mostraLink = (cancelletto) => { if (cancelletto && finestra) void finestra.loadURL(`${ORIGINE}/index.html${cancelletto}`); };
function apri() {
  finestra = new BrowserWindow({
    width: 1440, height: 900, minWidth: 720, minHeight: 480, backgroundColor: '#0F0F11', autoHideMenuBar: true, title: 'GG Chart',
    icon: path.join(RADICE, 'icone', 'icona-512.png'),
    webPreferences: { preload: path.join(__dirname, 'ponte.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  // la finestra mostra solo l'app: ogni altro indirizzo va nel browser dell'utente
  finestra.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) void shell.openExternal(url); return { action: 'deny' }; });
  finestra.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`${ORIGINE}/`)) e.preventDefault(); });
  void finestra.loadURL(`${ORIGINE}/index.html${daLink(process.argv)}`);
}

const nostra = (e) => e.senderFrame?.url.startsWith(`${ORIGINE}/`);
ipcMain.handle('cifra', async (e, t) => {
  if (!nostra(e)) throw new Error('origine sconosciuta');
  if (!(await safeStorage.isAsyncEncryptionAvailable())) throw new Error('Il portachiavi del sistema non è disponibile.');
  return (await safeStorage.encryptStringAsync(String(t))).toString('base64');
});
ipcMain.handle('decifra', async (e, t) => {
  if (!nostra(e)) throw new Error('origine sconosciuta');
  return (await safeStorage.decryptStringAsync(Buffer.from(String(t), 'base64'))).result;
});

app.on('second-instance', (_e, argomenti) => {
  if (!finestra) return;
  if (finestra.isMinimized()) finestra.restore();
  finestra.focus();
  mostraLink(daLink(argomenti));
});
app.on('open-url', (e, url) => { e.preventDefault(); mostraLink(daLink([url])); });
app.whenReady().then(async () => {
  protocol.handle('app', (r) => {
    const u = new URL(r.url);
    const file = path.normalize(path.join(RADICE, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
    if (u.host !== 'ggchart' || !file.startsWith(RADICE + path.sep)) return new Response('', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // i due fornitori di prezzi, e solo loro, sono leggibili anche se non dichiarano l'accesso dal browser
  session.defaultSession.webRequest.onHeadersReceived({ urls: ['https://api.massive.com/*', 'https://api.twelvedata.com/*'] }, (d, cb) => {
    const h = Object.fromEntries(Object.entries(d.responseHeaders ?? {}).filter(([k]) => k.toLowerCase() !== 'access-control-allow-origin'));
    cb({ responseHeaders: { ...h, 'Access-Control-Allow-Origin': [ORIGINE] } });
  });
  session.defaultSession.setPermissionRequestHandler((_w, p, cb) => cb(p === 'notifications' || p === 'persistent-storage'));
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
  apri();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) apri(); });
  if (PROVA) {
    // prova automatica: apre, fotografa, esce
    finestra.webContents.on('console-message', (e) => console.log('console:', e.message));
    setTimeout(async () => {
      const esito = await finestra.webContents.executeJavaScript(`(async () => {
        const c = await window.ggdesktop.cifra('prova').then((x) => window.ggdesktop.decifra(x)).catch((e) => e.message);
        return { origine: location.origin, candele: window.ggchart.barre().length, chiavi: c, trade: window.ggchart.trade().length, node: typeof require };
      })()`);
      console.log(JSON.stringify(esito));
      require('node:fs').writeFileSync(PROVA, (await finestra.webContents.capturePage()).toPNG());
      app.quit();
    }, 4000);
  }
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
