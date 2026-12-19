import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@trinetra/shared';
import type { VerificationDatabase } from '../db/verification.js';

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
}

declare module 'express-serve-static-core' {
  interface Request {
    authUser?: AuthTokenPayload;
  }
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export function hashPasswordSync(plain: string, rounds = 10): string {
  return bcrypt.hashSync(plain, rounds);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function signJwt(payload: AuthTokenPayload, jwtSecret: string): string {
  return jwt.sign(payload, jwtSecret, { expiresIn: '8h' });
}

export function verifyJwt(token: string, jwtSecret: string): AuthTokenPayload {
  const decoded = jwt.verify(token, jwtSecret) as jwt.JwtPayload;
  if (
    typeof decoded.sub !== 'string' ||
    (decoded.role !== 'polling_officer' && decoded.role !== 'presiding_officer')
  ) {
    throw new Error('Malformed JWT claims');
  }
  return { sub: decoded.sub, role: decoded.role };
}

export function requireAuth(jwtSecret: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.header('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing bearer token' });
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    try {
      req.authUser = verifyJwt(token, jwtSecret);
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}

export function requireRole(allowed: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Unauthenticated' });
      return;
    }
    if (!allowed.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Insufficient role permissions' });
      return;
    }
    next();
  };
}

export function createLoginLimiter(enabled: boolean) {
  return rateLimit({
    windowMs: 60_000,
    max: enabled ? 5 : 1000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many login attempts; please wait 1 minute.' },
  });
}

export async function authenticateOfficer(
  db: VerificationDatabase,
  userId: string,
  password: string,
): Promise<AuthTokenPayload | null> {
  const user = db.getUser(userId);
  if (!user) return null;
  const ok = await verifyPassword(password, user.password_hash);
  if (!ok) return null;
  return { sub: user.user_id, role: user.role };
}
