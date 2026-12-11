const feedUrl = process.env.ORCA_INTERNAL_UPDATE_FEED_URL

/** Fork: internal builds bake in the folder they update from; every other build gets null. */
export const internalUpdateFeedDefine = {
  ORCA_INTERNAL_UPDATE_FEED_URL: feedUrl ? JSON.stringify(feedUrl) : 'null'
}
