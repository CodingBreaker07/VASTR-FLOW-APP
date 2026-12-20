import crypto from 'node:crypto';
import argon2 from 'argon2';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { UserModel } from '../../../database/models/User.js';
import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';
import { recordAuditLog } from '../services/auditService.js';

export const loginSchema = z
  .object({
    email: z.string().email().max(120),
    password: z.string().min(8).max(128),
    deviceInfo: z.string().max(160).optional(),
  })
  .strict();

export const refreshSchema = z
  .object({
    refreshToken: z.string().min(20).max(512),
    deviceInfo: z.string().max(160).optional(),
  })
  .strict();

export const pushTokenSchema = z
  .object({
    expoPushToken: z.string().min(10).max(200),
  })
  .strict();

export const createStaffSchema = z
  .object({
    name: z.string().min(2).max(80),
    email: z.string().email().max(120),
    phone: z.string().min(8).max(20),
    role: z.enum(['OWNER', 'MANAGER', 'CASHIER']),
    password: z.string().min(10).max(128),
  })
  .strict();

function hashRefreshToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function signAccessToken(user: { _id: unknown; role: string; email: string; name: string }): string {
  return jwt.sign(
    { sub: String(user._id), role: user.role, email: user.email, name: user.name, typ: 'access' },
    env.jwtAccessSecret,
    { algorithm: 'HS256', expiresIn: env.jwtAccessExpiresIn as jwt.SignOptions['expiresIn'] }
  );
}

function signRefreshToken(userId: string, familyId: string): string {
  return jwt.sign({ sub: userId, fid: familyId, jti: crypto.randomUUID(), typ: 'refresh' }, env.jwtRefreshSecret, {
    algorithm: 'HS256',
    expiresIn: `${env.jwtRefreshExpiresDays}d`,
  });
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, password, deviceInfo } = req.body as z.infer<typeof loginSchema>;
    const user = await UserModel.findOne({ email: email.toLowerCase() }).select('+passwordHash +refreshTokens');

    if (!user || !user.isActive) {
      await recordAuditLog({
        action: 'LOGIN_FAILED',
        entityType: 'User',
        afterState: { email },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });
      throw new AppError('Invalid credentials', 401);
    }

    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      throw new AppError('Account temporarily locked due to repeated failed attempts. Try again later.', 429);
    }

    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= 5) {
        user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      }
      await user.save();
      await recordAuditLog({
        actorId: user._id,
        actorRole: user.role,
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: String(user._id),
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });
      throw new AppError('Invalid credentials', 401);
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastLoginAt = new Date();

    const familyId = crypto.randomUUID();
    const refreshToken = signRefreshToken(String(user._id), familyId);
    const accessToken = signAccessToken(user);

    // Prune expired tokens and keep max 10 active device sessions
    const activeTokens = user.refreshTokens
      .filter((t) => !t.revokedAt && t.expiresAt.getTime() > Date.now())
      .slice(-9);

    activeTokens.push({
      tokenHash: hashRefreshToken(refreshToken),
      familyId,
      expiresAt: new Date(Date.now() + env.jwtRefreshExpiresDays * 86_400_000),
      revokedAt: null,
      deviceInfo,
    });
    user.refreshTokens = activeTokens;
    await user.save();

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      action: 'LOGIN_SUCCESS',
      entityType: 'User',
      entityId: String(user._id),
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      accessToken,
      refreshToken,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function refreshAccessToken(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { refreshToken, deviceInfo } = req.body as z.infer<typeof refreshSchema>;
    let decoded: { sub: string; fid: string; typ: string };
    try {
      decoded = jwt.verify(refreshToken, env.jwtRefreshSecret, { algorithms: ['HS256'] }) as {
        sub: string;
        fid: string;
        typ: string;
      };
    } catch {
      throw new AppError('Invalid or expired refresh token', 401);
    }

    if (decoded.typ !== 'refresh') {
      throw new AppError('Invalid token type', 401);
    }

    const user = await UserModel.findById(decoded.sub).select('+refreshTokens');
    if (!user || !user.isActive) {
      throw new AppError('Unauthorized', 401);
    }

    const incomingHash = hashRefreshToken(refreshToken);
    const matching = user.refreshTokens.find((t) => t.tokenHash === incomingHash);

    if (!matching) {
      throw new AppError('Refresh session not found', 401);
    }

    // Reuse detection: if a previously rotated/revoked token is replayed, revoke the entire token family
    if (matching.revokedAt) {
      for (const rec of user.refreshTokens) {
        if (rec.familyId === matching.familyId) {
          rec.revokedAt = new Date();
        }
      }
      await user.save();
      await recordAuditLog({
        actorId: user._id,
        actorRole: user.role,
        action: 'TOKEN_REUSE_REVOKED',
        entityType: 'User',
        entityId: String(user._id),
        afterState: { familyId: matching.familyId },
        ipAddress: req.ip,
      });
      throw new AppError('Session compromised and revoked. Please sign in again.', 401);
    }

    if (matching.expiresAt.getTime() < Date.now()) {
      throw new AppError('Refresh token expired', 401);
    }

    matching.revokedAt = new Date();
    const newRefreshToken = signRefreshToken(String(user._id), matching.familyId);
    user.refreshTokens.push({
      tokenHash: hashRefreshToken(newRefreshToken),
      familyId: matching.familyId,
      expiresAt: new Date(Date.now() + env.jwtRefreshExpiresDays * 86_400_000),
      revokedAt: null,
      deviceInfo: deviceInfo ?? matching.deviceInfo,
    });
    await user.save();

    const accessToken = signAccessToken(user);
    res.json({ accessToken, refreshToken: newRefreshToken });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { refreshToken } = req.body as { refreshToken?: string };
    if (req.user && refreshToken) {
      const user = await UserModel.findById(req.user.id).select('+refreshTokens');
      if (user) {
        const hash = hashRefreshToken(refreshToken);
        const rec = user.refreshTokens.find((t) => t.tokenHash === hash);
        if (rec) {
          for (const item of user.refreshTokens) {
            if (item.familyId === rec.familyId) {
              item.revokedAt = new Date();
            }
          }
          await user.save();
        }
      }
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function registerPushToken(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { expoPushToken } = req.body as z.infer<typeof pushTokenSchema>;
    await UserModel.updateOne({ _id: req.user!.id }, { $addToSet: { expoPushTokens: expoPushToken } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function createStaffUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = req.body as z.infer<typeof createStaffSchema>;
    const existing = await UserModel.findOne({ email: data.email.toLowerCase() }).lean();
    if (existing) {
      throw new AppError('Email already registered', 409);
    }

    const passwordHash = await argon2.hash(data.password, { type: argon2.argon2id });
    const created = await UserModel.create({
      name: data.name,
      email: data.email.toLowerCase(),
      phone: data.phone,
      role: data.role,
      passwordHash,
      isActive: true,
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'USER_CREATE',
      entityType: 'User',
      entityId: String(created._id),
      afterState: { email: created.email, role: created.role },
      ipAddress: req.ip,
    });

    res.status(201).json({
      id: String(created._id),
      name: created.name,
      email: created.email,
      role: created.role,
    });
  } catch (err) {
    next(err);
  }
}
