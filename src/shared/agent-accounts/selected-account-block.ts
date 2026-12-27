import { switchDestinationBlock, type SwitchDestinationAccount } from './switch-destination'

/** Fork: like `switchDestinationBlock`, for an account already in use. A person picked its pasted token, so that alone doesn't block it. */
export function selectedAccountBlock(
  account: SwitchDestinationAccount,
  paused: ReadonlySet<string>
): ReturnType<typeof switchDestinationBlock> {
  const block = switchDestinationBlock(account, paused)
  return block === 'paused' && !paused.has(account.id) ? undefined : block
}
