import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/config", () => ({
  saveSessionConfig: vi.fn(),
}));

import { createClient } from "./client";
import { saveSessionConfig } from "@/config";

const session = {
  host: "https://bsky.social",
  bgs: "https://bsky.network",
  handle: "alice.bsky.social",
  did: "did:plc:test",
  accessJwt: "access-0",
  refreshJwt: "refresh-0",
};

// Uses the real AtpAgent against a fake server that rotates single-use tokens.
describe("createClient", () => {
  let current: number;
  const fetchMock = vi.fn();

  beforeEach(() => {
    current = 0;
    vi.mocked(saveSessionConfig).mockReset();
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (input, init) => {
      const req = new Request(input, init);
      expect(req.url).toContain("com.atproto.server.refreshSession");
      if (req.headers.get("authorization") !== `Bearer refresh-${current}`)
        return Response.json(
          { error: "ExpiredToken", message: "Token has been revoked" },
          { status: 400 },
        );
      current++;
      return Response.json({
        did: session.did,
        handle: session.handle,
        accessJwt: `access-${current}`,
        refreshJwt: `refresh-${current}`,
        emailConfirmed: true,
        didDoc: {},
      });
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("refreshes once and saves the newest tokens", async () => {
    const agent = await createClient(session);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(agent.session?.refreshJwt).toBe("refresh-1");
    expect(saveSessionConfig).toHaveBeenCalledExactlyOnceWith(
      { ...session, accessJwt: "access-1", refreshJwt: "refresh-1" },
      undefined,
    );
  });

  it("stays logged in across repeated runs", async () => {
    let stored = session;
    vi.mocked(saveSessionConfig).mockImplementation(async (s) => {
      stored = s as typeof session;
    });
    for (let run = 0; run < 3; run++) await createClient(stored, "work");
    expect(stored.refreshJwt).toBe("refresh-3");
    expect(saveSessionConfig).toHaveBeenLastCalledWith(stored, "work");
  });

  it("reports an expired session when the token is rejected", async () => {
    await expect(
      createClient({ ...session, refreshJwt: "used" }),
    ).rejects.toThrow("Session expired");
    expect(saveSessionConfig).not.toHaveBeenCalled();
  });

  it("does not call a network failure an expired session", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    await expect(createClient(session)).rejects.toThrow(
      "Could not refresh session",
    );
    expect(saveSessionConfig).not.toHaveBeenCalled();
  });
});
