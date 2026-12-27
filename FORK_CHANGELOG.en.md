# machamy/orca — Fork changelog (English, secondary)

> **Canonical: [`FORK_CHANGELOG.md`](FORK_CHANGELOG.md) (Korean).** This English
> version is a translation of it; if they disagree, the Korean is authoritative.

A fork of [stablyai/orca](https://github.com/stablyai/orca) that loosely tracks
upstream and stacks its own changes as **revisions (rev)** on top. Each rev
records what it adds over upstream, with commit hashes so any build traces to
source.

## Version scheme

```
1.4.324   -   machamy.42.0   .   local . <timestamp> . <commit12>
└─ upstream release  └─ fork rev  └─ build metadata (internal for company builds)
```

- **Upstream release**: the `FORK_UPSTREAM_RELEASE` file at the repo root; the latest release
  of the upstream that was merged.
- **Fork rev (`machamy.<front>.<back>`)**: the `FORK_VERSION` file at the repo root.
  - Following upstream only raises the back number: `41.0` → `41.1` → `41.2`.
  - Any fork feature raises the front number and returns the back to 0: `41.2` → `42.0`, also
    when upstream is merged along with it.
  - The 0 is never left out. `machamy.41` would sort above `machamy.41.1`, and the update would
    not arrive. The build refuses a single number such as `41`.
  - Up to version 40 there was one number.
- The commit hash is part of the version, so an installed build is traceable to its source.
- Windows and Linux builds use upstream's packaging unchanged and show the version of
  `package.json` instead.

---

## machamy.42.0 — upstream `1.4.324` base · 2026-12-28

No upstream merge: the same upstream as 41.0, plus fork features.

**Added**

- **Codex device code sign-in:** the key button on the Codex row in Settings → AI Provider Accounts is now a menu. "Sign in with a device code" shows a page, a code and the time left, and approving it in a browser on this computer or a phone adds the account. Personal Plus and Pro accounts, which can't make access tokens, work too. Device code sign-in has to be on first, in ChatGPT security settings or, for a workspace, in the permissions an admin manages. Adding an access token is in the same menu.
- **Signing in again with a device code:** in the … menu of an existing account. The login is replaced only after the approved one proved complete; after a failure, a cancel or a timeout the old one stays. The same goes for signing a Codex account of this computer in from a phone. In Settings the approved login also has to be the same ChatGPT account; Orca compares it with both the saved account and the login file that is still there. Another account is not saved, and Orca says to add it as a new one. Nothing is replaced either when Orca can't tell, which includes a saved user ID and one in the file that differ only in upper and lower case. A signed-out account is compared with the saved account alone, so it can be signed in again as usual. Signing in again with the browser or from a phone still accepts another account, as upstream does.

**Fixed**

- Quitting Orca while it waited for a sign-in or a token check could leave the Codex CLI running on its own. On macOS and Linux, a device code sign-in and a token check are now killed at once, together with every process the CLI started. What a CLI leaves behind when it fails by itself is ended right then too. A browser sign-in only gets a stop signal sent to the CLI itself, so a CLI that ignores it, or a process under it, can stay.
- Cancelling an access token while it was being saved said nothing, even when the token had been saved. Saving can no longer be cancelled, and a cancel that came too late now says that the account was saved. Device code sign-ins do the same.
- When the login file of the Codex account in use went missing or broke, Orca silently ran the System default account instead and changed the selection too. It now keeps the account selected, stops the launch and says to sign in again. After signing in again, launches use that account right away. The same goes when the account's whole folder is gone, or the mark that Orca made it. A missing folder can be signed in again; without the mark, remove the account and add it again, or switch to another one. Plain terminals and other agents still open then, but a Codex started inside them stops with an error instead of using the System default account. Removing the account or choosing System default still leads to the System default account.
- With the accounts page of Settings open, switching accounts from a phone or the CLI left the old account shown as active. The page now follows at once, and the refresh button rereads the active account too. A sign-out or sign-in done in a terminal is noticed when you come back to the Orca window.
- If the app was killed right after an account was added, removed or signed in again, that change could be lost. Orca now tries to write an account change to disk before finishing it. If that write fails, the change stays in the app and is saved later, so it can still be lost if the app closes before then.
- Closing the device code or access token dialog with Esc returns keyboard focus to the button that opened it.

---

## machamy.41.0 — upstream `1.4.324` base · 2026-12-27

Merged upstream main (3,609 commits, 26 conflicts), including 501 commits made after 1.4.324. Version 40 was never deployed, so its changes reach users with this one.

**From upstream**

- Brings in upstream 1.4.322 to 1.4.324. Bots, group chats and folders can be pinned, and an orange number marks the ones waiting for you. A Claude subagent opens to show its instructions, steps and answer, and Muse Code can chat. GitHub tasks can be sent to a bot, spreadsheet cells paste into the Markdown editor as a table, and browser tabs driven by an agent glow violet.
- Orca updates more CLIs by itself: Codex installed with npm, OpenCode 2 and the Claude Code app bundle. The card or Settings changes it back to reminders.
- Also brings in changes made after 1.4.324: a note on a picture is written right beside its number, MiniMax Code can chat, and a workspace whose base branch could not be fetched says why and offers Try again.

**Added**

- **Codex access token accounts:** the key button on the Codex row in Settings → AI Provider Accounts takes a name and a token (`at-…`), then adds the account and selects it, with no browser sign-in. Only Codex access tokens issued in a ChatGPT Business or Enterprise workspace work; tokens from a personal Plus or Pro browser sign-in don't. Tokens are not renewed automatically, so an expired one has to be replaced by hand. The Codex CLI has to be 0.138.0 or later.
  - The Codex CLI checks the token with OpenAI before it is saved. A refused token is explained in the dialog, which stays open, and no half-made account is left.
  - The token goes to the CLI over standard input only and is kept only in that account's `auth.json`, readable by you alone. Settings and account lists hold just the name. Removing the account deletes the file; revoking the token is done in ChatGPT.
  - Usage shows as for any other account. When a token expires, **Replace token** on the account takes a new one. If the new one is refused or can't be saved, the old one is put back. When that fails, or something else changed the account's sign-in meanwhile, the dialog says so.
  - A token account has no sign-in. Pressing Sign in for it in the status bar or a chat points to replacing the token.
  - Automatic account switching never moves to a token account.

**Fixed**

- The usage text of a collapsed account row in Settings no longer runs into the `+` button.
- A Codex sign-in cancelled while it waits behind another account change no longer starts when its turn comes. Another window's sign-in is left alone.

**Changed**

- **Versions have two numbers.** Following upstream raises the back one, a fork feature raises the front one. Versions 38 and 40 recognize 41.0 as newer.

**Left**

- Codex token accounts work on this computer only. They cannot be added for WSL, for remote hosts or in the browser version, and a single chat cannot be moved to one.
- Codex does not report when a token expires, so no date is shown.
- A token account cannot be added while `~/.codex/config.toml` keeps sign-ins in the keychain only.

## machamy.40 — upstream `1.4.321` base · 2026-12-24

Merged upstream main twice (1,540 commits with 17 conflicts, then 94 commits with 1). Version 39 was never deployed, so its changes reach users with this one.

**From upstream**

- Brings in upstream 1.4.319 to 1.4.321. A chat or terminal that hits a usage limit continues in place after you switch accounts, a running terminal can be dragged to another tab, and sidebar sections can be shown or hidden.
- **Orca updates the Claude Code CLI by itself.** This is upstream's new default; the card or Settings changes it back to reminders.
- Also brings in upstream main changes made after 1.4.321: Cmd/Ctrl+Shift+T reopens a closed chat, the key that sends a message can be chosen, tabs, workspaces and projects can be dragged between windows, and a PR review can be submitted with an approval. Unsaved files stay open when a quit is cancelled, and deleting a workspace says that its chats go too.

**Fixed**

- **Accounts:** one saved API key or token account kept the phone's account list from opening; a selected one looked signed out; and removing a key account could leave the key in the Keychain. A pasted key that is too short or holds other characters is refused in the form, which stays open. The settings for automatic switching list only accounts that it can switch to.
- **Updates:** a paired device that asked an internal build to update made it fetch official Orca. The build now installs the version from its own company folder, and neither an update delay nor a missing GitHub connection stops it. An Orca team policy no longer blocks every internal update, and no longer makes a public build download official Orca unasked. A public build that once had updates turned off can tell you of official releases again.
- **Unity cache:** workspaces made in the app window get the copy too; before, only those made by the CLI, the phone or an automation did. A workspace gets its own Library even when the source links to one, a Library that Unity has just started there is not deleted, thousands of files no longer show up in git during the copy, and the folder of a deleted workspace does not come back.
- **`!command`:** quitting Orca, or deleting the workspace, stops a command that still runs there. The agent of a closed chat or a sleeping workspace no longer starts by itself when the command ends. A teammate's command stays theirs. In a bot room on the desktop or in the browser the command is refused with a sentence instead of losing the reply it belonged to.
- **Terminals:** a restored pane that came up as a plain shell showed a finished agent and saved another conversation; Orca started from an agent's terminal kept the old Codex or OpenCode folder. The model badge also refreshes in shells that use a proxy.
- **Editor and browser:** an agent that opens a `.md` file in the browser no longer takes the view and the keyboard; the file opens in the editor when you go to its tab. A new Markdown file opens ready to type. The preview no longer loads pictures from outside your projects and the document's folder, and thousands of unclosed `<!--` no longer freeze the window for seconds.
- **Also:** the changed-files filter finds names such as `.github`, a sidebar card that was read keeps its agent's name, and the terminals on a card are named like their tabs.

**Changed**

- **The fork changes far fewer lines inside upstream files:** from 206 files, 563 places and 3,194 lines to 98 files, 149 places and 621 lines. Fork code lives in fork files, connected by a line or two. The second merge, the first on this structure, changed 1,851 upstream files and had one conflict.
- Two checks keep it that way: one fails when the fork's lines in upstream files grow or shrink, the other when a merge cuts the connection to a fork file.
- Updates, key and token accounts, and Korean texts each moved to one place. 46 more fork texts are in Korean.
- macOS builds have their own packaging file. An internal build stops when the signing certificate is missing.
- Removed what nothing used: the rest of the default-checkout rule, hidden workspace folders and the remains of "View branch on GitHub".
- **The shared settings file stays off.** Upstream moves settings to `~/.orca/settings.json`, which official Orca would use too. `ORCA_SETTINGS_FILE=1` turns it on.
- Settings that do nothing in our builds are hidden: the update delay in internal builds (shown while one is saved), the `!command` switch in the browser version, and two that work only in official Orca builds, the terminal network setting and the Bun AOT runtime.
- `orca account list --json` reports key and token accounts as `authMethod: "unknown"` with `savedCredentialKind`. The saved accounts are unchanged, so they still work after going back to 38.

**Left**

- A running `!command` has no sign and no Stop button. One typed while the chat is still being created goes to the agent as the first message.
- Some of the phone's `!command` texts are in English only. In a bot room on the phone a `!command` is not run and goes to the bots as words.
- With one subscription account and only key or token accounts besides, the message at a usage limit says that you have one saved account. Switch to a key or token account by hand.
- When two panes saved the same conversation, upstream resumes neither.

## machamy.39 — upstream `1.4.318` base · 2026-12-22

Merged upstream main in two passes (460 commits with 3 conflicts).

- Brings in upstream 1.4.317 and 1.4.318, including drag to reorder agents and folders in any sidebar sort mode.
- Also brings in upstream main changes made after 1.4.318: pinch to zoom in browser tabs and HTML previews, Opus 5.6 and Sonnet 5.6 pricing, interrupted agents that resume after the host reboots, and per-agent CLI hooks shown and changed in Settings.
- Upstream hides Skills for new users; existing profiles still see it.
- Upstream rebuilt the per-account Claude settings sync. API keys and OAuth tokens still stay in their own account, and a settings file holding a token is readable only by the user.
- The model badge refreshes when Claude prints output or its state changes, instead of polling every 3 seconds.
- Unity cache, model badge and account file work is asynchronous, so it no longer blocks the app.
- Upstream's workspace cleanup leaves Git-locked worktrees out of deletion selections.
- Fixed every check that was still failing in the fork's own code.

## machamy.38 — upstream `1.4.316` base · 2026-12-21

Merged upstream main (1,046 commits with 10 conflicts).

- Brings in upstream 1.4.314 to 1.4.316: new workspaces get ready much faster in large projects, plus bot folders, video notes, terminal link previews and the experimental Threads view.
- Upstream replaced the add-account menu with a single "+" button. The fork's **Add API key or token** is now a key button on the Claude accounts row.
- Upstream now clears a pending re-sign-in folder when an account is removed; the fork's API key cleanup runs inside that step.
- Reapplied the warning border for `!command` input on upstream's new composer styling.

## machamy.37 — upstream `1.4.313` base · 2026-12-18

Merged upstream main twice (1,833 commits with 40 conflicts, then 699 commits with 11).

- Upstream added **multiple windows**: projects, workspaces, tabs and bots can open in, or be dragged out to, their own window. The fork's Unity cache offer appears only in the main window.
- Upstream rebuilt the AI accounts settings. The fork's **Add API key or token** moved into the Claude add-account menu.
- Upstream now keeps each account's own sign-in environment variables, so the fork code that protected the OAuth token is gone.
- The markdown preview uses upstream's GFM tag filter: text after a tag such as `<script>` shows as text, as on GitHub, instead of disappearing.
- Removed the fork's sleep signal `retainSurface`, which nothing read any more.

## machamy.36 — upstream `1.4.308` base · 2026-12-13

Merged upstream main twice (4,246 commits with 52 conflicts, then 934 commits with 17 conflicts).

- **API key and token accounts are never picked by automatic account switching.** Upstream now moves to the next account at a usage limit. A key account named after the subscription's email could qualify, so the fork rules these accounts out to avoid unnoticed API charges.
- Upstream makes every RPC declare its share scope. The fork's `!command` runs a shell on the host, so it is closed to share recipients.
- Upstream split automatic updates into off/notify/auto. Outside internal builds the fork lowers auto to notify, so official Orca never installs over the fork.
- Upstream moved card-style settings to Appearance and the markdown preview CSS into component imports; the fork's parts moved with them.
- Ten upstream files that fork code pushed past the line limit now use fork modules or upstream's own functions (`rebasePathInsideRoot`, `savedClaudeManagedAccountSummary`).

## machamy.35 — upstream `1.4.282` base · 2026-12-11

No upstream merge. Fixes Claude API key and OAuth token accounts, which did not work.

- **Could not add one (machamy.33–34):** upstream moved the account IPC to lazy registration and the fork's `claudeAccounts:addApiKey` was missing from its channel list, so adding failed with `No handler registered`. The channel is listed again, with a fork test that fails if one goes missing.
- **Could not select a saved one (machamy.29–34):** upstream's login check refused pasted-key and token accounts as "sign in again". They are now exempt. The fork test's keychain mock had been hiding this and is fixed too.

## machamy.34 — upstream `1.4.282` base · 2026-11-29

Merged upstream main again (490 commits, 16 conflicts).

- Upstream redrew the Claude account list as cards; the fork's API key and OAuth token account display (key suffix, no "Sign in again") sits on the new card.
- Upstream moved card agent-row host ownership to `worktree-agent-host-ownership.ts`; the fork's `paneHostServesCardHost` is exported from there.
- Upstream moved sidebar section building to `sidebar-row-plan-sections.ts`; the fork's repo-path-checkout-first ordering went with it.
- Update feeds go through upstream's Windows ARM64 `getGenericUpdateFeedOptions`. The fork updater class now sits after the release feed, so upstream's file carries no fork lines.
- Upstream's vitest config became a function; the fork gate config evaluates it.

## machamy.33 — upstream `1.4.280` base · 2026-11-28

Merged upstream main past `v1.4.280` (2,377 commits, 48 conflicts). Upstream moved to Electron 45.

- Upstream added following `/model` through the statusline, colliding with the fork's file of the same name. The fork's model-badge route (`/statusline/claude-model`) moved to `server-claude-model-badge-route.ts`, chained on upstream's class. Upstream dropped reading Claude's startup frame; the badge still falls back to it, so it lives on as `claude-terminal-screen-options.ts`.
- Upstream loads the project and workspace context menus on first open; the Unity items went back into the new menu bodies (`WorktreeContextMenuPopup`, `RepoHeaderProjectActionsMenuContent`). The source-control extension preset followed the filter into `file-filter-controls.tsx`.
- The Unity seed offer goes straight to the app window instead of through upstream's runtime notifier contract.
- Updater: with automatic checks off, upstream's team-policy forced checks do not run either, so open-source builds never pull official Orca. Fork updater settings now live in `UpdaterInternalFeedPin`.
- Upstream added the `user-content-` anchor fallback to the markdown preview, replacing the fork's. Worktree-folder indentation, `!command` shell mode, OAuth token accounts and the markdown handoff were re-applied on upstream's new structure.
- Upstream cut its test suite; fork cases moved to `*.fork.test.ts` and some deleted fixtures were restored. The terminal cold-restore claim test was dropped because upstream removed the test reset seams it needs.
- The phone page budget is now upstream's eager budget; the fork's 32 KiB sits there.

## machamy.32 — upstream `1.4.269` base · 2026-11-23

- **Claude OAuth token accounts:** pasting a `claude setup-token` token (`sk-ant-oat…`) into Settings → Accounts → Claude → `Add API key or token` makes an OAuth token account that uses its subscription and switches like any other account. Claude reads OAuth tokens only from its environment, so the token lives in the account folder's `settings.json` as `env.CLAUDE_CODE_OAUTH_TOKEN`, owner-only (0600), not in the keychain. Syncing the personal settings' `env` into the account keeps the token. Before, such a token pasted as an API key was sent as an API key and failed to authenticate.

## machamy.31 — upstream `1.4.269` base · 2026-11-23

- **Shell mode for `!commands`:** when a chat-UI composer starts with `!`, its border turns to the warning color, the text goes monospace and a "Shell" chip shows; the chip removes the `!`. Desktop and phone composers both.
- **The agent answers `!commands` right away:** when the command finishes, Orca sends what was typed (`!git status`) as a message and starts a turn; the agent gets the output card with it and replies, as in Claude Code. Turning off Settings → Chat UI → `Agent answers ! commands` restores the old behavior, where the output rides along with the next message. On by default; the setting of the host the chat runs on applies.

## machamy.30 — upstream `1.4.269` base · 2026-11-23

Merged upstream through `v1.4.269` (989 commits, 18 conflicts).

- **Automatic updates (opt-in):** upstream's new `Automatic updates` switch (Settings → General → About) works in internal builds. When on, Orca downloads the new version from the company update folder, installs it and relaunches. It defaults to off. Open-source builds hide the switch and ignore it, because it would install official Orca over the fork.
- Upstream rewrote the worktree-rename persistence migration (sessions are rebuilt, not edited). The fork's three additions were moved onto the new structure: cleanup dismissals move with the worktree, tab start folders and open-file paths are remapped, and tab lists already at the destination are merged instead of overwritten.
- Upstream split the sidebar "asleep" check in two. The fork rule that exempts the repo-path checkout (rather than git's main flag) from "Hide sleeping" now uses the new check.
- Upstream moved the Markdown fence scanner to a shared folder; the fork's code-range check now imports it from there.

## machamy.29 — upstream `1.4.263` base · 2026-11-22

Merged upstream through `v1.4.263` (1,839 commits, 114 conflicts).

- **Default-worktree switch removed:** "Make Default Worktree" (the branch swap, agents follow, the drag drop zone, `orca worktree default set`, the card's `Default` badge) is gone from the code. Entries below that mention it are historical. Old settings keys (`defaultSwitch*`) left in a profile are ignored and do not affect startup.
- **`!cmd` in Chat UI:** in a chat opened as Chat UI, typing `!ls` makes Orca run the command in the chat folder and leave the result as a card, without starting an agent turn. The output goes to the agent once, with your next message (your own bubble stays as typed). It is not attached to `/command` messages and is refused while the agent is replying. Commands stop after 120 seconds and cannot read input. Works from the desktop and phone composers.
- Upstream moved the journal to SQL storage and added a ride-along path for host notes; `!` output uses it, as automation result notes do.
- Upstream turned agent statuses into a dedicated Map class; the default-worktree switch, cold restore and model badge moved off the old record-style access (which type-checks but silently reads nothing).
- The updater test harness upstream deleted is kept for the fork contract tests.

## machamy.28 — upstream `1.4.256` · 2026-11-11

Merged upstream through `v1.4.256` (1,996 commits, 128 conflicts). Upstream moved most of the sidebar, editor, settings and runtime folders, so the fork's features were laid back on top of the new layout.

- **Claude API key accounts:** Settings → Accounts → Claude → `Add API key` saves an Anthropic API key as an account you can pick in the status bar switcher next to subscription accounts. The key stays in the macOS keychain (a 0600 file elsewhere) and the account folder's `apiKeyHelper` reads it. Keys can be added on this device (host) only, and they show no subscription usage.

- **Sidebar cards:** upstream now draws cards from a JSON template. The repo-path star, the `Primary` badge and the `Default` badge are wired back through template facts (`ws.isDefaultCheckout`, `ws.isDefaultWorktree`).
- **Markdown default view:** upstream added a setting of the same name (source or rich, rich by default). The fork adds preview and keeps preview as the default.
- **Hide sleeping:** picking the next row after the active workspace is removed also keeps the repo-path checkout visible.
- Fork cases inside test files upstream removed as low value moved to `*.fork.test.ts`.
- Two pieces of upstream code moved to stay under the line limit; check them on the next merge: the two cache invalidations in `workspace-creation.ts` now run inside the fork mixin's `invalidateCachesAndSeedCreatedWorktree`, and `createSidebarHostOptionsSelector` moved unchanged from `use-section-rows.ts` to `sidebar-host-options-selector.ts`.
- The fork gate config now follows upstream's shared-worker project; before, most fork tests were silently skipped.

## machamy.27 — upstream `1.4.246` · 2026-11-05

- **Open-source builds now point to the fork on GitHub.** The update settings say the fork has no
  automatic updates and where to find new versions, with a button that opens `machamy/orca`.
  Internal builds don't show this.
- **An agent restarting Orca no longer leaves its Claude settings in the app.** Restarting from a
  terminal passed values like `CLAUDE_CONFIG_DIR` into the app, so new terminals ran under another
  account. Packaged builds drop these values at startup.

## machamy.26 — upstream `1.4.246` · 2026-11-04

- **In-app updates keep the `.app` folder.** Squirrel replaces `Orca.app` as a whole by default;
  internal builds turn on `SquirrelMacEnableDirectContentsWrite` so only `Contents` is swapped and
  the Dock pin survives the update. Public builds are unchanged.

## machamy.25 — upstream `1.4.246` · 2026-11-04

No upstream merge. Defines an internal build whose built-in updater reads the company update folder.

### Internal and open-source builds split at build time

- Setting the `ORCA_INTERNAL_UPDATE_FEED_URL` build variable makes an internal build; leaving it out
  makes an open-source one. The address lives only in the build environment, so open-source builds
  never carry it.
- Internal versions use `.internal.` instead of `.local.`, visible in Settings and About.
- Internal builds check only the folder's `latest-mac.yml`. Official release lookups, update nudges
  and build-channel switching are all blocked so two paths never overwrite the same app.
  `officialUpdateChecks` does not apply there; Settings shows a notice instead.
- Open-source behavior is unchanged.

### One first install through the script

- machamy.24 and earlier only know the official path, so they cannot find builds in the internal
  folder. Moving to the internal build takes one run of the install command.

---

## machamy.24 — upstream `1.4.246` · 2026-11-02

No upstream merge. Official update alerts are off by default.

### Official Orca update alerts are off by default

- A fork build (`1.4.246-machamy.24`) compares as **older** than the official release with the same
  number (`1.4.246`), so Orca's "update available" card offered the official build — installing it
  replaces the fork.
- Background checks (startup, the daily interval, window focus, wake, update campaigns) now run only
  when **Settings → General → Updates → "Notify about official Orca releases"** is on. Off by default.
- Checks you start yourself (the Check for Updates button and menu item) still work.
- A fork contract test (`updater.fork-official-checks-gate.test.ts`) pins off, on and the explicit check.

---

## machamy.23 — upstream `1.4.246` · 2026-11-02

Merges upstream **1.4.245 → 1.4.246** (560 commits). No new fork features.

### Upstream merge (560 commits, `1.4.245` → `1.4.246`)

- 188 fixes · 67 features. The 175 `main` commits after the 1.4.246 cut came along too (the 7 fixes only on the tag are all on `main`).
- Notable: **Chat UI ships** (its experimental switch is gone), GitHub and VS Code themes with a theme catalog,
  window background opacity and blur, a "Match Terminal" app theme, sub-agent lists collapsed by default,
  needs-input alerts split from finished alerts, "Open in" on the explorer context menu, branch-only history
  pages, plugin hooks, status bar items and isolated frames, and silent updates for unedited Orca skills.

### What the fork re-touched

11 conflicts.

- **Modules upstream moved**: the fork's cold-restore, default-worktree-switch and model-badge code follow
  agent-session resume (`shared/agent-session/lifecycle/`) and the option catalog
  (`shared/agent-session/options/`). The worktree jump palette moved into a folder; the fork's test edits came along.
- **Chat UI shipped**: the experimental Chat UI switch is gone, so its two cases left the fork's experimental
  pane test. The fork's experimental entries (model badge, browser markdown handoff) stay.
- **Line limits**: in five files upstream grew, fork code moved into its own modules — the worktree-create
  Unity seed (`workspace-creation-unity-seed.ts`), Unity IPC registration (`startup/fork-ipc-handlers.ts`),
  the CLI `worktree default set` group, the hook server's model route, and the sidebar card's switch-stage
  and terminal-tab rows.
- `AGENTS.md`: upstream turned "First Class Citizens" into a list; the fork's "no repo writes during a build"
  moved under Footguns.

---

## machamy.22 — upstream `1.4.245` · 2026-10-31

Merges upstream **1.4.244 → 1.4.245** (395 commits). No new fork features.

### Upstream merge (395 commits, `1.4.244` → `1.4.245`)

- 210 fixes · 22 features. The 131 `main` commits after the 1.4.245 cut came along too (the one fix only on the tag is on `main` as well).
- Notable: web link preview cards and GitHub PR/issue hover cards in chat, a shortcut and
  `orca tab create --split` to open a browser tab in a right split, pasting images into annotation
  comments, agents driving sign-in and payment popups, resolving merge conflicts from the phone, and
  idle WSL hosts exiting on their own.
- Upstream removed about 300 low-value test suites.

### What the fork re-touched

13 conflicts.

- **Unity tint in the context menu**: upstream now reads the worktree catalog only while the menu is
  open. So the cache-copy confirm and the tint picker, which outlive the menu, keep their siblings:
  open and cache copy read the list at click time, and the tint picker uses the last open-menu list.
  The "Open in Unity" shortcut reads the same way, dropping one catalog subscription.
- **Worktree-folder indentation test**: upstream deleted the indentation suite; the fork's case now
  lives in its own file.
- Added the fork's worktree-folder row to upstream's new per-host project header test.

---

## machamy.21 — upstream `1.4.244` · 2026-10-29

Merges upstream **1.4.237 → 1.4.244** (2,049 commits). No new fork features.

### Upstream merge (2,049 commits, `1.4.237` → `1.4.244`)

- 1,032 fixes · 138 features. The 293 `main` commits after the 1.4.244 tag came along too.
- Notable: Chrome Web Store extensions in the built-in browser, edit queued messages in the chat
  composer, "Close tab" on a single-pane terminal's context menu, "Copy file path" in the link popover,
  `orca worktree create --branch`, "Quit and Stop All Sessions" in the app menu and tray, German, Turkish,
  Russian and Traditional Chinese UI, saving large remote files, paging big remote folders and previewing
  remote images/PDF/audio/video, Groovy/CUDA/Glimmer highlighting, one Theme list for app and terminal.
- Workspace sleep moved into the main process. The window follows main's sleep notices, and main
  resumes the slept agents.

### What the fork re-touched

63 conflicts.

- **Sleep (default-worktree switch)**: with sleep in main, the switch's keep-browser-records rule now
  rides the window's sleep-notice handling (`default-worktree-switch-browser-keep.ts`).
- **"Open in VS Code"**: upstream now falls back to the `code` CLI inside the app bundle itself, so the
  fork module that did the same was removed. Its Cursor fallback went with it.
- **File preview → editor handoff**: upstream rewrote how a preview opens; the handoff and its fallback
  open sit on top again.
- **Cold-restore resume**: upstream added "attach to the pane main resumed" first; the fork's
  duplicate-resume gate follows it, moved into its own module.
- **Terminal ownership**: upstream centralized the check; the fork's "exclude migrated terminals"
  condition is appended to its result.
- **CLI terminal help**: upstream's new text (`orca terminal read --screen` etc.) moved into the
  fork's split file.
- **Unity shortcut titles**: added "Open in Unity" / "Open in Rider" to upstream's shortcut title table.
- Split some fork code into separate files to stay under the line limits (model-badge route class,
  UI event types, card extra-rows hook).

---

## machamy.20 — upstream `1.4.237` · 2026-10-22

Merges upstream **1.4.220 → 1.4.237** (3,021 commits). No new fork features; the fork's
features are re-seated on top of the parts upstream restructured.

### Upstream merge (3,021 commits, `1.4.220` → `1.4.237`)

- 1,251 fixes · 307 features. The 1.4.237 tag carries only its release marker beyond main, so
  everything in the tag is included.
- Highlights: built-in browser new-tab page, address-bar suggestions, per-site zoom and appearance,
  camera/mic/location prompts; an `Auto` agent permission mode; Codex skills in the Chat UI;
  Antigravity chats; adding Claude/Codex accounts on a paired server; `orca terminal set-pane-title`;
  guarded file writes that refuse to overwrite a file changed elsewhere.
- Tooling moved to TypeScript 7 · Vite 8 · Vitest 5.

### Fork-side work

92 conflicts, plus 8 files upstream moved or deleted.

- **Sidebar list**: upstream moved the row builder to `src/shared/sidebar-list` and replaced lineage
  nesting with an occurrence plan. Worktree-folder rows are rebuilt on it
  (`shared/sidebar-list/worktree-folder-rows.ts`); only membership resolution stays in the window.
  A lineage subtree follows its root's folder as a whole.
- **Default-checkout predicates**: default-checkout-first ordering, hide-default-branch, and the
  sleeping-sweep exemption moved into upstream's shared modules; the rule that the repo-path checkout
  stays the default after an in-place switch is re-applied there.
- **Runtime class chain**: upstream regrouped it by folder; the default-worktree commands link is
  re-inserted. Identity migration now carries the host-qualified target.
- **Sleep**: upstream changed the result shape, so the default-switch sleep (keeps browser records)
  is its own function.
- **Cold-restore resume**: the duplicate-resume claim and post-resume bookkeeping now live inside
  upstream's single resume spawner, alongside its hidden-pane deferral.
- **Shutdown layout capture**: upstream now builds from the stored tree, which subsumes the fork's
  split-shrink fix; upstream's version is used as is.
- **Markdown preview**: upstream added GitHub callouts and remark-breaks back; the fork keeps
  GitHub's own alert markup and soft-break joining.
- **Browser → editor handoff**: updated to upstream's file-access API (owner target, path checks).
- **Runtime capabilities**: upstream split them by area; the fork's two moved to
  `fork-runtime-capabilities.ts`.
- **Fork test gate**: vitest now runs per-runtime projects, which had turned the gate into the full
  suite; fixed.

---

## machamy.19 — upstream `1.4.220` · 2026-10-04

Upstream cut **1.4.220** the day machamy.18 was installed, so this merges the remaining
**157 commits**. No new fork features.

### Upstream merge (157 commits, `1.4.219` → `1.4.220`)

- fix 43 · feat 10. Everything in the 1.4.220 tag is in, including its tag-only packaging fix
  (#25128, Windows/Linux).
- Notable: linking GitHub PRs and GitLab issues/MRs from `orca worktree create/set` (`--pr`,
  `--gitlab-issue`, `--gitlab-mr`), `orca worktree set --unread/--read`, per-repo external
  worktree visibility, folder workspaces in keyboard navigation, lighter list refreshes from
  reused git queries (#24923), opening CSV/TSV from the OS, and Jcode agent support.

### What the fork adjusted

7 conflicts.

- **Hook server**: upstream added a "status hooks off" gate. The fork's statusline
  model/effort endpoint sits behind it, so turning status hooks off also stops badge reports.
- **Window-services tests are upstream's file again.** The harness and TCC test file the fork
  had split out for the line cap became duplicates once upstream did the same cleanup;
  upstream's 31 tests pass unchanged on fork code, so the two fork files are gone.
- The sidebar reveal path feeds the fork's worktree-folder expansion from upstream's new
  host-scoped lineage inputs.
- The `orca-cli` skill guide carries both upstream's new examples and the fork's
  default-worktree-switch notes.

### Verification

- Fork contract suite **131 files / 1,712 tests** pass. Typecheck and lint 0 errors.

## machamy.18 — upstream `1.4.219` · 2026-10-03

Catches up **720 upstream commits** to the latest release, **1.4.219**. No new fork features.

### Upstream merge (720 commits, `1.4.212` → `1.4.219`)

- fix 373 · test 86 · feat 69 · perf 52. What matters most for this fork:
  - **Codex**: runs in Orca terminals without Codex 0.157+'s shared background server
    (#23900). Opening a terminal no longer **strips or reverts hooks in the real `~/.codex`**
    (#23552), and an Esc-cancelled turn now settles (#24332).
  - **Worktrees**: creation stops rescanning large repositories (#24346); git relists only
    the repo that changed (#23998).
  - **Sidebar**: an agent that retitles its pane to the project name (Codex) keeps its row
    while it runs (#23948) — upstream fixed at the root, by foreground process, what the fork
    had patched by title.
  - **Markdown preview**: very large documents render only what is on screen, so they no
    longer freeze (#24880).
  - **Terminal**: background terminals no longer open as duplicate tabs (#24458), one tab
    changing no longer re-renders every tab (#24261), and Reset Terminal was added (#23602).
  - **Claude**: older Claude versions no longer discard the whole settings file (#23614).
- Most new upstream features are for SSH remote servers (`orcad`), plus Qoder, DeepSeek and
  Freebuff agent support and mid-turn message cards in Chat UI.

### What the fork adjusted

Resolved 30 conflicts (20 + 10 across two passes).

- **Title-derived agent rows now use upstream's implementation.** #23948 solves the same
  problem more broadly, so the fork's `worktree-title-agent-identity.ts` is gone. The fork's
  regression cases (a Claude pane titled with only a task, a tab that never launched an
  agent, dead panes) pass unchanged on upstream's logic.
- **The statusline wrapper (machamy.17) sits inside upstream's version-aware install plan.**
  When upstream retires its statusline for an old Claude, the wrapper unwraps first so
  upstream recognizes its own entry.
- **Preview rendering moved into upstream's new structure.** Upstream pulled the plugin
  lists into `markdown-preview-plugins.ts` and renders large documents in a worker. The
  fork's soft-break joining and GitHub alerts live in those lists, so they **apply to large
  documents too** (pinned by a test); GitHub-flavored HTML and table column resizing are
  rewired into the new surface. GitHub-flavored HTML is offered for ordinary-size documents
  only (the large path keeps the default sanitizer).
- The post-switch note to agents is sent as `driving` input under upstream's new input kinds.
- Cleanup to match upstream removals: the now-duplicate `agentSubagentsEqual` fork module
  and the removed agent-trust IPC registration.

### Verification

- Fork contract suite **130 files / 1,686 tests** pass. Typecheck and lint 0 errors.

## machamy.17 — upstream `1.4.212` · 2026-09-28

No upstream merge. Makes the model/effort badge actually follow the agent.

### The badge reads model and effort from the statusline

- **The badge could not follow a mid-session model switch.** machamy.12 assumed Claude
  puts model and effort on every tool hook; the official SDK types show hooks carry
  **effort only** (the model arrives once, on SessionStart). So the model came from the
  scraped startup frame, went stale on `/model` and vanished once the frame scrolled.
- **Only the statusline receives model and effort on every refresh.** A fork wrapper now
  sits in the statusLine slot: it reads both, tells Orca **only when they change**, then
  runs the command that was there (your own status line, or Orca's usage feed) — **the
  terminal's status line does not change at all.** The badge uses this value first.
- The settings entry reads "run the wrapper if present, else the original command", so a
  settings file carried to a machine without Orca still shows its status line. Uninstalling
  Orca's hooks restores the original command. A user who deleted the status line is left alone.
- After an Orca restart the next refresh reports again (the hook server's port change is
  the signal).
- Main remembers the last value per pane, so a badge that mounts late (opening a terminal
  after reading a document, or after a renderer reload) shows what already arrived. It is
  also kept on disk: Claude reruns its statusline only on activity, so without it an idle
  pane's badge would be empty right after an Orca restart.
- macOS and Linux only. Windows and remote (SSH) panes keep reading hooks and the frame.

### "Open in VS Code" did nothing useful

- Orca opens VS Code with the `code` command, which only exists once VS Code's "Shell Command:
  Install 'code' command in PATH" has been run; without it, opening failed with "Could not open
  workspace folder" even though the app was installed.
- On macOS, when PATH has no `code`, Orca now uses **the CLI inside the VS Code app bundle**
  (`/Applications`, `~/Applications`), and likewise for Insiders and Cursor, including SSH remote opens.

## machamy.16 — upstream `1.4.212` · 2026-09-26

No upstream merge. One feature for reading wide preview tables.

### Resizable preview table columns (remembered per file)

- Hover the **right edge of a header cell** in a preview table: the cursor turns ↔ and a
  blue line shows. Drag to resize that column; **double-click** the edge to return it to
  automatic width.
- Widths are **remembered per file and table**, across reopening and restarting Orca. If
  a table's column count changes (the document was edited into a different table), its
  saved widths are not applied.
- **View-only.** The markdown file is never touched; widths live only in this device's Orca
  app storage (nothing is written in the repo or a remote workspace, so nothing can reach
  git). The 200 most recently resized files are kept.
- GitHub has no such control, but a table you have not resized looks exactly as on GitHub.

## machamy.15 — upstream `1.4.212` · 2026-09-26

Aligns with upstream's latest release, **1.4.212**. machamy.14 merged upstream `main`, but
upstream never bumps the version on `main`; it tags release branches (`v1.4.212`) instead.
So the build was mostly newer than 1.4.212 yet still labeled `1.4.197`. This rev catches
up `main` again and labels the base with the latest release tag.

### Upstream merge (66 commits, label `1.4.197` → `1.4.212`)

- fix 41 · refactor 4 · feat 3. **The one substantive fix that only 1.4.212 had, the Codex
  0.157+ startup failure (#22878, a socket path too long in Orca-managed homes), is in.**
  The rest of the 1.4.212 tag's difference is version bumps, release CI and a
  release-only revert, so there is nothing else to take.
- **The label comes from a `FORK_UPSTREAM_RELEASE` file.** `package.json` keeps upstream's value
  (1.4.197): upstream's hourly tooling and tests assume it stays low, and changing it would
  conflict on every merge. Only the local build (`build:mac`) uses the file as its base
  version; bump it to the latest tag when catching up.
- One upstream test had been failing quietly since machamy.13 (the fork's added
  `extensionSuffixes` field in the source-control filter state). Its expectations are fixed
  and it is now on the fork contract list.
- Upstream features: Cursor usage tracking, a one-time tip for agent session search, and
  native Claude chats recording subagent status.
- Merged upstream's rule that a folder project's root is its default workspace with the
  fork's rule that, after a default-worktree switch, the repo-path checkout is the default
  (folders follow upstream, git repos follow the fork).
- Upstream deleted a Windows process-list helper it no longer used; the Unity editor lookup
  now reads the Windows process table directly.

### Verification

- Fork contract suite **122 files / 1,573 tests** and the merge-affected areas **1,432
  files / 13,112 tests** pass. Typecheck and lint 0 errors.

## machamy.14 — upstream `1.4.197` · 2026-09-25

Catches up **1,307 upstream commits**. No new fork features. The upstream version
stays `1.4.197` (upstream cut no `release:` commit in between). The default-worktree
switch stays: it was not what conflicted — its share of the 11 conflicted files it
touched was a line or two each.

### Markdown preview that looks like GitHub (follow-up to machamy.13's preview)

- **The body uses GitHub's styles.** Light is `#ffffff` with `#1f2328` text; dark is GitHub's
  dark default, `#0d1117` with `#f0f6fc`. 16px body at 1.5 line height, rules under h1/h2,
  inline code chips, `#f6f8fa` code blocks, bordered and striped tables, a left bar on
  quotes and a heavy hr, all at GitHub's values. Only the preview body changes; review
  notes, search and the toolbar keep Orca's look.
- **Inline code vanished on a light app.** The preview read the theme once when it opened,
  so opening it while macOS was dark and Orca light froze it dark: the code chip became 10%
  white on white, and only its padding showed as gaps. It now uses upstream's reactive
  theme hook (`useDocumentDarkTheme`).
- **Text wrapped at 60% of the width.** Upstream's new review notes reserve a 220–300px
  note column beside **every** block, even with no notes, so multi-line paragraphs wrapped
  narrow while one-liners ran full width. The column now exists only on blocks with a note
  or an open composer. The hover `+` button is unchanged.
- Inline `<code>` no longer leaks a `node="[object Object]"` attribute.
- **GitHub alerts.** `> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` and `[!CAUTION]`
  showed as a quote with the literal marker. They now render as GitHub's alerts: colored
  bar, icon and title (GitHub's colors; titles stay English, as on GitHub).
- **Line breaks like a GitHub file view.** The preview turned every source newline into
  `<br>`, which is how comments render. GitHub joins those lines when showing a `.md`
  file, and now so does the preview; explicit breaks (two trailing spaces or `\`) stay.
  Sidebar comment rendering keeps its breaks, since those are comments.
- Code-block comments are no longer italic, matching GitHub.
- **Task lists and footnotes like GitHub.** Checkboxes came out as Orca's custom box or the
  native one depending on the item; they are now GitHub's native disabled checkbox (dark
  styled in dark). Footnotes render small and muted under a rule, with a text `↩` rather
  than an emoji. The last paragraph of an alert no longer adds bottom space.
- **Footnote and anchor links did not jump.** The sanitizer prefixes ids with
  `user-content-`, but the preview matched ids exactly, so footnote links
  (`#user-content-fn-1`, whose real id carries the prefix twice) and `#links` to raw-HTML
  ids went nowhere. Like GitHub, it now also tries the prefixed id.

### Upstream merge (1,307 commits, `1.4.197` unchanged)

- By type: fix 602 · **perf 224** · feat 166 · test 87 · refactor 64.
- By area: **mobile 208** · native chat 97 · relay 63 · terminal 54 · runtime 37 ·
  orchestration 22 · browser 21 · editor 20 · agent status 19 · sidebar 13.
- Notable upstream features: **bundled ripgrep** (local, WSL, SSH search), **Jupyter
  notebooks rendered as notebooks and run in a persistent kernel**, **agent-session
  history search** (`orca search`, across computers), **default terminal shell** and
  shell-argument settings, terminal **inline images**, **collapsed unchanged regions**
  in diffs, **multi-line range** diff comments, **base-ref picker** in the New Workspace
  composer, per-project **gh account binding**, a setting to turn off preview tabs, and
  ZCode, Muse Code and OpenCode 2 harnesses.
- **Upstream removed Agent Map entirely** (#20929). The fork's workspace-menu tests on
  that surface lost their subject and left the contract list; the same actions stay in
  the sidebar menu.

### What the fork adjusted

Resolved 25 conflicts. Upstream again dissolved files into facades
(`src/shared/rpc-contract/*`); fork edits were transplanted into the new modules:

- **RPC schemas.** `StrictOptionalBoolean`, the `worktree.defaultSet` selector and the
  worktree-folder fields moved into upstream's new `rpc-contract` modules; the params
  catalog was regenerated.
- **CLI.** Upstream's `terminal create --shell` moved into the fork's split-out
  `specs/terminal.ts`.
- **Worktree ID migration.** Upstream's new row re-pointing (closed-terminal tombstones,
  client-hosted browser pages) merged into the fork's session-migration module.
- **Agent status cache.** Upstream made the cache read-only, so the direct write during
  worktree migration now goes through upstream's `admitLegacyAgentStatus`. Both the
  fork's `effort` field and upstream's `modelSwitchCommand` survive.
- **Line caps.** Five files upstream grew went over `max-lines` because of the fork's
  share. No disable comments — the fork's share moved into its own files: fork settings
  types (`fork-global-settings.ts`), title-based agent identity
  (`worktree-title-agent-identity.ts`), the default-switch menu item, Unity seed
  scheduling, and the browser URL sync's `worktreeId` lookup. `global-settings-types.ts`
  and `browser-page-pane.tsx` are now one line off, or identical to, upstream, which
  makes the next merge lighter.
- **Two fork bugs caught by new upstream tests.**
  - The Unity seed re-listed worktrees right after a create. That scan could start before
    the create path recorded the new worktree's metadata and cache a stale name. It now
    lists only for Unity projects whose seeding was not declined.
  - The temporary diagnostic added to chase vanishing tabs **walked every terminal tab on
    every store update**, so each update got slower with workspace count. It now compares
    only when the tab map actually changed.
- **Two new upstream tests aligned with fork behavior.** Upstream saves an edited
  `<details>` with `class="orca-details"` added; the fork keeps the source opening tag
  (machamy.8's save-time corruption fix). The two summary-image/math edit tests now
  expect that.

### Verification

- Fork contract suite **120 files / 1,517 tests** pass. Typecheck 0 errors, lint on
  changed files 0 errors, no `max-lines` disables added.

## machamy.13 — on upstream `1.4.197` · 2026-09-25

Makes reviewing code and reading docs easier. No upstream merge.

### Markdown preview is back in the toggle, and is the default view

- The rich editor refuses raw HTML, prose generics (`List<Foo>`) and anything over
  50k characters; such docs dead-ended at "editable only in code mode". The renderer
  was never missing — upstream moved preview to a **separate tab** in #849 and dropped
  it from the toggle, but left the in-pane preview path in both the edit and diff
  surfaces.
- That path is exposed again: the editor's top-right toggle is **Source · Rich ·
  Preview · Changes**. Preview renders like GitHub (GFM tables and task lists, raw
  HTML, `<details>`, highlighted code, cross-document links).
- **Markdown opens in Preview by default.** Settings → Editor → "Markdown Default
  View" picks Preview, Rich or Source; the per-file toggle still wins.
- **Diffs can switch to Preview too** (rendering the modified side). Their default
  stays Source — a diff tab is opened to see changes, which a preview would hide.
- Note: an unfenced `List<MetaRewardDto>` loses `<MetaRewardDto>` as an unknown tag,
  exactly as on GitHub. Backticks keep it.

### Source Control filter: by extension, with a review preset

- The filter was a path substring, so `.cs` dragged in `Foo.cs.meta`, `Foo.csproj`
  and `style.css`, and several extensions could not be asked for at once. Tokens
  written as extensions (`.cs .json .md`, `*.cs`, `.cs.meta`) now match the path's
  **ending** and OR together; a bare word keeps its substring meaning, so folder
  searches are unchanged. Working-tree groups and the committed-vs-base list share it.
- A **`.cs .json .md` chip** beside the input leaves just the files a human reads when
  reviewing agent output; a second click clears it.

### Verification

- Fork gate **120 files / 1,468 tests** green; typecheck and lint 0.
- Two rendered-app checks: a seven-extension fixture through the filter, and a doc the
  rich editor refuses (raw HTML, prose generics, >50k chars) opening in the GitHub-style
  preview by default and toggling Source ↔ Preview. Also rendered a real 135KB internal
  doc and checked it by eye.

## machamy.12 — on upstream `1.4.197` · 2026-09-09

Fixes machamy.11's badge appearing on some agent panes and not others. Digging
into it found a defect **a layer below the badge**.

### Orca was discarding Claude's model and effort

- Claude puts the model in use and the effort applied to the current turn on
  **every tool-use hook** (PreToolUse, PostToolUse, Stop, …) — as
  `model: { id, display_name }` and `effort: { level }` (effort is also exposed as
  the `CLAUDE_EFFORT` environment variable).
- The shared normalizer keeps **string fields only**:
  `if (typeof value !== 'string') return undefined`. Both of Claude's values are
  objects, so both were dropped — and `buildClaudeStatusPayload` never passed them
  in the first place. **A Claude pane's status row has never carried a model.**
- machamy.11's badge therefore leaned on its only remaining source, the startup
  frame scraped off the screen. That frame is printed once and never redrawn: it
  scrolls away (badge goes blank) and a mid-session `/model` leaves it **wrong**.

Both values are now read off the hook and carried on the status row
(`claude-model-effort-fields.ts`). The model uses `display_name` rather than the
dated id — the name the user picked in `/model`.

### Badge precedence corrected

- **The reported status row now wins for both model and effort.** It refreshes on
  every tool-use hook, so a mid-session `/model` or `/effort` is picked up on the
  next tool call.
- The startup frame is **demoted to a fallback**, and its effort is used only when
  the model the frame names is the model being displayed — an effort left over from
  a model the session has since left would state a pairing the agent is not running.
- Side benefit: with the model finally landing on the status row, every other
  surface that reads that row learns the Claude session's model too.

### Unity auto-seed had been dead since machamy.9

- The call that CoW-clones the default checkout's `Library` into a fresh worktree
  used to live at `orca-runtime.ts:24937`. The machamy.9 merge took upstream's
  split of that file (40,904 → 58 lines) and **the call went with it.** The seeder
  and its tests survived, so the gate stayed green — a function nobody invoked,
  with passing tests. New Unity worktrees have only been seedable from the
  context menu since.
- Re-transplanted at its original position (`orca-runtime-create-managed-worktree.ts`,
  right after the local worktree is materialized). The logic lives in
  `runtime-local-worktree-unity-seed.ts` so the upstream file carries a single
  fork line, and **a source census now pins that line** — the next merge that
  swallows it turns the gate red.

### The webview server's `node_modules` — solved with no fork code

- Every worktree was missing `web/node_modules` (~419MB) and needed a fresh
  `npm install`. Upstream already has the answer: a repo-root **`.worktreeinclude`**
  listing gitignored paths to copy into each new worktree — by **APFS CoW clone**
  on macOS, seconds and shared blocks (`materializeWorktreePaths(..., 'copy')` →
  `cloneWorktreePathWithApfs`). Absent paths are skipped silently, so a project
  without a webview server is untouched.
- Nothing was added to the fork. One line on the project side:
  ```
  web/node_modules
  ```

### Verification

- 3 new unit files (12 field-reader, 3 ingestion, 5 seed-call-site cases) registered
  in the fork gate: **117 files / 1,445 tests** green. Runtime suite: 1,259 green. Typecheck 0, lint 0.
- The ingestion test feeds real hook payloads and asserts a **mid-session model
  switch is tracked**, not pinned.
- Both Playwright checks re-run in the rendered app: the badge reads `Opus · High`
  from the status row, its right-click menu moves it, and a vertical split gives
  each pane a badge within its own bounds.
- machamy.11 shipped a test asserting the wrong precedence was correct. Flipped.

## machamy.11 — on upstream `1.4.197` · 2026-09-07

No upstream merge. One fork feature: **every agent pane names the model and
reasoning effort it is running, in one of its corners.**

### Model and effort badge

- A pill like `Opus · High` sits in a corner of **each agent pane** — Claude and
  Codex alike. Per pane rather than per tab, so a split showing Claude beside
  Codex names both instead of only the focused one.
- **Left- or right-clicking the pill opens its own menu**: move it between the
  top-left, top-right and bottom-right corners, or hide it. Hiding leaves nothing
  to click, so **Settings → Experimental owns turning it back on** (and picking
  the corner).
- Bottom-right by default. A pane's top edge already carries the title and the
  split/close cluster, so a top corner sits on chrome the user reaches for.

### What entitles it to claim a value

Three sources, strongest first, because they carry different proof:

1. **Claude's own TUI header frame** — the only source carrying effort (it reuses
   the parser upstream already had).
2. **The agent's reported status row** (`AgentStatusEntry.model`) — model only.
3. **The persisted launch pick** — what Orca started the agent with, never
   evidence about what is running now.

When anything on screen came from the third source the pill is drawn **dimmed and
italic**, and its tooltip says the agent has not reported back. **Codex changes
its model inside its own picker, which Orca cannot read**, so a Codex TUI pane
usually lands there. Showing an unverified value as fact is a lie the user cannot
check, so a confirmed model beside a guessed effort still downgrades the pill.

### Verification

- 20 new unit tests across 3 files, registered in the fork contract gate:
  **116 files / 1,426 tests** green. Typecheck (node, web, cli) 0 errors, lint 0.
- Two Playwright checks in the rendered app: the badge lands inside the pane it
  describes, right-click opens the menu, and choosing "Top left" really moves it.
  The second **measures a vertical split** — each pane gets its own badge, within
  its own bounds. `.pane` has no `position: relative` CSS rule, so a split looked
  like it might let the badge escape to the tab's corner; measuring showed it does
  not, and the test now pins that.

## machamy.10 — on upstream `1.4.197` · 2026-09-07

Catches the fork up to upstream by **561 commits**. No new fork features. Unlike
machamy.9, the merge swallowed **nothing** — upstream's large module-splitting
wave had already passed in machamy.9. This upstream batch is mostly **fixes (237)
and performance (136)** rather than new capability.

### Upstream merge (561 commits, `1.4.178-rc.2` → `1.4.197`)

- Commits by area: **SSH 43** · native chat 32 · **relay 23** · terminal 19 ·
  renderer 18 · cloud 14 · Windows 13 · **mobile 10** · worktrees 9 · sidebar 9 ·
  orchestration 9 · i18n 9.
- 136 of them are performance work (renderer 16 · terminal 10 · persistence 7 ·
  worktrees 9 · sidebar 5 · startup 4 · editor 4). Upstream also brought a lint
  rule for repeated sort setup and performance-regression contracts.
- Notable upstream features: structured native Claude chat moved onto the
  **Claude Agent SDK and is enabled on macOS and Linux**, **real background push
  notifications** on mobile, durable multi-agent workflows (#16904), a **Show
  Whitespace** toggle in the diff viewer, and **Korean, French and Japanese**
  locale coverage (Orca Account settings, onboarding).
- 33 further mobile and relay fixes came with it — the phone learning its desktop
  signed out, relay cell crash-rate alerts, dynamic NAT port allocation.

### What the fork had to change

Twelve conflicts were resolved and the fork contract gate reported **zero
failures**, meaning no fork behavior was lost. What remains is follow-up to
upstream's moves:

- **Unity process lookup rewired.** Upstream moved the process-table reader, so
  `unity-editor-process-lookup.ts` now reads
  `shared/process-table-snapshot-reader`. The Windows reader hands back a readonly
  view, so only that path copies before returning.
- **`visible-worktrees.ts` split.** Upstream added to the file and pushed it past
  `max-lines`. Split at a real seam instead of a disable comment — published cache
  (`visible-worktree-publication.ts`) and runtime lookups
  (`visible-worktree-runtime-lookups.ts`). Re-exports keep every import site as is.
- **Fork files registered with upstream's new census and fixture.** machamy.9's
  test stub is now declared in the browser tab-close census, and upstream's new
  Chromium error-page fixture carries the `worktreeId` the fork requires.

### One test upstream broke with its own fixture

- `orchestration-cli-subprocess` came up red. It looked like a merge regression at
  first, but a clean upstream `main` fails identically — #16904's new
  `stable_pane_required` guard disagrees with upstream's own fixture. Upstream CI
  never sees it because it does not build `out/cli`, so the file is skipped. Fixed
  by giving the fixture a live pane and a Run binding; **no production code was
  touched** and the assertions are unchanged.

### Verification

- Fork contract suite: **113 files / 1,406 tests** green. Sidebar-related suites:
  321 files / 2,735 tests green. Typecheck (node, web, cli) 0 errors, lint 0
  errors, no new `max-lines` disables.
- Classifying the full suite produced **zero fork-caused regressions**.
- Two diagnostic notes. A merge that changes `package.json` and the lockfile makes
  every pre-reinstall result untrustworthy — it ran against the old libraries. And
  running `patched-dependencies-frozen-install` directly falls back to npm, which
  strips the patches out of `node_modules`; `pnpm install --frozen-lockfile`
  restores them.
- `cross-version-agent-session-wire` was red only because it reads `HEAD` while the
  merge was still uncommitted. After the commit all 13 tests pass — an ordering
  problem, not a code one.

## machamy.9 — on upstream `1.4.178-rc.2` · 2026-09-03

Catches the fork up to upstream by **912 commits**. No new fork features; two
problems machamy.8 surfaced — the Unity shortcuts and the window-focus lookup —
are fixed.

### Unity shortcuts moved

- **`⌘⌥U` opens Unity, `⌘⌥⇧R` opens Rider.** machamy.8's `⌃⌥U`/`⌃⌥R` are
  withdrawn for two reasons: `⌃⌥U` is Rectangle's top-left-quarter tiling
  default, so the chord **resized windows** instead of opening Unity; and the
  alternative `⌥U` is a macOS dead key, so a **terminal received the umlaut**
  (`neverInTerminal` suppresses the action, not the text input). `⌘` suppresses
  text input and Rectangle lives on `⌃⌥`, so this pair avoids both. Rider takes
  the `⇧` variant because `⌘⌥R` is already workspace rename. Rebindable in
  Settings → Shortcuts.

### Unity refocus: Hub mistaken for the editor

- When a project is launched from Hub, **the Hub process carries the same
  `-projectPath`**, so the "already open" lookup could return Hub's pid —
  raising Hub's window, or naming the wrong pid in the failure popup. The cause
  was the **space** in `/Applications/Unity Hub.app/…`: splitting argv[0] at the
  first space yielded `/Applications/Unity`, basename `Unity`, which passed the
  editor check. argv[0] is now parsed with the same rules as a `-projectPath`
  value, and only an executable named exactly `Unity` (`Unity.exe`) counts. The
  seeding gate is unchanged — a Hub holding the project is still a reason not to
  clone the cache.

### Upstream merge (912 commits)

- By area: terminal 49 · renderer 43 · **mobile 31** · native-chat 22 ·
  worktree 20 · git 19 · browser 18 · Windows 17 · WSL 14 · runtime 14 · SSH 13 ·
  Codex 13 · **relay 12**.
- 26 mobile/relay fixes arrived: session-parity restore after extraction,
  host-follow tab snapshots, dismissing the keyboard after sending to an agent,
  the create-worktree sheet dying after picking a PR, reaping owned PTYs when the
  daemon dies, PTY ids carrying the relay incarnation instead of a restarting
  counter. Whether these reduce the error screens seen on the phone is a thing to
  **check**, not a claim.
- Upstream did not edit its big files — it **split them into modules and left
  thin facades** (`orca-runtime.ts` 40,904→58 lines, `ipc/pty.ts` 8,134→39,
  `useIpcEvents.ts` 4,539→7). Fork code living in those files had no home left
  and was re-ported into upstream's new modules.

### What the merge swallowed (the fork gate caught all of it)

After the 55 conflicts were resolved, the contract suite failed in 18 places —
none of which a typecheck would have caught.

- `retainSurface` on both the sleep and hibernation kills (the point is that it
  is a flag _separate_ from `keepHistory`; upstream's modules kept only the latter)
- the whole `clearDeadLeafPtyBindings` action
- the entire cold-restore resume-claim path — which also exposed two sibling
  tests that had been passing vacuously with nothing left to skip
- follow-mode wake plumbing (two store actions plus a 200-line caller) and the
  default-switch runtime plumbing
- the default-worktree switch's context-menu entry point, and the Unity menu
  with its confirm dialog
- fork IPC listener registration, and `migrations`/`shieldOnly` on
  `worktrees:changed`
- two preload listeners, and six fork fields on `RepoUpdate`
- two path-based policy helpers (the fork keys on the repo-path checkout because
  git's main-worktree flag follows the displaced side after an in-place switch)

### What upstream caught in the fork

- Three Unity files added in machamy.8 imported `node:child_process` directly.
  Upstream brought a ratchet test that watches for exactly this, and it was
  right: they now go through the shared `runProcess`/`spawnProcess`, which pins
  `windowsHide`, refuses `shell: true`, and encodes `.cmd`/`.bat` arguments.

### Verification

- Fork contract suite **113 files / 1,403 tests** green. Typecheck (node, web,
  cli) clean, lint clean, no new `max-lines` suppression (six files were split
  at real seams instead).
- The browser markdown handoff E2E re-run against the real rendered app.
- The merge changed `package.json` by 127 lines and the lockfile by 2,302, so
  until dependencies were reinstalled the suite was running against the old
  xterm. Reinstalling cleared 23 IME failures — an install-state problem, not a
  code regression.

## machamy.8 — on upstream `1.4.178-rc.2` · 2026-08-28

A revision about how documents and Unity get _opened_. Markdown that used to render
as raw source in the embedded browser now opens in the editor's rich view, documents
with `<details>` folds keep rich mode, an already-running Unity is brought to the
front instead of launched twice, and Unity/Rider open from keyboard shortcuts. The
worktree-folders feature ships as dormant code, locked away this revision.

### Browser markdown → editor handoff

- Opening `.md`/`.mdx`/`.markdown`/`.ipynb` in the embedded browser (address bar,
  the file explorer's "Open in Orca Browser", tab restore, retry — every entry
  point) lands in the editor's rich view instead of Chromium's raw source. Every
  guest URL assignment passes one choke point; a test fails the moment a fifth
  bypass appears.
- Markdown opened from the file explorer never creates a browser tab at all — no
  stray empty "New Tab". A denied authorize or failed stat falls back to the
  browser exactly as before (never a silent no-op).
- A late async probe cannot interfere: navigating elsewhere (address bar, guest
  link, SPA pushState, agent CDP goto) or switching workspaces mid-probe drops it.
  Remote workspaces are judged per file owner and left alone.
- A raw file an agent requests via `browser.goto` is deliberately served raw.
- **Markdown carrying HTML/MDX still lands rendered.** When the rich editor
  cannot represent the syntax, the handoff opens the sanitized markdown preview
  instead of raw source, with the edit tab one click away.
- **A switch restores the old behaviour.** Settings → Experimental → "Browser
  markdown handoff" off makes the browser load markdown raw as before
  (`.ipynb` handoff predates the fork and stays on). Default: on.

### Rich mode for `<details>` documents

- A document whose only "unsupported" HTML is `<details>`/`<summary>` no longer
  falls back to code-only mode. The cause: saving stamped a class onto the opening
  tag, failing the byte-preservation check — the tag is now re-emitted verbatim
  when its semantics were not edited.
- Four families of save corruption fixed alongside: literal tags stripped inside
  fenced code, `</details>` inside inline code mistaken for the real closing tag
  (exact backtick-run matching, multiline spans, block-boundary barriers),
  4-space-indented code blocks, and spans crossing headings/thematic breaks. The
  preservation gate itself is untouched — content genuinely survives, the check
  wasn't loosened.

### Unity: focus the running editor instead of launching another

- "Open in Unity" now detects an editor already running on the project and raises
  its window instead of spawning a second `-projectPath` process. Detection matches
  editor processes only — a `-batchMode` AssetImportWorker on the same path is not
  "open". Path comparison follows path syntax, not host-platform guessing.
- Window raising is per platform (macOS: System Events with unminimize + raise;
  Linux: xdotool; Windows: SetForegroundWindow). Failure shows a cause-specific
  message carrying **the Unity pid** — Accessibility and Automation denials each
  point at the right settings pane, and a missing xdotool or a windowless process
  is never blamed on permissions. A just-launched editor with no window yet says
  "still starting up" and invents no pid.
- Concurrent opens of one project are serialized; a re-click right after launch is
  suppressed by lockfile+grace so a clean quit can relaunch immediately; the seed
  gate is re-checked right before spawn so a live `Library` never races the seeder.

### Unity/Rider shortcuts

- `⌘⌥U` opens Unity, `⌘⌥⇧R` opens Rider (Rider's default binding is macOS-only —
  discovery is macOS-only, so elsewhere the chord would swallow keys for nothing).
  Rebindable in Settings → Shortcuts.
- Targets the active worktree and behaves exactly like the menu item, including the
  cache-copy offer dialog. Ineligible workspaces (SSH, runtime-hosted, folder
  workspaces, non-Unity) get silence. Never fires with terminal focus (AltGr-safe),
  yields to a plugin that claimed the chord, and refuses a worktree mid-deletion.

### Worktree folders — aboard, but locked

- Filing worktrees into named sidebar folders is complete in code (rendering,
  create/rename/nest/delete, worktree→folder conversion, old-host protection) but
  **cannot be enabled this revision** — the experimental settings row is not
  rendered. Tests pin that with the feature absent, sidebar row output is
  byte-identical to before. Planned to surface next revision behind an
  experimental toggle, default off.

### Verification

- The fork contract suite grew from 956 to **1,298 tests** (109 contract files),
  and the manifest guard — asserting every listed file still exists — finally runs
  inside the gate; before this it could not catch the list silently shrinking.
- Eight cross-vendor review rounds reproduced, fixed and pinned ~35 real defects,
  including four data-loss families, six races, wrong permission guidance, and a
  plugin-shortcut shadowing bug.

## machamy.7 — upstream `1.4.178-rc.2` · 2026-08-23

Turns the Unity worktree colour from something assigned for you into something
you pick, and choose where to see.

**Pick a worktree's Unity toolbar colour by hand.** Right-click → Unity Toolbar
Color offers Automatic, twenty palette colours, and a custom picker (which
previews the strip the choice actually paints). **Only a colour another worktree
deliberately picked is blocked** — an automatically assigned one can simply be
taken, and that worktree is reassigned; blocking those too would lock the whole
menu on a repo with as many worktrees as there are colours. Choices persist per
repo, keyed by folder name, and apply immediately via `unity:applyWorktreeTint`
without opening Unity (nothing is created in a non-Unity project); siblings whose
automatic colour moved are rewritten too, changed ones only, local only. Colour
picking lives in one shared module so the menu and the script writer cannot
drift apart. With more worktrees than colours some pair must share one — two
automatic ones, not a deliberate pick; unless all twenty are hand-picked, in
which case no automatic colour is left to give up and one lands on a pick.

**Twenty colours, in two tiers.** The original ten plus ten whose **hues sit at
the midpoints between them**: the toolbar strip keeps only the hue of the pick
at a fixed dark value, so an arbitrary second ten would have looked identical to
the first. **Automatic assignment is unchanged** — it still hashes over the first
tier's length, so existing worktrees keep their colour, and tier two is handed
out only once tier one is fully claimed. The tiers order the automatic
assignment, not the menu: all twenty are listed and pickable, tier two under
"More Colors".

**The same colour on Orca's sidebar row.** Per project: Off / Left colour bar /
Row background tint / Right colour chip — three shapes because they read very
differently at sidebar width. **The default is the left bar**, and because it is
on by default it applies **only to repos confirmed to be Unity projects**; a
plain git repo's rows stay untinted (one filesystem probe per repo per session,
showing nothing until it answers). Hovering an option previews it on the live
rows and saves nothing. All three sit outside layout flow, so a row measures the
same tinted or not, and the default checkout stays uncoloured.

**Surviving upstream merges.** `pnpm test:fork` runs exactly the fork's tests in
one command (listed in `config/fork-contract-tests.mjs`); a merge that deletes or
renames one fails a manifest meta-test loudly instead of silently shrinking the
contract. Fork code that sat on files upstream rewrites moved into fork-owned
modules — the Unity menu, the fork UI IPC listeners, the cold-restore resume
bookkeeping — so the upstream files now touch the fork through a single import
and call each.

**Packaging: `.claude/` excluded from app.asar.** It held whole agent worktree
checkouts (+76MB observed), but the real hazard is that it is written _during_ a
build: the mac build packs x64 and arm64 from one file scan, so a file that
changes size in between shifts every later asar offset and the arm64 app dies
with no log output.

**The mode-B follow E2E now keys its verdict on the tab it spawned**, not on the
agent name, so a bystander pane running the same agent can no longer make a good
switch look like a failure.

**Correction.** The long-standing note under machamy.2 that "Tell agents what
changed" only shows a toast was wrong, and is corrected in this rev: it writes
the new path and branch straight into each woken agent's pane, once per pane,
retried at 6/15/30/60/90s. Only the write is guaranteed, not the send — some
TUIs leave the text in the prompt for the user to press Enter.

Full details in the Korean canonical changelog.

## machamy.6 — on upstream `1.4.178-rc.2` · 2026-08-20

Added **a Unity colour per worktree (macOS)**: a generated editor script tints
the toolbar that holds the play controls and puts the worktree name in front of
the window title. The default worktree stays uncoloured, siblings never share a
colour, and the script is written only to a path that git ignores. Full details
in the Korean canonical changelog.

## machamy.5 — on upstream `1.4.178-rc.2` · 2026-08-20

Fixed the Unity crash on the first open of a seeded or new worktree: the Firebase
plugin's generated `google-services-desktop.json` gets a time that makes the
plugin skip regenerating it, but only when it is byte-identical to its source.
Dragging a worktree onto the default row worked again. Full details in the Korean
canonical changelog.

## machamy.4 — on upstream `1.4.178-rc.2` · 2026-08-21

Added **Open in Rider** to the Unity menu. When the worktree has no `.sln`, the
solution files are copied from the default checkout, never over an existing file.
Full details in the Korean canonical changelog.

## machamy.3 — merged upstream `1.4.178-rc.2` · 2026-08-19

Merged 564 upstream commits (including a large module restructuring) and added
**Unity worktree support (macOS)** — right-click seed via APFS copy-on-write,
live-editor guards, ask-on-first-open, per-repo auto-copy toggle — and a
**Markdown GitHub-style view** for .md files whose raw HTML the preview blocks.
The fork's sleep signal was split into `retainSurface` to avoid colliding with
upstream's new use of `keepHistory`. Full details in the Korean canonical
[`FORK_CHANGELOG.md`](FORK_CHANGELOG.md) (machamy.2 and machamy.3 sections).

## machamy.2 — on upstream `1.4.176-rc.1` · 2026-08-09

State-preservation fixes for the default-worktree switch, all observed on a real
app: tab loss/duplication on swap, dead-session reattach, agent rows demoting to
terminal rows, permanent switch refusal after restart, Korean-name transcript
collisions. Added the "keep untracked files in place" option. See the Korean
canonical changelog for the full account.

## machamy.1 — on upstream `1.4.169-rc.0` (`5f187e083`) · 2026-08-06

Example local build: `1.4.169-rc.0.machamy.1.local.<ts>.cd3aacff7`

### Added

- **Make Default Worktree.** Promote a sub-worktree to the repo's default checkout
  by **swapping the two worktrees' branches in place** — the selected branch checks
  out at the repo path, the old default at the selected worktree. No directories
  move, so git's main worktree (the `.git` holder) stays at the repo path and
  GitHub Desktop pointed at the repo folder shows the promoted branch. Uncommitted
  - staged + untracked changes follow their branch; ignored files stay put. Drag a
    worktree onto the **Default** card, or `orca worktree default set --worktree <selector>`.
- **"Agents follow their branch" toggle** (default off). Sleeps both worktrees,
  swaps their slept session content + Claude transcripts, and resumes each agent
  where its branch now lives. git's main worktree still stays at the repo path;
  only sleep/resume-capable agents (Claude, Codex) follow.
- **"Tell agents what changed" toggle** (default off). Surfaces the branch/path
  change after a switch.

### Changed

- Sidebar **default/primary** signals — star badge, repo-group sort anchor, Cmd+J
  chip, hide-default-branch filter, hide-sleeping exemption, and delete/project-
  removal guards — now key on the **repo path**, not git's `isMainWorktree`, so the
  correct row reads as "default" after a switch (no more two "defaults").

### Fixed

- **Branch-swap data safety** (found via adversarial real-git testing):
  partial stash-capture no longer strands the first worktree's uncommitted work in
  a dangling stash; a non-zero post-checkout hook no longer leaves a worktree
  detached or a spurious `recovery_required`; mid-merge / cherry-pick / revert
  worktrees are rejected up front.
- **Packaged daemon-entry boot** retries a transient post-pack `dlopen` contention
  (`ETIMEDOUT`) instead of failing the whole macOS package.
- **Three "agents follow" fixes from real-use reports:**
  - No active workspace after the switch made followed agents fork into hidden
    background tabs — the promoted default is now activated before the wake.
  - The momentary detached HEAD from `git switch --detach` made JetBrains
    (Rider) drop its caches — a temporary park branch keeps HEAD symbolic.
  - **Root cause of terminals closing instead of moving:** daemon session ids
    embed the spawn-time worktree id; after the content swap the ownership check
    rejected the preserved id and bare-attached to the dead session — blank pane,
    tab auto-closed. Panes with a sleeping record now clear the stale binding and
    cold-restore `--resume` at the new path; live tabs' `startupCwd` is remapped;
    the follow wake mounts every slept agent tab (idle ones included) on both
    sides so the move is visible. (Cause confirmed 4x by a 21-agent adversarial
    review + a store-level simulation test.)

### Commits

> The history was squashed into one commit, so every hash below points at that
> single commit (`b4270893`). They used to be per-commit: the fork's 88 commits
> were rewritten because real project and branch names from a private repository
> had leaked into commit messages and test fixtures. The summary column is still
> the original commit subjects, so what landed when is still readable.

| hash       | summary                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------- |
| `b4270893` | feat(worktree): default-worktree switch with agent-safe hardening                           |
| `b4270893` | fix(build): retry packaged daemon-entry boot on post-pack dlopen contention                 |
| `b4270893` | fix(sidebar): key default-workspace UI on the repo path, not git isMainWorktree             |
| `b4270893` | refactor(worktree): make default switch a branch swap, keeping git main in place            |
| `b4270893` | fix(worktree): harden branch swap against data loss and stuck-state edge cases              |
| `b4270893` | feat(worktree): add "agents follow" and "notify" toggles to default switch                  |
| `b4270893` | fix(worktree): surface followed agents and avoid detached HEAD on switch                    |
| `b4270893` | fix(worktree): resume followed agents after a default switch instead of closing their tabs  |
| `b4270893` | fix(worktree): re-seed follow-switch sleeping records lost to swap-window churn             |
| `b4270893` | fix(worktree): stop mounted panes from consuming follow-switch records at sleep             |
| `b4270893` | fix(worktree): re-home open editor tabs when agents follow a default switch                 |
| `b4270893` | fix(worktree): carry every workspace window through the follow switch                       |
| `b4270893` | fix(worktree): codex follow support + remaining per-workspace state remaps                  |
| `b4270893` | feat(worktree): drive the full default-switch flow from the CLI (--follow-agents --ui-flow) |
| `b4270893` | fix(cli): register the default-switch booleans so --follow-agents actually transmits        |
| `b4270893` | test(worktree): mode-B follow-switch E2E harness driving the live app via CLI               |
| `b4270893` | fix(worktree): show followed agents in the sidebar immediately after a switch               |
| `b4270893` | feat(worktree): show a moving-agents indicator during the default switch                    |

### Verification status

- **E2E-verified against the live app** (`config/scripts/mode-b-follow-e2e.mjs`,
  CLI-driven): claude+codex simultaneously, round-trip resume with the SAME
  provider sessions — 5 consecutive iterations (10 swaps) all green. Sidebar
  chips appear pre-hook (seeded from sleeping records); a "Moving agents…"
  spinner row covers the transition window.
- **Confirmed in real use**: editor file loading, Rider cache survival, sidebar
  visibility (visual).
- **Verified** (tests/simulation): full window preservation — terminal tabs +
  splits, open editor files + dirty buffers, browser tabs, file-tree expansion,
  reopen stacks, search panel, nav history, diff tabs — surviving restart (main
  persistence remap). Pane self-respawn during the swap is guarded; lost records
  re-seed from a snapshot.
- **Known residuals**: plain shell terminal tabs reopen fresh after a swap (a
  shell process cannot move); combined-diff/conflict-review tabs are excluded
  from the rekey (reopen them); a tiny mid-swap debounced-write race window.
- **Not implemented (as of this rev)**: auto-injecting the notify note into a live
  TUI agent's input (no safe, verifiable mechanism at the time). Implemented later
  in `b4270893` (2026-08-14) — see the correction under machamy.2 in the Korean
  canonical changelog for its scope and remaining limit.
- **Temporary diagnostics**: `mode_b_*`/`sleeping_record_delete`/`worktree_purge`
  breadcrumbs land in `main.trace.ndjson`; to be removed once confirmed.
