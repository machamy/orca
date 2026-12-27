/**
 * Fork release gate: a workspace made in the app window gets the default checkout's Unity cache,
 * its colour and its menu entries. The first one asks; later ones follow the saved answer.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect } from '@stablyai/playwright-test'
import { test as base } from './desktop/electron-fixtures/orca-app'
import { waitForSessionReady } from './desktop/renderer-probes/store'
import { cleanupTestRepository } from './global-teardown'
import { createSeededTestRepo } from './workspaces/repository-fixtures/seeded-test-repo'
import { worktreeRow } from './workspaces/sidebar/worktree-row-locators'

const test = base.extend({
  // oxlint-disable-next-line no-empty-pattern -- Playwright requires a destructured first argument.
  seededRepoPath: async ({}, provideFixture) => {
    const repo = createSeededTestRepo({ publishPath: false })
    mkdirSync(path.join(repo, 'ProjectSettings'))
    writeFileSync(
      path.join(repo, 'ProjectSettings', 'ProjectVersion.txt'),
      'm_EditorVersion: 6000.1.1f1\n'
    )
    writeFileSync(path.join(repo, '.gitignore'), 'Library/\n')
    execFileSync('git', ['add', 'ProjectSettings', '.gitignore'], { cwd: repo })
    execFileSync('git', ['commit', '-m', 'Make it a Unity project'], { cwd: repo })
    mkdirSync(path.join(repo, 'Library'))
    writeFileSync(path.join(repo, 'Library', 'ArtifactDB'), 'imported')
    try {
      await provideFixture(repo)
    } finally {
      cleanupTestRepository(repo)
    }
  }
})

test('a workspace made in the window gets the Unity cache, colour and menu', async ({
  orcaPage,
  seededRepoPath
}) => {
  test.skip(process.platform !== 'darwin', 'The cache copy needs APFS clones')
  await waitForSessionReady(orcaPage)
  const create = (name: string): Promise<{ id: string; path: string }> =>
    orcaPage.evaluate(
      async ({ repoPath, workspaceName }) => {
        const state = window.__store!.getState()
        await state.updateSettings({ uiLanguage: 'en' })
        const repo = state.repos.find((candidate) => candidate.path === repoPath)
        const { worktree } = await window.api.worktrees.create({
          repoId: repo!.id,
          name: workspaceName,
          setupDecision: 'skip'
        })
        await state.fetchWorktrees(repo!.id)
        return { id: worktree.id, path: worktree.path }
      },
      { repoPath: seededRepoPath, workspaceName: name }
    )
  const hasCache = (worktree: { path: string }) => () =>
    existsSync(path.join(worktree.path, 'Library', 'ArtifactDB'))

  const first = await create('unity-first')
  await expect(
    orcaPage.getByText('Copy the Unity cache into new worktrees of this project?')
  ).toBeVisible({ timeout: 20_000 })
  expect(hasCache(first)()).toBe(false)
  await orcaPage.getByRole('button', { name: 'Always copy' }).click()
  await expect.poll(hasCache(first), { timeout: 20_000 }).toBe(true)

  const second = await create('unity-second')
  await expect.poll(hasCache(second), { timeout: 20_000 }).toBe(true)

  await expect(worktreeRow(orcaPage, second.id).locator('[data-worktree-unity-tint]')).toHaveCount(
    1
  )
  await worktreeRow(orcaPage, second.id)
    .locator('[data-worktree-card-surface]')
    .first()
    .click({ button: 'right' })
  await expect(orcaPage.getByRole('menuitem', { name: 'Open in Unity' })).toBeVisible()
})
