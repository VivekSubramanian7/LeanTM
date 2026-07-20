/** Dev-only: skip invite emails and allow accept without magic-link session. */
export function isDevSkipInviteEmail(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.LEAN_TM_DEV_SKIP_INVITE_EMAIL === "true"
  );
}
