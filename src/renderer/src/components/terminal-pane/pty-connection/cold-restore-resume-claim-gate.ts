import { useAppStore } from '@/store'
import { recordRendererCrashBreadcrumb } from '@/diagnostics/crash-reporting/crash-breadcrumb-recorder'
import {
  releaseAgentSessionResume,
  tryClaimAgentSessionResume
} from '@/lib/agent-provider-session-single-owner'
import { shouldClearResumeClaimLoserRecord } from '../cold-restore-resume-claim'
import { applyResumedAgentBookkeeping } from '../cold-restore-resume-bookkeeping'
import type { ConnectPanePtySession } from './connect-pane-pty-session'
import { bindDeferredColdRestoreAndSnapshot as bindUpstream } from './deferred-cold-restore-and-snapshot'
import type { ColdRestoreAgentResumeStartup, FreshSpawnOptions } from './startup/fresh-spawn-types'
import { startPaneThroughMainThenAttach } from './spawn/main-pane-start-request'
import { mainResumedSleepPane } from './spawn/main-resumed-sleep-pane'
import { attachResumeCheck } from './spawn/main-pane-resume-banner'
import { mainStartsPane } from './spawn/main-starts-pane'

type ColdRestoreResume = (
  startup: ColdRestoreAgentResumeStartup | null,
  options: FreshSpawnOptions,
  automatic?: boolean
) => Promise<string | null>

/** Only the pane that wins the provider-session claim resumes; the rest start fresh. */
export function bindDeferredColdRestoreAndSnapshot(session: ConnectPanePtySession): void {
  bindUpstream(session)
  const resume: ColdRestoreResume = session.spawnColdRestoreAgentResume
  session.spawnColdRestoreAgentResume = (
    startup: ColdRestoreAgentResumeStartup | null = session.buildColdRestoreAgentResumeStartup(),
    options: FreshSpawnOptions = {},
    automatic?: boolean
  ): Promise<string | null> => {
    if (!startup || startup.resumeSource?.cancelled || mainResumedSleepPane(session, startup)) {
      return resume(startup, options, automatic)
    }
    const claimLoser = startColdRestoreResumeClaimLoser(session, startup, options)
    if (claimLoser) {
      return claimLoser
    }
    let refused = false
    const resumedInMain = attachResumeCheck(session, null)
    const onAgentResumeUnavailable = (): void => {
      refused = true
      options.onAgentResumeUnavailable?.()
    }
    const spawned = resume(startup, { ...options, onAgentResumeUnavailable }, automatic)
    // Main can hand its start back to this window, so who started the pane shows only afterwards.
    trackClaimedColdRestoreResume(session, startup, spawned, (ptyId) =>
      mainStartsPane(session) ? resumedInMain(ptyId) : !refused
    )
    return spawned
  }
}

/** Null when this pane wins the resume claim; otherwise its fresh-spawn fallback. */
function startColdRestoreResumeClaimLoser(
  session: ConnectPanePtySession,
  startup: ColdRestoreAgentResumeStartup,
  options: FreshSpawnOptions
): Promise<string | null> | null {
  if (tryClaimAgentSessionResume(startup.agent, startup.resumeProviderSession)) {
    return null
  }
  // Another pane already resumes this session; without the gate a wake burst spawned two `--resume`s.
  recordRendererCrashBreadcrumb('resume_claim_lost', {
    agent: startup.agent,
    session: (startup.resumeProviderSession?.id ?? '').slice(-10)
  })
  const paneKeyToClear = shouldClearResumeClaimLoserRecord(
    session.getSleepingRecordForPane(useAppStore.getState()),
    startup
  )
  if (paneKeyToClear) {
    useAppStore.getState().clearSleepingAgentSession(paneKeyToClear)
  }
  return startPaneThroughMainThenAttach(session, () => session.startFreshSpawn(null, options))
}

/** Release the claim once the spawn settles, then record which session a resumed pane runs. */
function trackClaimedColdRestoreResume(
  session: ConnectPanePtySession,
  startup: ColdRestoreAgentResumeStartup,
  spawned: Promise<string | null>,
  resumed: (ptyId: string) => boolean
): void {
  const release = (): void =>
    releaseAgentSessionResume(startup.agent, startup.resumeProviderSession)
  // A resumed agent emits no hook until its next event, so nothing else would know its session.
  void spawned.then((spawnedPtyId) => {
    release()
    // The start may answer with a plain shell instead of the conversation.
    if (!spawnedPtyId || session.disposed || !resumed(spawnedPtyId)) {
      return
    }
    applyResumedAgentBookkeeping(useAppStore.getState(), {
      cacheKey: session.cacheKey,
      tabId: session.deps.tabId,
      worktreeId: session.deps.worktreeId,
      agent: startup.agent,
      providerSession: startup.resumeProviderSession,
      launchToken: startup.launchToken
    })
  }, release)
}
