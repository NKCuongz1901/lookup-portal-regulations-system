// Only completed public destinations are accepted after authentication.
export function portalReturnPath(value: string | null | undefined): string {
  return value === "/tra-cuu" ? "/tra-cuu" : "/";
}
