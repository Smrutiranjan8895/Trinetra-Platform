export interface BallotZoneClient {
  issueToken(boothId: string, token: string): Promise<{ expires_at_ms: number }>;
  revokeToken(boothId: string): Promise<void>;
}

/** Internal HTTP client from Verification Server (:4000) to Ballot Service (:4001). */
export function createHttpBallotClient(
  baseUrl: string,
  serviceSecret: string,
): BallotZoneClient {
  return {
    async issueToken(boothId: string, token: string): Promise<{ expires_at_ms: number }> {
      const res = await fetch(`${baseUrl}/internal/issue`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-service-secret': serviceSecret,
        },
        body: JSON.stringify({ booth_id: boothId, token }),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Ballot service /internal/issue failed (${res.status}): ${text}`);
      }
      return (await res.json()) as { expires_at_ms: number };
    },

    async revokeToken(boothId: string): Promise<void> {
      const res = await fetch(`${baseUrl}/internal/revoke`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-service-secret': serviceSecret,
        },
        body: JSON.stringify({ booth_id: boothId }),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Ballot service /internal/revoke failed (${res.status}): ${text}`);
      }
    },
  };
}
