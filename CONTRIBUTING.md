# Contributing to Synthetica

Thank you for your interest in contributing to Synthetica! This document provides guidelines and standards for contributing to the project.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Workflow](#development-workflow)
- [Branch Naming](#branch-naming)
- [Commit Messages](#commit-messages)
- [Pull Request Process](#pull-request-process)
- [Code Standards](#code-standards)
- [Testing](#testing)
- [Documentation](#documentation)

---

## Code of Conduct

We are committed to providing a welcoming and inclusive experience. Be respectful, constructive, and professional in all interactions.

---

## Getting Started

### Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | ≥ 20.x | Runtime |
| pnpm | ≥ 9.x | Package manager |
| Wrangler | ≥ 3.x | Cloudflare CLI |
| Git | ≥ 2.x | Version control |

### Setup

```bash
# Clone the repository
git clone git@github.com:Bharath-Digital/synthetica.git
cd synthetica

# Install dependencies
pnpm install

# Copy environment files
cp packages/api/.dev.vars.example packages/api/.dev.vars
cp packages/dashboard/.env.example packages/dashboard/.env.local

# Build shared package (required first)
cd packages/shared && pnpm build && cd ../..

# Start development servers
pnpm dev          # Runs all packages
pnpm dev:api      # API only (Wrangler dev server)
pnpm dev:dashboard # Dashboard only (Next.js dev server)
```

---

## Development Workflow

### 1. Create a Branch

```bash
git checkout -b <agent>/<type>/<description>
```

### 2. Make Changes

- Write code following our [Code Standards](#code-standards)
- Add tests for new functionality
- Update documentation as needed

### 3. Verify

```bash
# Type check ALL packages before committing
pnpm -r exec tsc --noEmit

# Run tests
pnpm test

# Lint
pnpm lint
```

### 4. Submit PR

See [Pull Request Process](#pull-request-process) below.

---

## Branch Naming

Follow the pattern: `<agent>/<type>/<description>`

| Type | Use For | Example |
|------|---------|---------|
| `feat` | New features | `vishwakarma/feat/kantar-tgi-adapter` |
| `fix` | Bug fixes | `dharma/fix/rate-limiter-race-condition` |
| `docs` | Documentation | `vyasa/docs/api-reference-update` |
| `refactor` | Code refactoring | `brihaspati/refactor/extraction-pipeline` |
| `test` | Adding tests | `hanuman/test/shadow-mode-e2e` |
| `chore` | Maintenance | `agni/chore/dependency-updates` |

---

## Commit Messages

We use [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

**Types:** `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `perf`, `ci`

**Scopes:** `api`, `dashboard`, `shared`, `cise`, `personas`, `strategy`, `shadow`, `prediction`, `billing`, `compliance`

**Examples:**
```
feat(cise): add ShareChat scraper for vernacular content
fix(api): resolve rate limiter race condition in Reddit client
docs(dashboard): update shadow mode page documentation
test(prediction): add unit tests for percentile gate
```

---

## Pull Request Process

### Before Submitting

- [ ] All packages pass `tsc --noEmit` with zero errors
- [ ] Tests pass
- [ ] Documentation updated for any API changes
- [ ] No hardcoded secrets or API keys
- [ ] Commit messages follow conventions

### PR Template

```markdown
## What
Brief description of changes.

## Why
Motivation and context.

## How
Implementation approach.

## Testing
How this was tested.

## Checklist
- [ ] tsc clean (shared ✅ api ✅ dashboard ✅)
- [ ] Tests pass
- [ ] Docs updated
- [ ] No secrets in code
```

### Review Process

1. **Automated:** CI runs type checking and tests
2. **Code Review:** At least one team member reviews
3. **Security Review:** Changes touching auth, billing, or scraping require security review
4. **Merge:** Squash merge to `main`

---

## Code Standards

### TypeScript

- **Strict mode** enabled across all packages
- **No `any`** — use `unknown` with type guards
- **No `as unknown as`** — use runtime validation
- **Discriminated unions** for API responses
- **Zod** for runtime validation of external data (LLM responses, API inputs)

### File Organization

```
packages/<package>/src/
├── services/          # Business logic (one directory per domain)
│   ├── cise/          # Consumer intelligence
│   ├── personas/      # Persona generation
│   ├── strategy/      # TAFP matrix
│   ├── prediction/    # Two-stage prediction
│   ├── shadow/        # Shadow mode
│   └── ...
├── routes/            # API route handlers (api package only)
├── middleware/         # Request middleware
├── db/                # Database access layer
├── lib/               # Shared utilities
└── components/        # React components (dashboard only)
```

### Naming Conventions

| Element | Convention | Example |
|---------|-----------|---------|
| Files | kebab-case | `pack-builder.ts` |
| Types/Interfaces | PascalCase | `PersonaConfig` |
| Functions | camelCase | `buildFocusGroupPack()` |
| Constants | UPPER_SNAKE_CASE | `INDIAN_STATES` |
| Route paths | kebab-case | `/api/v1/shadow-campaigns` |

### Error Handling

```typescript
// ✅ Good: Explicit error handling with typed responses
try {
  const result = await riskyOperation();
  return c.json({ success: true, data: result } as const);
} catch (error) {
  logger.error('Operation failed', { error: sanitizeError(error) });
  return c.json({ success: false, error: 'Operation failed' } as const, 500);
}

// ❌ Bad: Silent swallowing
try { await riskyOperation(); } catch {}
```

---

## Testing

### Running Tests

```bash
pnpm test                    # All tests
pnpm test:api                # API tests only
pnpm test:dashboard          # Dashboard tests only
pnpm test -- --coverage      # With coverage report
```

### Test File Naming

- Unit tests: `<module>.test.ts`
- Integration tests: `<module>.integration.test.ts`
- E2E tests: `<module>.e2e.test.ts`

### Test Categories

| Category | Location | Purpose |
|----------|----------|---------|
| Unit | `__tests__/services/` | Individual function testing |
| Integration | `__tests__/integration/` | Service interaction testing |
| E2E | `__tests__/e2e/` | Full API flow testing |
| Load | `__tests__/load/` | Performance testing (k6) |

---

## Documentation

### When to Update Docs

- New API endpoint → Update `docs/API.md`
- New dashboard page → Update `docs/DASHBOARD.md`
- Architecture changes → Update `docs/ARCHITECTURE.md`
- New data source → Update `docs/DATA-SOURCES.md`
- Security changes → Update `docs/SECURITY.md`

### Doc Standards

- Use tables for structured data
- Include code examples for all API endpoints
- Document error responses alongside success responses
- Keep README.md as the single entry point — link to detailed docs

---

## Questions?

Open a GitHub issue or reach out in `#bharat-digital` on Slack.
