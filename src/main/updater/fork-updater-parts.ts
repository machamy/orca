import { INTERNAL_UPDATE_FEED_URL } from '../../shared/internal-build'
import type { ReleaseBuild } from '../../shared/updater/release-channel'
import { mainProcessState } from '../startup/main-process-state'
import { ChosenBuildChecks as UpstreamChosenBuildChecks } from './checks/chosen-build-checks'
import { TeamUpdateRules as UpstreamTeamUpdateRules } from './lifecycle/team-update-rules'
import { UpdaterSettings as UpstreamUpdaterSettings } from './lifecycle/updater-settings'
import {
  fetchNudge as fetchUpstreamNudge,
  shouldApplyNudge,
  type NudgeConfig
} from './nudges/nudge-campaign'
import { ReleaseFeedPin as UpstreamReleaseFeedPin } from './releases/release-feed-pin'
import { UpdateFeed as UpstreamUpdateFeed } from './releases/update-feed'

export { shouldApplyNudge }

// A fork build reads as older than the same official release, so an unasked check would offer that.
function mayCheckUnasked(): boolean {
  return (
    INTERNAL_UPDATE_FEED_URL !== null ||
    mainProcessState.nativeSettings?.getSettings().officialUpdateChecks === true
  )
}

export class UpdaterSettings extends UpstreamUpdaterSettings {
  // On a public build the notify switch alone turns checks off.
  override areBackgroundChecksEnabled(): boolean {
    return INTERNAL_UPDATE_FEED_URL
      ? super.areBackgroundChecksEnabled()
      : mayCheckUnasked() && !this.isTeamUpdatesDisabled()
  }

  // An unattended install would put official Orca over the fork.
  override isAutomaticDownloadAndInstallEnabled(): boolean {
    return INTERNAL_UPDATE_FEED_URL !== null && super.isAutomaticDownloadAndInstallEnabled()
  }
}

export class UpdateFeed extends UpstreamUpdateFeed {
  // Every release address passes here, so one that slips past a refusal still reads our folder.
  override pointAt(url: string): void {
    super.pointAt(INTERNAL_UPDATE_FEED_URL ?? url)
  }
}

export class TeamUpdateRules extends UpstreamTeamUpdateRules {
  constructor(private readonly parts: ConstructorParameters<typeof UpstreamTeamUpdateRules>[0]) {
    super(parts)
  }

  // Team rules approve official tags, which our folder never has; "no updates" still counts.
  override allows(version: string): boolean {
    return INTERNAL_UPDATE_FEED_URL && this.parts.feed.source === 'release'
      ? !this.parts.settings.isTeamUpdatesDisabled()
      : super.allows(version)
  }

  // A required update installs without asking, and on a public build that is official Orca.
  override requires(version: string): boolean {
    return INTERNAL_UPDATE_FEED_URL !== null && super.requires(version)
  }
}

export class ReleaseFeedPin extends UpstreamReleaseFeedPin {
  constructor(private readonly parts: ConstructorParameters<typeof UpstreamReleaseFeedPin>[0]) {
    super(parts)
  }

  override async pinDefault(
    ...args: Parameters<UpstreamReleaseFeedPin['pinDefault']>
  ): ReturnType<UpstreamReleaseFeedPin['pinDefault']> {
    if (!INTERNAL_UPDATE_FEED_URL) {
      return super.pinDefault(...args)
    }
    this.parts.feed.pointAt(INTERNAL_UPDATE_FEED_URL)
    return 'ready'
  }
}

export class ChosenBuildChecks extends UpstreamChosenBuildChecks {
  constructor(private readonly parts: ConstructorParameters<typeof UpstreamChosenBuildChecks>[0]) {
    super(parts)
  }

  override async list(
    ...args: Parameters<UpstreamChosenBuildChecks['list']>
  ): Promise<ReleaseBuild[]> {
    return INTERNAL_UPDATE_FEED_URL ? [] : super.list(...args)
  }

  override async checkPinnedBuild(
    ...args: Parameters<UpstreamChosenBuildChecks['checkPinnedBuild']>
  ): Promise<void> {
    if (INTERNAL_UPDATE_FEED_URL) {
      this.parts.status.send({ state: 'not-available', userInitiated: true })
      return
    }
    await super.checkPinnedBuild(...args)
  }
}

/** Campaigns announce official releases. */
export async function fetchNudge(): Promise<NudgeConfig | null> {
  return !INTERNAL_UPDATE_FEED_URL && mayCheckUnasked() ? fetchUpstreamNudge() : null
}
