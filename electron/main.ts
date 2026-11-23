import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'

app.whenReady().then(() => {
  const window = new BrowserWindow({ width: 1180, height: 770 })
  window.loadFile(join(app.getAppPath(), 'dist/index.html'))
})
app.on('window-all-closed', () => app.quit())
