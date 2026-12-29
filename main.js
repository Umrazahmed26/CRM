const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const initDb = require('./db/init');
const partiesRepo = require('./db/parties');

let db;

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 700,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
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

  createWindow();
});

app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => db?.close());
