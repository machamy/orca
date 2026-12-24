const PANE_ENV_NAME =
  /^(CLAUDE|ORCA_(AGENT_|APP_VERSION$|CLAUDE_|CLI_BIN_DIR$|CODEX_HOME$|IMAGE_PROTOCOL$|OPENCODE_|PANE_KEY$|RUNTIME_SOURCE_|TAB_ID$|TERMINAL_HANDLE$|USER_DATA_PATH$|WORKSPACE_ID$|WORKTREE_ID$))/

// An agent restarting Orca from a pane hands its session env to the app through `open`, and every new terminal would then run under that session's Claude account.
export function dropInheritedPaneEnv(env: NodeJS.ProcessEnv): void {
  if (env.CLAUDECODE === undefined && env.ORCA_PANE_KEY === undefined) {
    return
  }
  // Orca points a pane at its own OpenCode folder and notes the person's folder beside it.
  const personsOpenCodeFolder =
    env.OPENCODE_CONFIG_DIR === env.ORCA_OPENCODE_CONFIG_DIR && env.ORCA_OPENCODE_SOURCE_CONFIG_DIR
  for (const name of Object.keys(env)) {
    if (PANE_ENV_NAME.test(name)) {
      // `ORCA_CODEX_HOME` repeats a `CODEX_HOME` that Orca set; left alone it passes for the user's own.
      const agentName = name.replace(/^ORCA_/, '')
      if (env[agentName] === env[name]) {
        delete env[agentName]
      }
      delete env[name]
    }
  }
  if (personsOpenCodeFolder) {
    env.OPENCODE_CONFIG_DIR = personsOpenCodeFolder
  }
}
