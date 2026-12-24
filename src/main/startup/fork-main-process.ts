import { app } from 'electron'
import { dropInheritedPaneEnv } from './inherited-pane-env'

if (app.isPackaged) {
  dropInheritedPaneEnv(process.env)
}
