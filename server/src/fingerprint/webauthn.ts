import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
  type VerifiedAuthenticationResponse,
  type VerifiedRegistrationResponse,
} from '@simplewebauthn/server';
import type { VerificationDatabase, SessionRow } from '../db/verification.js';
import type { AuditService } from '../audit/auditService.js';
import type { SessionService } from '../sessions/sessionService.js';

export interface WebAuthnConfig {
  rpID: string;
  rpName: string;
  origin: string;
}

export interface WebAuthnVerifier {
  generateRegistrationOptions: typeof generateRegistrationOptions;
  verifyRegistrationResponse: typeof verifyRegistrationResponse;
  generateAuthenticationOptions: typeof generateAuthenticationOptions;
  verifyAuthenticationResponse: typeof verifyAuthenticationResponse;
}

interface PendingChallenge {
  challenge: string;
  voterId: string;
  expiresAtMs: number;
}

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function parseTransports(raw: string | null): AuthenticatorTransportFuture[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AuthenticatorTransportFuture[]) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * WebAuthn FIDO2/Passkey biometric fingerprint provider & ceremony coordinator (PRD §7.1 B4-B7).
 * Uses hardware/platform authenticators (Touch ID, Windows Hello, Android fingerprint) when available;
 * the Verification Console falls back cleanly to SimulatedFingerprintProvider when unsupported.
 */
export class WebAuthnService {
  private readonly challenges = new Map<string, PendingChallenge>();
  private readonly origins: string[];
  private readonly verifier: WebAuthnVerifier;

  constructor(
    private readonly db: VerificationDatabase,
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
    private readonly config: WebAuthnConfig,
    verifier?: Partial<WebAuthnVerifier>,
  ) {
    this.origins = config.origin
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    this.verifier = {
      generateRegistrationOptions,
      verifyRegistrationResponse,
      generateAuthenticationOptions,
      verifyAuthenticationResponse,
      ...verifier,
    };
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [key, entry] of this.challenges.entries()) {
      if (entry.expiresAtMs <= now) {
        this.challenges.delete(key);
      }
    }
  }

  async createRegistrationOptions(
    voterId: string,
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    this.pruneExpired();
    const voter = this.db.getVoter(voterId);
    if (!voter) {
      throw new Error(`Voter not found: ${voterId}`);
    }

    const existingCreds = this.db.listWebAuthnCredentialsForVoter(voterId);
    const options = await this.verifier.generateRegistrationOptions({
      rpName: this.config.rpName,
      rpID: this.config.rpID,
      userName: voter.voter_id,
      userDisplayName: voter.full_name,
      userID: new Uint8Array(Buffer.from(voter.voter_id, 'utf8')),
      attestationType: 'none',
      excludeCredentials: existingCreds.map((c) => ({
        id: c.cred_id,
        transports: parseTransports(c.transports),
      })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'required',
      },
    });

    this.challenges.set(`reg:${voterId}`, {
      challenge: options.challenge,
      voterId,
      expiresAtMs: Date.now() + CHALLENGE_TTL_MS,
    });
    return options;
  }

  async verifyRegistration(
    voterId: string,
    response: RegistrationResponseJSON,
    actor: string,
  ): Promise<{ verified: boolean; cred_id: string | null }> {
    this.pruneExpired();
    const pending = this.challenges.get(`reg:${voterId}`);
    if (!pending || pending.expiresAtMs <= Date.now()) {
      throw new Error('Registration challenge missing or expired');
    }
    this.challenges.delete(`reg:${voterId}`);

    const verification: VerifiedRegistrationResponse =
      await this.verifier.verifyRegistrationResponse({
        response,
        expectedChallenge: pending.challenge,
        expectedOrigin: this.origins,
        expectedRPID: this.config.rpID,
        requireUserVerification: true,
      });

    if (!verification.verified || !verification.registrationInfo) {
      this.audit.log(actor, 'WEBAUTHN_REGISTER_FAILED', { voter_id: voterId });
      return { verified: false, cred_id: null };
    }

    const { credential } = verification.registrationInfo;
    this.db.saveWebAuthnCredential({
      cred_id: credential.id,
      voter_id: voterId,
      public_key: Buffer.from(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports ? JSON.stringify(credential.transports) : null,
    });

    this.audit.log(actor, 'WEBAUTHN_REGISTERED', {
      voter_id: voterId,
      cred_id: credential.id,
    });
    return { verified: true, cred_id: credential.id };
  }

  async createAuthenticationOptions(
    sessionId: string,
  ): Promise<PublicKeyCredentialRequestOptionsJSON> {
    this.pruneExpired();
    const session = this.db.getSession(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    const creds = this.db.listWebAuthnCredentialsForVoter(session.voter_id);
    if (creds.length === 0) {
      throw new Error(`No WebAuthn passkey registered for voter ${session.voter_id}`);
    }

    const options = await this.verifier.generateAuthenticationOptions({
      rpID: this.config.rpID,
      allowCredentials: creds.map((c) => ({
        id: c.cred_id,
        transports: parseTransports(c.transports),
      })),
      userVerification: 'required',
    });

    this.challenges.set(`auth:${sessionId}`, {
      challenge: options.challenge,
      voterId: session.voter_id,
      expiresAtMs: Date.now() + CHALLENGE_TTL_MS,
    });
    return options;
  }

  async verifyAuthentication(
    sessionId: string,
    response: AuthenticationResponseJSON,
    actor: string,
  ): Promise<{ verified: boolean; session: SessionRow }> {
    this.pruneExpired();
    const pending = this.challenges.get(`auth:${sessionId}`);
    if (!pending || pending.expiresAtMs <= Date.now()) {
      throw new Error('Authentication challenge missing or expired');
    }
    this.challenges.delete(`auth:${sessionId}`);

    const cred = this.db.getWebAuthnCredential(response.id);
    if (!cred || cred.voter_id !== pending.voterId) {
      throw new Error('Credential not registered for this voter');
    }

    let verification: VerifiedAuthenticationResponse;
    try {
      verification = await this.verifier.verifyAuthenticationResponse({
        response,
        expectedChallenge: pending.challenge,
        expectedOrigin: this.origins,
        expectedRPID: this.config.rpID,
        credential: {
          id: cred.cred_id,
          publicKey: new Uint8Array(cred.public_key),
          counter: cred.counter,
          transports: parseTransports(cred.transports),
        },
        requireUserVerification: true,
      });
    } catch (err) {
      this.audit.log(actor, 'WEBAUTHN_AUTH_ERROR', {
        session_id: sessionId,
        voter_id: pending.voterId,
        error: (err as Error).message,
      });
      const updated = await this.sessions.submitFingerprint({
        sessionId,
        passed: false,
        method: 'webauthn',
        actor,
      });
      return { verified: false, session: updated };
    }

    if (verification.verified) {
      this.db.updateWebAuthnCounter(cred.cred_id, verification.authenticationInfo.newCounter);
    }

    const session = await this.sessions.submitFingerprint({
      sessionId,
      passed: verification.verified,
      method: 'webauthn',
      actor,
    });

    this.audit.log(actor, 'WEBAUTHN_AUTH_RESULT', {
      session_id: sessionId,
      voter_id: pending.voterId,
      verified: verification.verified,
    });

    return { verified: verification.verified, session };
  }
}
