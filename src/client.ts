import { AtpAgent } from "@atproto/api";
import { saveSessionConfig } from "@/config";
import type { SessionConfig } from "@/lib/types";

/**
 * Create an authenticated AT Protocol client from a saved session.
 *
 * This function does NOT take a password — authentication happens
 * during `bsky login`. Here we only resume and refresh the saved
 * JWT tokens. If the refresh token has expired, the user must
 * run `bsky login` again.
 */
export async function createClient(
  session: SessionConfig,
  profile?: string,
): Promise<AtpAgent> {
  // Refresh tokens are single-use: always persist the newest one, including
  // any the agent rotates mid-run. Saving an already-used token works only
  // until the server's reuse grace period ends, then the login is dead.
  let saved: Promise<void> | undefined;
  const agent = new AtpAgent({
    service: session.host,
    persistSession: (event, data) => {
      if (event !== "update" || !data) return;
      const { did, handle, accessJwt, refreshJwt } = data;
      saved = saveSessionConfig(
        { ...session, did, handle, accessJwt, refreshJwt },
        profile,
      );
    },
  });

  try {
    // resumeSession() performs the refresh itself; don't refresh again here.
    await agent.resumeSession({
      did: session.did,
      handle: session.handle,
      accessJwt: session.accessJwt,
      refreshJwt: session.refreshJwt,
      active: true,
    });
  } catch (err: unknown) {
    // The agent keeps its session when the failure was only transient
    if (agent.session) {
      throw new Error(
        `Could not refresh session: ${err instanceof Error ? err.message : err}`,
      );
    }
    throw new Error("Session expired. Run 'bsky login' to re-authenticate.");
  }
  await saved;
  return agent;
}
