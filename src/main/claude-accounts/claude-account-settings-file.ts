import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isDefinitiveAbsence } from '../../shared/errors/definitive-filesystem-absence'
import { parseJsonWithoutByteOrderMark } from '../../shared/text/byte-order-mark'
import { observeFilePublication } from '../filesystem/file-content-observation'
import { writeSecretFileAtomically } from './sign-in/claude-reauth-credentials'

const UNREADABLE = 'Claude settings in the account folder are unreadable.'

function isSettingsObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readSettingsObject(file: string): Promise<Record<string, unknown>> {
  let value: unknown
  try {
    value = parseJsonWithoutByteOrderMark(await readFile(file, 'utf8'))
  } catch (error) {
    // Malformed JSON is replaced rather than blocking the account.
    if (isDefinitiveAbsence(error) || error instanceof SyntaxError) {
      return {}
    }
    throw new Error(UNREADABLE)
  }
  if (!isSettingsObject(value)) {
    throw new Error(UNREADABLE)
  }
  return value
}

/** Fork: rewrites an account folder's settings.json, readable only by the user. */
export async function updateClaudeAccountSettings(
  accountHome: string,
  update: (settings: Record<string, unknown>) => Record<string, unknown>
): Promise<void> {
  const file = join(accountHome, 'settings.json')
  const contents = `${JSON.stringify(update(await readSettingsObject(file)), null, 2)}\n`
  await writeSecretFileAtomically(file, Buffer.from(contents))
  observeFilePublication(file, contents)
}
