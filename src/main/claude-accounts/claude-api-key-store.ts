import { rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { runProcess } from '@orca/process-host'
import { execSecurityCommand, isKeychainNotFoundError } from '../macos-keychain/generic-password'
import { updateClaudeAccountSettings } from './claude-account-settings-file'
import { writeSecretFileAtomically } from './sign-in/claude-reauth-credentials'

/** Fork: where an API key account's key lives and how Claude's apiKeyHelper reads it back. */
export const CLAUDE_API_KEY_KEYCHAIN_SERVICE = 'Orca Claude API key'
const API_KEY_FILE = 'api-key'
const API_KEY_PATTERN = /^[A-Za-z0-9_-]{20,512}$/

export function isAcceptableClaudeApiKey(apiKey: string): boolean {
  return API_KEY_PATTERN.test(apiKey)
}

// Beside the account's Claude folder so Claude never reads or shares it; removing the account removes it.
export function claudeApiKeyFile(accountHome: string): string {
  return join(dirname(accountHome), API_KEY_FILE)
}

function quotePosix(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`
}

/** The shell command Claude runs to get the key; never contains the key itself. */
export function claudeApiKeyHelperCommand(
  accountId: string,
  accountHome: string,
  platform: NodeJS.Platform = process.platform
): string {
  if (platform === 'darwin') {
    return `/usr/bin/security find-generic-password -s ${quotePosix(CLAUDE_API_KEY_KEYCHAIN_SERVICE)} -a ${quotePosix(accountId)} -w`
  }
  const file = claudeApiKeyFile(accountHome)
  return platform === 'win32' ? `type "${file}"` : `cat ${quotePosix(file)}`
}

// Via `security -i` so the key never shows up in another process's argument list.
async function addKeychainPassword(accountId: string, apiKey: string): Promise<void> {
  const result = await runProcess({
    program: '/usr/bin/security',
    args: ['-i'],
    timeoutMs: 10_000,
    input: `add-generic-password -U -s "${CLAUDE_API_KEY_KEYCHAIN_SERVICE}" -a "${accountId}" -w "${apiKey}"\n`
  })
  const stderr = result.stderr.trim()
  if (result.code !== 0 || result.timedOut || stderr) {
    throw new Error(stderr || `security exited with ${result.code ?? result.signal}`)
  }
}

export async function storeClaudeApiKey(
  accountId: string,
  accountHome: string,
  apiKey: string,
  platform: NodeJS.Platform = process.platform
): Promise<void> {
  if (!isAcceptableClaudeApiKey(apiKey)) {
    throw new Error('That does not look like an Anthropic API key.')
  }
  if (platform === 'darwin') {
    await addKeychainPassword(accountId, apiKey)
    return
  }
  await writeSecretFileAtomically(claudeApiKeyFile(accountHome), Buffer.from(apiKey))
}

export async function deleteClaudeApiKey(
  accountId: string,
  accountHome: string,
  platform: NodeJS.Platform = process.platform
): Promise<void> {
  await rm(claudeApiKeyFile(accountHome), { force: true })
  if (platform !== 'darwin') {
    return
  }
  try {
    await execSecurityCommand([
      'delete-generic-password',
      '-s',
      CLAUDE_API_KEY_KEYCHAIN_SERVICE,
      '-a',
      accountId
    ])
  } catch (error) {
    if (!isKeychainNotFoundError(error)) {
      throw error
    }
  }
}

/** Sets apiKeyHelper in the account's own settings; profile sync keeps keys the default home never set. */
export function writeClaudeApiKeyHelperSetting(
  accountHome: string,
  command: string
): Promise<void> {
  return updateClaudeAccountSettings(accountHome, (settings) => ({
    ...settings,
    apiKeyHelper: command
  }))
}
