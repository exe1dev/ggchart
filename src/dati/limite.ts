/**
 * Le chiamate al fornitore, contate. I piani gratuiti ne danno poche al minuto:
 * qui si mettono in fila invece di prendere un errore, e la barra in basso dice
 * quante ne restano.
 */
export class Limite {
  private usate: number[] = [];
  private coda: Promise<unknown> = Promise.resolve();
  inAttesa = 0;

  constructor(
    public nome: string,
    public alMinuto: number,
    public alGiorno: number,
    private avvisa: () => void = () => {},
    private ora: () => number = Date.now,
  ) {}

  private chiaveGiorno() {
    return `ggchart:chiamate:${this.nome}:${new Date(this.ora()).toISOString().slice(0, 10)}`;
  }

  get oggi(): number {
    return Number(globalThis.localStorage?.getItem(this.chiaveGiorno()) ?? 0);
  }

  get libere(): number {
    const da = this.ora() - 60_000;
    this.usate = this.usate.filter((t) => t > da);
    return Math.max(0, Math.min(this.alMinuto - this.usate.length, this.alGiorno - this.oggi));
  }

  private segna() {
    this.usate.push(this.ora());
    try {
      globalThis.localStorage?.setItem(this.chiaveGiorno(), String(this.oggi + 1));
    } catch { /* spazio finito: il conto del giorno riparte */ }
    this.avvisa();
  }

  /** Aspetta il proprio turno, poi conta la chiamata. */
  turno(): Promise<void> {
    this.inAttesa++;
    this.avvisa();
    const mio = this.coda.then(async () => {
      try {
        if (this.oggi >= this.alGiorno) throw new Error('giorno');
        while (this.libere === 0) await new Promise((r) => setTimeout(r, Math.max(200, this.usate[0] + 60_050 - this.ora())));
        this.segna();
      } finally {
        this.inAttesa--;
        this.avvisa();
      }
    });
    this.coda = mio.catch(() => {});
    return mio;
  }
}
