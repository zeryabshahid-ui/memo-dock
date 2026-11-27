/*
 * tools/make-icons.cjs — build every app icon from assets/logo.png.
 *
 *   npx electron tools/make-icons.cjs [--crop=left,top,size]
 *
 * The logo artwork includes the "MemoDock" wordmark, which is unreadable at
 * icon sizes, so the sticky-note stack is cropped out of it (crop values are
 * fractions of the logo's width; the defaults fit the official logo) and drawn
 * onto a rounded tile. Outputs:
 *   assets/icon.png        512 px   window icon / README
 *   assets/icon.ico        16–256   Windows exe, installer, shortcuts
 *   assets/tray.png        32 px    system tray
 *   src/assets/brand-mark.png  128 px  sidebar mark
 */
const { app, BrowserWindow, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const argValue = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
// --out lets the generator be tried without touching the real assets
const ROOT = argValue('out') ? path.resolve(argValue('out')) : path.join(__dirname, '..');
const LOGO = argValue('logo') ? path.resolve(argValue('logo')) : path.join(__dirname, '..', 'assets', 'logo.png');
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];

// The crop hugs the note stack (stopping just above the wordmark); --pad is the
// empty margin around it, as a fraction of the tile.
const cropArg = argValue('crop');
const [cropLeft, cropTop, cropSize] = cropArg
  ? cropArg.split(',').map(Number)
  : [0.225, 0.14, 0.48];
const pad = Number(argValue('pad') ?? 0.09);

// One PNG per size, rendered by Chromium's canvas (good resampling, real
// rounded-corner clipping), handed back as data URLs.
const RENDER = `
(async () => {
  const img = new Image();
  img.src = ${JSON.stringify('LOGO_URL')};
  await img.decode();
  const W = img.naturalWidth;
  const sx = W * ${cropLeft}, sy = W * ${cropTop}, ss = W * ${cropSize};

  // Average the crop's corners: that is the logo's own navy right around the art.
  const probe = document.createElement('canvas');
  probe.width = probe.height = 64;
  const pg = probe.getContext('2d');
  pg.drawImage(img, sx, sy, ss, ss, 0, 0, 64, 64);
  let rgb = [0, 0, 0], n = 0;
  for (const [x, y] of [[1, 1], [62, 1], [1, 62], [62, 62], [32, 1], [1, 32]]) {
    const d = pg.getImageData(x, y, 1, 1).data;
    rgb = rgb.map((v, i) => v + d[i]); n += 1;
  }
  const bg = 'rgb(' + rgb.map((v) => Math.round(v / n)).join(',') + ')';

  const out = {};
  for (const size of SIZES) {
    const inner = Math.round(size * (1 - 2 * ${pad}));
    const off = (size - inner) / 2;

    // artwork with feathered edges, so it melts into the plain background
    const art = document.createElement('canvas');
    art.width = art.height = inner;
    const ag = art.getContext('2d');
    ag.imageSmoothingQuality = 'high';
    ag.drawImage(img, sx, sy, ss, ss, 0, 0, inner, inner);
    ag.globalCompositeOperation = 'destination-in';
    const f = inner * 0.06;
    for (const [x0, y0, x1, y1] of [[0, 0, f, 0], [inner, 0, inner - f, 0], [0, 0, 0, f], [0, inner, 0, inner - f]]) {
      const grad = ag.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,1)');
      ag.fillStyle = grad;
      ag.fillRect(0, 0, inner, inner);
    }

    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.beginPath();
    g.roundRect(0, 0, size, size, size * 0.22);
    g.clip();
    g.fillStyle = bg;
    g.fillRect(0, 0, size, size);
    g.drawImage(art, off, off);
    out[size] = c.toDataURL('image/png');
  }
  return out;
})()`;

function buildIco(pngs) {
  // ICO with PNG-compressed entries (supported since Windows Vista).
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const entries = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

app.whenReady().then(async () => {
  if (!fs.existsSync(LOGO)) {
    console.error(`Missing ${LOGO} — save the Memo Dock logo there first.`);
    app.exit(1);
    return;
  }
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('data:text/html,<html><body></body></html>');
  const logoUrl = nativeImage.createFromPath(LOGO).toDataURL();
  const sizes = [...new Set([...ICO_SIZES, 32, 128, 512])];
  const script = RENDER.replace(JSON.stringify('LOGO_URL'), JSON.stringify(logoUrl))
    .replace('SIZES', JSON.stringify(sizes));
  const urls = await win.webContents.executeJavaScript(script);
  const png = (size) => Buffer.from(urls[size].split(',')[1], 'base64');

  fs.mkdirSync(path.join(ROOT, 'src', 'assets'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'assets', 'icon.png'), png(512));
  fs.writeFileSync(path.join(ROOT, 'assets', 'tray.png'), png(32));
  fs.writeFileSync(path.join(ROOT, 'src', 'assets', 'brand-mark.png'), png(128));
  fs.writeFileSync(
    path.join(ROOT, 'assets', 'icon.ico'),
    buildIco(ICO_SIZES.map((size) => ({ size, data: png(size) })))
  );
  console.log('Wrote assets/icon.png, assets/icon.ico, assets/tray.png, src/assets/brand-mark.png');
  app.exit(0);
});
