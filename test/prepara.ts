// klinecharts legge navigator all'avvio: nei test basta che `window` ci sia
(globalThis as any).window ??= { navigator: { platform: '', userAgent: '' } };
