/**
 * The fork's regression contract — the single source of truth for which test
 * files pin the fork's behavior AND the upstream behavior we re-touched.
 *
 * Two consumers read this list:
 *  - `config/vitest.fork.config.ts` runs exactly these files (`pnpm test:fork`),
 *    the fast post-merge gate before the full suite.
 *  - `config/scripts/fork-contract-manifest.fork.test.mjs` asserts every entry still
 *    exists, so a merge that deletes or renames one fails loudly instead of
 *    silently shrinking the contract.
 *
 * When a fork feature gains a test, add it here. When upstream folds one of
 * these files away during a merge, the failing manifest test is the reminder
 * to re-transplant its fork cases before removing the entry.
 */

/** Test files that exist only in the fork. */
export const FORK_ADDED_TESTS = [
  'config/scripts/static-analysis/ratchets/fork/fork-ratchets.fork.test.mjs',
  'src/main/providers/accounts/next-account-saved-credential.fork.test.ts',
  'src/renderer/src/components/settings/advanced/ExperimentalPane.fork.test.tsx',
  'src/main/claude/hooks/claude-status-line-install.fork.test.ts',
  'src/main/persistence/persistence-cohort-and-identity-migration.fork.test.ts',
  'src/main/claude-accounts/claude-api-key-account.fork.test.ts',
  'src/main/claude-accounts/fork-claude-account-service.fork.test.ts',
  'src/main/codex-accounts/fork-codex-account-service.fork.test.ts',
  'src/main/codex-accounts/fork-codex-device-code.fork.test.ts',
  'src/main/codex-accounts/runtime-home/routing/codex-sign-in-required.fork.test.ts',
  'src/main/ipc/accounts/codex-access-token-accounts.fork.test.ts',
  'src/main/rate-limits/providers/codex/codex-usage-agent-identity-hold.fork.test.ts',
  'src/shared/agent-accounts/codex/codex-access-token.fork.test.ts',
  'src/renderer/src/lib/provider-accounts/codex-token-account-sign-in.fork.test.ts',
  'src/renderer/src/lib/agent-session/launch/refused-launch-stays-refused.fork.test.ts',
  'src/main/claude-accounts/profiles/routing/claude-profile-router-api-key.fork.test.ts',
  'src/renderer/src/components/editor/markdown-preview-reading-layout.test.ts',
  'src/renderer/src/components/editor/MarkdownPreviewBody.github.test.tsx',
  'src/renderer/src/components/editor/markdown-preview-table-widths-storage.test.ts',
  'src/renderer/src/components/editor/use-markdown-preview-table-column-resize.test.tsx',
  'src/main/claude/hooks/statusline-model-badge-wrapper.test.ts',
  'src/main/agent-hooks/server/server-claude-model-badge-route.fork.test.ts',
  'src/renderer/src/components/terminal-pane/agent-model-badge/agent-model-badge-statusline-feed.test.ts',
  'src/main/unity/unity-editor-focus.test.ts',
  'src/main/unity/unity-firebase-config-timestamps.test.ts',
  'src/main/unity/unity-project-worktree.test.ts',
  'src/main/unity/unity-rider-open.test.ts',
  'src/main/unity/unity-worktree-tint.test.ts',
  'src/renderer/src/components/browser-pane/navigate/guest-navigation-probe-invalidation.test.ts',
  'src/renderer/src/components/browser-pane/navigate/load-browser-guest-url.test.ts',
  'src/renderer/src/components/browser-pane/navigate/navigate-browser-page-url.test.ts',
  'src/renderer/src/components/browser-pane/navigate/retry-browser-page-load.test.ts',
  'src/renderer/src/components/editor/rich-markdown/details/details-markdown-html.fork.test.ts',
  'src/renderer/src/components/editor/markdown/render-mode/markdown-rich-mode.fork.test.ts',
  'config/scripts/local-git-exclude-packaging.test.mjs',
  'config/scripts/sign-local-mac-app.test.mjs',
  'config/scripts/build-mac-fork.fork.test.mjs',
  'src/main/browser/guest-lifecycle/input/shortcuts/browser-guest-shortcut-forwarding.fork.test.ts',
  'src/renderer/src/components/editor/view-mode/markdown-preview-controls.test.ts',
  'src/renderer/src/components/browser-pane/describe-page/editor-rendered-browser-url.fork.test.ts',
  'src/renderer/src/components/right-sidebar/source-control/listing/file-filter-by-extension.fork.test.ts',
  'src/renderer/src/components/right-sidebar/source-control/panel/SourceControlFilterPreset.test.tsx',
  'src/main/runtime/runtime-local-worktree-unity-seed.fork.test.ts',
  'src/main/updater/fork-updater.fork.test.ts',
  'src/main/runtime/environments/connectivity/remote-server-updater-policy-gate.fork.test.ts',
  'src/main/native-chat/agent-session-journal/journal-storage-shell-command.fork.test.ts',
  'src/main/native-chat/agent-session-wire/structured-agent-session-shell-command-ride-along.test.ts',
  'src/main/native-chat/agent-session-wire/operations/structured-agent-session-shell-command-turn.fork.test.ts',
  'src/main/startup/inherited-pane-env.test.ts',
  'src/main/settings-file/settings-file-rollout.fork.test.ts',
  'src/shared/agent-model-badge-settings.test.ts',
  'src/renderer/src/components/terminal-pane/agent-model-badge/agent-model-badge-reading.test.ts',
  'src/renderer/src/components/terminal-pane/agent-model-badge/AgentModelBadge.test.tsx',
  'src/renderer/src/components/editor/markdown-limited-html-detection.test.ts',
  'src/renderer/src/components/editor/markdown-preview-sanitize-schemas.test.ts',
  'src/renderer/src/components/editor/markdown/render-mode/markdown-details-code.fork.test.ts',
  'src/renderer/src/components/sidebar/use-worktree-sidebar-unity-tint.test.tsx',
  'src/renderer/src/components/sidebar/worktree-card-unity-tint.test.tsx',
  'src/renderer/src/components/sidebar/worktree-unity-menu.test.tsx',
  'src/renderer/src/components/sidebar/worktree-unity-tint-menu.test.tsx',
  'src/renderer/src/app-shell/unity-editor-shortcuts.test.tsx',
  'src/renderer/src/hooks/unity-auto-seed-offer.fork.test.ts',
  'src/renderer/src/components/sidebar/worktree-card-compact-agents.summary-name.test.ts',
  'src/renderer/src/components/sidebar/worktree-card-summary-focus-agent.test.ts',
  'src/renderer/src/components/terminal-pane/cold-restore-resume-bookkeeping.test.ts',
  'src/renderer/src/components/terminal-pane/cold-restore-resume-claim.test.ts',
  'src/renderer/src/components/terminal-pane/pty-connection/cold-restore-resume-claim-gate.fork.test.ts',
  'src/renderer/src/lib/agent-provider-session-single-owner.test.ts',
  'src/renderer/src/components/sidebar/unity-session-state.fork.test.ts',
  'src/shared/workspace-session/moved-worktree-session-paths.fork.test.ts',
  'config/scripts/fork-contract-manifest.fork.test.mjs',
  'src/shared/unity-repo-settings.fork.test.ts',
  'src/shared/unity-worktree-tint-palette.test.ts',
  'src/shared/constants.fork.test.ts',
  'src/renderer/src/runtime/rpc/targets/runtime-worktree-selector.fork.test.ts',
  'src/renderer/src/components/sidebar/worktree-list/rows/repo-header-project-actions.test.tsx',
  'src/renderer/src/components/sidebar/workspace-actions/deletion/project-folder-delete-target.fork.test.ts'
]

/** Upstream test files carrying fork-added cases or fork-adjusted expectations. */
export const FORK_CARRYING_TESTS = [
  'src/main/native-chat/checkpoints/rewind-checkpoint-concurrency.test.ts'
]

export const FORK_CONTRACT_TESTS = [...FORK_ADDED_TESTS, ...FORK_CARRYING_TESTS]
