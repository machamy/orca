import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readCodexTopLevelString } from '../../codex/configuration/toml/config-toml-top-level-string'

/** Makes the CLI save a login in auth.json: one in the OS keyring would outlive its account. */
export const CODEX_AUTH_FILE_STORE_ARGS = ['-c', 'cli_auth_credentials_store=file']

/** Whether Codex would look for a login in the home's auth.json at all. */
export async function codexHomeReadsAuthFile(home: string): Promise<boolean> {
  const config = await readFile(join(home, 'config.toml'), 'utf8').catch(() => '')
  const store = readCodexTopLevelString(config, 'cli_auth_credentials_store')
  return !store || store === 'file' || store === 'auto'
}
