/**
 * Fork release gate: a pasted token becomes a Claude account from Settings, and every call the
 * fork's window bridge makes has a handler in the main process.
 */

import { expect } from '@stablyai/playwright-test'
import { test } from './desktop/electron-fixtures/orca-app'
import { waitForSessionReady } from './desktop/renderer-probes/store'

// An OAuth token lands in the account's own folder; an API key would reach the real login keychain.
const TOKEN = 'sk-ant-oat01-orcaForkEndToEndToken_00004321'

test('a pasted token is saved from Settings and listed as a ready account', async ({
  orcaPage
}) => {
  await waitForSessionReady(orcaPage)
  await orcaPage.evaluate(async () => {
    const state = window.__store?.getState()
    await state?.updateSettings({ uiLanguage: 'en' })
    state?.openSettingsTarget({ pane: 'accounts', repoId: null, sectionId: 'accounts-claude' })
    state?.openSettingsPage()
  })

  await orcaPage.getByRole('button', { name: 'Add API key or token' }).click()
  const dialog = orcaPage.getByRole('dialog', { name: 'Add a Claude API key or OAuth token' })
  await dialog.getByLabel('Name').fill('Team token')
  await dialog.getByLabel('API key or OAuth token').fill(TOKEN)
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(orcaPage.getByText('OAuth token · …4321')).toBeVisible({ timeout: 20_000 })
  const listed = await orcaPage.evaluate(() => window.api.claudeAccounts.list())
  expect(listed.accounts).toMatchObject([
    { email: 'Team token', authMethod: 'unknown', savedCredentialKind: 'oauth-token' }
  ])
  expect(listed.accounts[0]?.needsSignIn).toBeUndefined()
})

test('every call on the fork bridge has a handler', async ({ orcaPage }) => {
  await waitForSessionReady(orcaPage)

  const unanswered = await orcaPage.evaluate(async () => {
    const nowhere = { worktreePath: '/orca-fork-no-such-folder', sourcePath: '/orca-fork-no-such' }
    const calls = {
      claudeApiKeys: () => window.api.claudeApiKeys.add({ label: 'Bad', apiKey: 'too short' }),
      codexAccessTokens: () =>
        window.api.codexAccessTokens.save('probe', { label: 'Bad', token: 'too short' }),
      codexAccessTokenCancel: () => window.api.codexAccessTokens.cancel('probe'),
      codexDeviceCodes: () =>
        window.api.codexDeviceCodes.signIn('probe', { onPrompt: () => {} }, 'no-account'),
      codexDeviceCodeCancel: () => window.api.codexDeviceCodes.cancel('probe'),
      modelBadge: () => window.api.agentModelBadge.snapshot(),
      unityStatus: () => window.api.unity.worktreeStatus(nowhere),
      unitySeed: () => window.api.unity.seedWorktreeCache(nowhere),
      unityOpen: () => window.api.unity.openProject(nowhere),
      unityTint: () => window.api.unity.applyWorktreeTint({ ...nowhere, enabled: false }),
      unityRider: () => window.api.unity.openInRider(nowhere)
    }
    const errors = await Promise.all(
      Object.entries(calls).map(([name, call]) =>
        call().then(
          () => '',
          (error: unknown) => `${name}: ${String(error)}`
        )
      )
    )
    return errors.filter((error) => error.includes('No handler registered'))
  })

  expect(unanswered).toEqual([])
})
