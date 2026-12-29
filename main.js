const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const nodemailer = require('nodemailer');
const initDb = require('./db/init');
const partiesRepo = require('./db/parties');
const projectsRepo = require('./db/projects');
const ledgerRepo = require('./db/ledger');
const vouchersRepo = require('./db/vouchers');
const dashboardRepo = require('./db/dashboard');
const { emailWorker } = require('./db/notifications');

const EMAIL_INTERVAL_MS = 3 * 60 * 1000;

let db;

// A second copy of the app would run a second email worker and send messages twice.
const firstInstance = app.requestSingleInstanceLock();
if (!firstInstance) app.quit();
app.on('second-instance', () => {
  const [win] = BrowserWindow.getAllWindows();
  if (win?.isMinimized()) win.restore();
  win?.focus();
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 700,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  if (!firstInstance) return;
  try {
    db = initDb(app.getPath('userData'));
  } catch (err) {
    dialog.showErrorBox('Database failed to open', err.stack);
    app.quit();
    return;
  }
  console.log(`Database ready: ${db.name}`);

  ipcMain.handle('db:status', () => ({
    path: db.name,
    tables: db.prepare("SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").pluck().get(),
  }));

  const dashboard = dashboardRepo(db);
  ipcMain.handle('dashboard:summary', () => dashboard.summary());

  const parties = partiesRepo(db);
  ipcMain.handle('parties:list', () => parties.list());
  ipcMain.handle('parties:save', (_event, id, party) => parties.save(id, party));
  // Native dialog: window.confirm() in Electron on Windows can leave inputs unfocusable.
  ipcMain.handle('parties:remove', async (event, id) => {
    const { response } = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
      type: 'warning',
      message: 'Delete this party? This cannot be undone.',
      buttons: ['Cancel', 'Delete'],
      defaultId: 0,
      cancelId: 0,
    });
    if (response === 1) parties.remove(id);
  });

  const projects = projectsRepo(db);
  ipcMain.handle('projects:list', () => projects.list());
  ipcMain.handle('projects:save', (_event, id, project) => projects.save(id, project));
  ipcMain.handle('projects:parties', (_event, projectId) => projects.parties(projectId));
  ipcMain.handle('projects:addParty', (_event, projectId, link) => projects.addParty(projectId, link));
  ipcMain.handle('projects:removeParty', (_event, linkId) => projects.removeParty(linkId));

  const ledger = ledgerRepo(db);
  ipcMain.handle('ledger:list', (_event, filters) => ledger.list(filters));
  const vouchers = vouchersRepo(db, path.join(app.getPath('userData'), 'vouchers'));
  ipcMain.handle('ledger:add', async (_event, entry) => {
    const id = ledger.add(entry);
    // The entry is already saved: a PDF failure must not look like a failed save.
    try {
      await vouchers.pdfFor(id);
    } catch (err) {
      return `Entry saved, but the voucher PDF failed: ${err.message} Use View Voucher to try again.`;
    }
  });
  // The renderer sends only an entry id, never a file path.
  ipcMain.handle('vouchers:open', async (_event, entryId) => {
    const error = await shell.openPath(await vouchers.pdfFor(entryId));
    if (error) throw new Error(error);
  });

  const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
  if (GMAIL_USER && GMAIL_APP_PASSWORD) {
    const transport = nodemailer.createTransport({ service: 'gmail', auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } });
    const run = emailWorker(db, { transport, from: GMAIL_USER, vouchers });
    const tick = () => run().catch((err) => console.error('Email worker failed:', err));
    tick();
    setInterval(tick, EMAIL_INTERVAL_MS);
  } else {
    console.warn('Email is off: set GMAIL_USER and GMAIL_APP_PASSWORD. Messages stay pending.');
  }

  createWindow();
});

app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => db?.close());
