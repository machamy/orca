/** Whether a version names an internal fork build, which updates only from its own company folder. */
export function isInternalBuildVersion(version: string): boolean {
  return /-machamy\.\d+(?:\.\d+)?\.internal\./.test(version)
}
