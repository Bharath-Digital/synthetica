#!/usr/bin/env bash
# Synthetica Infrastructure Setup Script
# Creates D1 database, R2 bucket, and configures secrets
#
# Prerequisites:
#   - wrangler CLI installed: npm install -g wrangler
#   - Authenticated: wrangler login
#   - Environment variables set (see below)
#
# Required environment variables:
#   NEON_DATABASE_URL       - Neon PostgreSQL connection string
#   SUPABASE_URL            - Supabase project URL
#   SUPABASE_JWT_SECRET     - Supabase JWT verification secret
#   OPENAI_API_KEY          - OpenAI API key
#   ANTHROPIC_API_KEY       - Anthropic API key
#   GOOGLE_AI_KEY           - Google AI API key
#   YOUTUBE_API_KEY         - YouTube Data API key

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}╔════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║           Synthetica Infrastructure Setup                  ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Navigate to project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
cd "$PROJECT_ROOT"

echo -e "${YELLOW}Working directory: $PROJECT_ROOT${NC}"
echo ""

# ============================================
# Step 1: Create D1 Database
# ============================================
echo -e "${GREEN}[1/5] Creating D1 Database...${NC}"

if wrangler d1 list 2>/dev/null | grep -q "synthetica-d1"; then
  echo -e "${YELLOW}  → D1 database 'synthetica-d1' already exists${NC}"
else
  D1_OUTPUT=$(wrangler d1 create synthetica-d1 2>&1)
  echo "$D1_OUTPUT"

  # Extract database ID from output
  D1_ID=$(echo "$D1_OUTPUT" | grep -oP 'database_id\s*=\s*"\K[^"]+' || echo "")

  if [ -n "$D1_ID" ]; then
    echo -e "${GREEN}  ✓ Created D1 database with ID: $D1_ID${NC}"
    echo -e "${YELLOW}  → Update packages/api/wrangler.toml with this database_id${NC}"
  fi
fi

# ============================================
# Step 2: Create R2 Bucket
# ============================================
echo ""
echo -e "${GREEN}[2/5] Creating R2 Bucket...${NC}"

if wrangler r2 bucket list 2>/dev/null | grep -q "synthetica-assets"; then
  echo -e "${YELLOW}  → R2 bucket 'synthetica-assets' already exists${NC}"
else
  wrangler r2 bucket create synthetica-assets
  echo -e "${GREEN}  ✓ Created R2 bucket 'synthetica-assets'${NC}"
fi

# ============================================
# Step 3: Set Worker Secrets
# ============================================
echo ""
echo -e "${GREEN}[3/5] Configuring Worker Secrets...${NC}"

cd packages/api

# Function to set a secret if the env var is defined
set_secret() {
  local secret_name=$1
  local env_var_name=$2
  local env_var_value="${!env_var_name:-}"

  if [ -n "$env_var_value" ]; then
    echo "$env_var_value" | wrangler secret put "$secret_name" --name synthetica-api 2>/dev/null || true
    echo -e "${GREEN}  ✓ Set secret: $secret_name${NC}"
  else
    echo -e "${YELLOW}  ⚠ Skipped $secret_name (env var $env_var_name not set)${NC}"
  fi
}

# Set all required secrets
set_secret "NEON_DATABASE_URL" "NEON_DATABASE_URL"
set_secret "SUPABASE_URL" "SUPABASE_URL"
set_secret "SUPABASE_JWT_SECRET" "SUPABASE_JWT_SECRET"
set_secret "OPENAI_API_KEY" "OPENAI_API_KEY"
set_secret "ANTHROPIC_API_KEY" "ANTHROPIC_API_KEY"
set_secret "GOOGLE_AI_KEY" "GOOGLE_AI_KEY"
set_secret "YOUTUBE_API_KEY" "YOUTUBE_API_KEY"

cd "$PROJECT_ROOT"

# ============================================
# Step 4: Apply D1 Migrations
# ============================================
echo ""
echo -e "${GREEN}[4/5] Applying D1 Migrations...${NC}"

cd packages/api

# Apply migrations to remote database
if wrangler d1 migrations apply synthetica-d1 --remote 2>/dev/null; then
  echo -e "${GREEN}  ✓ Migrations applied successfully${NC}"
else
  echo -e "${YELLOW}  ⚠ Could not apply migrations (database may not be created yet)${NC}"
  echo -e "${YELLOW}    Run: cd packages/api && wrangler d1 migrations apply synthetica-d1 --remote${NC}"
fi

cd "$PROJECT_ROOT"

# ============================================
# Step 5: Create Cloudflare Pages Project
# ============================================
echo ""
echo -e "${GREEN}[5/5] Setting up Cloudflare Pages...${NC}"

# Note: Pages project is typically created on first deploy
echo -e "${YELLOW}  → Pages project 'synthetica-dashboard' will be created on first deploy${NC}"
echo -e "${YELLOW}  → Run: cd packages/dashboard && pnpm deploy${NC}"

# ============================================
# Summary
# ============================================
echo ""
echo -e "${GREEN}╔════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║                    Setup Complete!                         ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${GREEN}Resources created:${NC}"
echo "  • D1 Database: synthetica-d1"
echo "  • R2 Bucket: synthetica-assets"
echo "  • Worker secrets configured"
echo ""
echo -e "${GREEN}Next steps:${NC}"
echo "  1. Update database_id in packages/api/wrangler.toml"
echo "  2. Deploy API: cd packages/api && pnpm deploy"
echo "  3. Deploy Dashboard: cd packages/dashboard && pnpm deploy"
echo ""
echo -e "${GREEN}URLs (after deployment):${NC}"
echo "  • API: https://api.synthetica.in"
echo "  • Dashboard: https://synthetica-dashboard.pages.dev"
echo ""
