import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from '../config/env.js';

export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
  referrerPolicy: { policy: 'no-referrer' },
});

export const strictCors = cors({
  origin(origin, callback) {
    // Mobile native apps often omit Origin header; allow if no Origin or explicitly allowlisted
    if (!origin) {
      return callback(null, true);
    }
    if (env.allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origin not permitted by CORS policy'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Device-Id'],
  credentials: false,
  maxAge: 600,
});

export const enforceHttpsInProd = (req: Request, res: Response, next: NextFunction): void => {
  if (env.isProd && req.protocol !== 'https' && req.headers['x-forwarded-proto'] !== 'https') {
    res.status(403).json({ error: 'HTTPS is required' });
    return;
  }
  next();
};

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Rate limit exceeded. Slow down requests.' },
});

function stripDangerousKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripDangerousKeys);
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith('$') || k.includes('.') || k === '__proto__' || k === 'constructor' || k === 'prototype') {
        continue;
      }
      clean[k] = stripDangerousKeys(v);
    }
    return clean;
  }
  return value;
}

export const sanitizeNoSqlInput = (req: Request, _res: Response, next: NextFunction): void => {
  if (req.body && typeof req.body === 'object') {
    req.body = stripDangerousKeys(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const sanitizedQuery = stripDangerousKeys(req.query) as Record<string, unknown>;
    for (const key of Object.keys(req.query)) {
      if (!(key in sanitizedQuery)) {
        delete req.query[key];
      }
    }
  }
  if (req.params && typeof req.params === 'object') {
    req.params = stripDangerousKeys(req.params) as Record<string, string>;
  }
  next();
};
