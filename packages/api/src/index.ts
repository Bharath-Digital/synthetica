import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { secureHeaders } from 'hono/secure-headers';
import { timing } from 'hono/timing';

import type { Env } from './types.js';
import { authMiddleware } from './middleware/auth.js';
import { rateLimitMiddleware } from './middleware/rateLimit.js';
import { sentryMiddleware } from './middleware/sentry.js';
import { performanceMiddleware } from './middleware/performance.js';

import healthRoutes from './routes/health.js';
import brandsRoutes from './routes/brands.js';
import ciseRoutes from './routes/cise.js';
import strategyRoutes from './routes/strategy.js';
import shadowRoutes from './routes/shadow.js';
import assetsRoutes from './routes/assets.js';
import demographicsRoutes from './routes/demographics.js';
import personasRoutes from './routes/personas.js';
import predictionsRoutes from './routes/predictions.js';
import adReceptionRoutes from './routes/ad-reception.js';
import organicViralRoutes from './routes/organic-viral.js';

const app = new Hono<{ Bindings: Env }>();

// Global middleware
app.use('*', sentryMiddleware);
app.use('*', performanceMiddleware);
app.use('*', logger());
app.use('*', timing());
app.use('*', secureHeaders());

// CORS configuration
app.use('*', cors({
  origin: [
    'http://localhost:3000',
    'https://synthetica.bharathdigital.com',
    'https://synthetica.pages.dev',
    'https://synthetica-dashboard.pages.dev',
  ],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  exposeHeaders: ['X-Request-Id', 'X-RateLimit-Remaining'],
  maxAge: 86400,
  credentials: true,
}));

// Health check (no auth required)
app.route('/api/v1/health', healthRoutes);

// Rate limiting for all API routes
app.use('/api/v1/*', rateLimitMiddleware);

// Auth middleware for protected routes
app.use('/api/v1/brands/*', authMiddleware);
app.use('/api/v1/cise/*', authMiddleware);
app.use('/api/v1/strategy/*', authMiddleware);
app.use('/api/v1/shadow/*', authMiddleware);
app.use('/api/v1/assets/*', authMiddleware);
app.use('/api/v1/demographics/*', authMiddleware);
app.use('/api/v1/personas/*', authMiddleware);
app.use('/api/v1/predictions/*', authMiddleware);
app.use('/api/v1/ad-reception/*', authMiddleware);
app.use('/api/v1/organic-viral/*', authMiddleware);

// Mount routes
app.route('/api/v1/brands', brandsRoutes);
app.route('/api/v1/cise', ciseRoutes);
app.route('/api/v1/strategy', strategyRoutes);
app.route('/api/v1/shadow', shadowRoutes);
app.route('/api/v1/assets', assetsRoutes);
app.route('/api/v1/demographics', demographicsRoutes);
app.route('/api/v1/personas', personasRoutes);
app.route('/api/v1/predictions', predictionsRoutes);
app.route('/api/v1/ad-reception', adReceptionRoutes);
app.route('/api/v1/organic-viral', organicViralRoutes);

// 404 handler
app.notFound((c) => {
  return c.json({
    success: false,
    error: 'Not found',
  }, 404);
});

// Error handler
app.onError((err, c) => {
  console.error('Unhandled error:', err);
  return c.json({
    success: false,
    error: err.message || 'Internal server error',
  }, 500);
});

export default app;
