# Security & Compliance

Synthetica handles consumer data, LLM API keys, and payment information. This document outlines security practices and DPDP Act 2023 compliance.

## Table of Contents

- [Authentication](#authentication)
- [API Security](#api-security)
- [Data Protection](#data-protection)
- [DPDP Act 2023 Compliance](#dpdp-act-2023-compliance)
- [Secrets Management](#secrets-management)
- [Scraping Ethics](#scraping-ethics)
- [Incident Response](#incident-response)
- [Security Checklist](#security-checklist)

---

## Authentication

### Architecture

```
Client → Supabase Auth (JWT) → Synthetica API (JWT verification) → D1/Neon
```

- **Provider:** Supabase Auth (email/password + magic link)
- **Token format:** JWT with RS256 signing
- **Verification:** Server-side JWT validation in auth middleware (`middleware/auth.ts`)
- **Session management:** Supabase handles refresh tokens; API validates on every request

### Dashboard Auth

- `AuthGuard` component wraps all `/dashboard/*` routes
- Redirects to login on session expiry
- `getSession()` checked on mount with error handling

---

## API Security

### Rate Limiting

| Endpoint Group | Limit | Window |
|---------------|-------|--------|
| `/cise/scrape` | 10 req | 1 min |
| `/strategy/sessions` | 30 req | 1 min |
| `/shadow/*` | 20 req | 1 min |
| All other endpoints | 60 req | 1 min |

**Implementation:** In-memory per-worker (`middleware/rateLimit.ts`). Production should migrate to Durable Objects for distributed rate limiting.

### Input Validation

- ASIN parameters validated (alphanumeric, 10 chars)
- URL parameters encoded with `encodeURIComponent()`
- Batch sizes limited (max 10 per request)
- Pagination limits enforced
- LLM responses validated against schema (not silently accepted)

### CORS

```typescript
// Configured in middleware/cors.ts
origin: [
  'https://synthetica-dashboard.pages.dev',
  'http://localhost:3000'  // dev only
]
```

### Error Handling

- Error messages sanitized — no raw API responses in logs
- API keys never appear in URL parameters (moved to Authorization headers)
- Stack traces stripped in production responses
- Sentry captures full error context server-side only

---

## Data Protection

### Data Storage

| Data Type | Storage | Encryption | Retention |
|-----------|---------|-----------|-----------|
| Organization/brand data | Cloudflare D1 | At-rest (CF managed) | Indefinite |
| CISE intelligence | Neon PostgreSQL | At-rest (Neon managed) | 12 months |
| Creative assets | Cloudflare R2 | At-rest (CF managed) | Configurable |
| User sessions | Supabase Auth | At-rest + in-transit | Per Supabase policy |
| LLM prompts/responses | Not stored | — | Transient |

### PII Handling

- Scraped data is **anonymized** during extraction — individual reviewer names/handles are stripped
- Persona definitions are **synthetic** — they don't represent real individuals
- Consumer consent data stored separately with purpose tracking
- Deletion requests honored within 72 hours (DPDP compliance)

---

## DPDP Act 2023 Compliance

The Digital Personal Data Protection Act 2023 (India) is the governing privacy regulation.

### Implementation

| Requirement | Implementation | File |
|------------|---------------|------|
| **Consent collection** | Cookie banner with granular opt-in | `components/consent-banner.tsx` |
| **Purpose limitation** | Consent tracked per purpose (analytics, scraping, LLM) | `services/compliance/dpdp-linter.ts` |
| **Data minimization** | Only category-level intelligence stored, not individual PII | `services/cise/extraction/` |
| **Right to erasure** | Deletion request form + automated processing | `app/dashboard/consent/page.tsx` |
| **Data Processing Agreement** | DPA form for enterprise customers | Consent dashboard |
| **Cross-border transfers** | Data processed on CF edge (geo-local) + Neon (configurable region) | `wrangler.toml` |
| **Breach notification** | Sentry alerting + documented incident response | Below |

### Consent Categories

| Category | Purpose | Required |
|----------|---------|----------|
| **Essential** | Authentication, session management | Yes (always on) |
| **Analytics** | Usage tracking, feature analytics | No (opt-in) |
| **Intelligence** | CISE scraping, persona generation | No (opt-in) |
| **LLM Processing** | AI model calls for strategy generation | No (opt-in) |

### Compliance Linter

The DPDP compliance linter (`services/compliance/dpdp-linter.ts`) checks:
- All data processing has a valid consent record
- PII is not stored beyond declared purpose
- Deletion requests are actioned within SLA
- Cross-border data flows are documented

---

## Secrets Management

### Production (Cloudflare Workers Secrets)

```bash
npx wrangler secret put <KEY_NAME>
```

Secrets are encrypted at rest and injected into the Worker runtime. They never appear in `wrangler.toml` or source code.

### Development (`.dev.vars`)

```bash
# .dev.vars is in .gitignore — NEVER commit
cp packages/api/.dev.vars.example packages/api/.dev.vars
```

### Secret Rotation

| Secret | Rotation Frequency | How |
|--------|--------------------|-----|
| Supabase JWT Secret | On compromise | Regenerate in Supabase dashboard |
| OpenAI API Key | Quarterly | Rotate in OpenAI dashboard |
| Reddit Client Secret | Quarterly | Rotate in Reddit app settings |
| Neon Database URL | On compromise | Regenerate connection string |

---

## Scraping Ethics

### Principles

1. **API-first:** Use official APIs when available (Reddit, YouTube, Meta)
2. **Rate limiting:** All scrapers enforce per-source rate limits
3. **robots.txt:** Respect robots.txt directives
4. **No login scraping:** Never scrape behind authentication walls
5. **Anonymization:** Strip PII during extraction, store only aggregate intelligence
6. **Data freshness:** Re-scrape periodically, don't hoard stale data

### Per-Source Rate Limits

| Source | Rate Limit | Implementation |
|--------|-----------|----------------|
| Amazon.in | 1 req/2s | `enforceRateLimit()` |
| Flipkart | 1 req/2s | `enforceRateLimit()` |
| Reddit | Per API quota | OAuth2 rate headers |
| YouTube | 10,000 units/day | API quota management |
| Quora | 1 req/3s | `enforceRateLimit()` |
| Twitter | Per API tier | API v2 rate windows |
| ShareChat | 1 req/3s | `enforceRateLimit()` |

---

## Incident Response

### Severity Levels

| Level | Description | Response Time |
|-------|-------------|--------------|
| **P0** | Data breach, auth bypass, secret exposure | 1 hour |
| **P1** | Service outage, payment failure | 4 hours |
| **P2** | Feature degradation, scraper failure | 24 hours |
| **P3** | UI bugs, performance issues | 72 hours |

### Process

1. **Detect** — Sentry alert or user report
2. **Contain** — Disable affected service/endpoint
3. **Investigate** — Root cause analysis
4. **Fix** — Deploy patch
5. **Post-mortem** — Document in incident log

---

## Security Checklist

Use this checklist before any production deployment:

- [ ] No secrets in source code (grep for `sk-`, `AIza`, `EAA`)
- [ ] All API keys in Wrangler secrets (not env vars)
- [ ] Error messages don't leak internal details
- [ ] Rate limiting configured for all public endpoints
- [ ] CORS restricted to known origins
- [ ] Auth middleware on all non-public routes
- [ ] Input validation on all user-provided parameters
- [ ] DPDP consent banner active on dashboard
- [ ] Sentry configured for error tracking
- [ ] `.dev.vars` in `.gitignore`
