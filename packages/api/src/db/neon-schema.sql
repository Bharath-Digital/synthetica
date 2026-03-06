-- Synthetica Neon PostgreSQL Schema
-- Version: 1.0.0
-- Description: Complete schema for demographics, CISE, ad reception, personas, and predictions

-- ============================================================================
-- DEMOGRAPHICS TABLES
-- ============================================================================

-- HCES (Household Consumer Expenditure Survey) Data
CREATE TABLE IF NOT EXISTS demographic_hces (
  id SERIAL PRIMARY KEY,
  state TEXT NOT NULL,
  rural_urban TEXT NOT NULL CHECK (rural_urban IN ('rural', 'urban')),
  nccs_class TEXT,
  category TEXT NOT NULL,
  avg_monthly_spend NUMERIC(10,2),
  household_count INTEGER,
  income_decile INTEGER CHECK (income_decile BETWEEN 1 AND 10),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hces_cat ON demographic_hces(category);
CREATE INDEX IF NOT EXISTS idx_hces_state ON demographic_hces(state);

-- TGI (Target Group Index) Data
CREATE TABLE IF NOT EXISTS demographic_tgi (
  id SERIAL PRIMARY KEY,
  age_group TEXT NOT NULL,
  gender TEXT NOT NULL,
  nccs_class TEXT,
  geography TEXT NOT NULL,
  platform TEXT NOT NULL,
  time_spent_min NUMERIC(6,1),
  content_preference TEXT,
  ad_receptivity_score NUMERIC(5,2),
  brand_data JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tgi_platform ON demographic_tgi(platform);

-- Telecom Data (TRAI)
CREATE TABLE IF NOT EXISTS demographic_telecom (
  id SERIAL PRIMARY KEY,
  telecom_circle TEXT NOT NULL,
  urban_tele_density NUMERIC(6,2),
  rural_tele_density NUMERIC(6,2),
  wireless_subscribers BIGINT,
  avg_data_usage_gb NUMERIC(6,2),
  device_tier TEXT,
  fiveg_penetration NUMERIC(5,2),
  quarter TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- CISE (Category Intelligence Source Extraction) TABLES
-- ============================================================================

-- CISE Packs - aggregated intelligence packs per brand/category
CREATE TABLE IF NOT EXISTS cise_packs (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT DEFAULT 'building',
  source_counts JSONB DEFAULT '{}',
  pack_data JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_cise_brand ON cise_packs(brand_id);

-- CISE Extractions - individual extraction records
CREATE TABLE IF NOT EXISTS cise_extractions (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES cise_packs(id),
  source_type TEXT NOT NULL,
  source_url TEXT,
  raw_content TEXT,
  extracted_data JSONB DEFAULT '{}',
  sentiment_scores JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_extract_pack ON cise_extractions(pack_id);

-- ============================================================================
-- AD RECEPTION TABLES
-- ============================================================================

-- Format Preferences - how audiences respond to different ad formats
CREATE TABLE IF NOT EXISTS ad_reception_format_prefs (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  format_type TEXT NOT NULL,
  sentiment_score NUMERIC(6,2),
  trust_level TEXT CHECK (trust_level IN ('high', 'medium', 'low')),
  platform TEXT,
  demographic_skew JSONB DEFAULT '{}',
  quotes JSONB DEFAULT '[]',
  source_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ad Fatigue - signals of ad fatigue by category/trigger
CREATE TABLE IF NOT EXISTS ad_reception_fatigue (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  fatigue_trigger TEXT NOT NULL,
  severity TEXT CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  platform TEXT,
  frequency INTEGER DEFAULT 0,
  trending TEXT DEFAULT 'stable' CHECK (trending IN ('increasing', 'stable', 'decreasing')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Cultural Sensitivities - cultural considerations by category
CREATE TABLE IF NOT EXISTS ad_reception_cultural (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  sensitivity TEXT NOT NULL,
  severity TEXT CHECK (severity IN ('major', 'minor')),
  regional_skew JSONB DEFAULT '{}',
  recommendation TEXT CHECK (recommendation IN ('avoid', 'handle_with_care', 'leverage')),
  quotes JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- PERSONA & PREDICTION TABLES
-- ============================================================================

-- Persona Panels - assembled persona groups for simulation
CREATE TABLE IF NOT EXISTS persona_panels (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  personas JSONB DEFAULT '[]',
  weights JSONB DEFAULT '{}',
  demographic_calibration JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Prediction Results - strategy matrix prediction outputs
CREATE TABLE IF NOT EXISTS prediction_results (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  concept_scores JSONB DEFAULT '{}',
  execution_scores JSONB DEFAULT '{}',
  jury_votes JSONB DEFAULT '[]',
  final_score NUMERIC(5,2),
  confidence NUMERIC(5,4),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pred_session ON prediction_results(session_id);
