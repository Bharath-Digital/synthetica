# Synthetica API Reference

Base URL: `https://api.synthetica.bharathdigital.com`

All endpoints require authentication via Bearer token unless otherwise specified.

```
Authorization: Bearer <jwt_token>
```

## Response Format

All responses follow a standard format:

```typescript
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
```

---

## Health

### GET /api/v1/health

Health check endpoint.

**Auth Required:** No

**Response:**
```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "version": "1.0.0",
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

---

## Brands

### GET /api/v1/brands

List all brands for the authenticated organization.

**Auth Required:** Yes

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "brd_abc123",
      "orgId": "org_xyz789",
      "name": "Acme Beauty",
      "category": "beauty_skincare",
      "targetGeo": ["IN-MH", "IN-KA", "IN-DL"],
      "metaAdAccountId": "act_123456789",
      "cisePackId": "cise_def456",
      "createdAt": "2024-01-10T08:00:00.000Z"
    }
  ]
}
```

---

### GET /api/v1/brands/:id

Get a specific brand by ID.

**Auth Required:** Yes

**Path Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `id` | string | Brand ID |

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "brd_abc123",
    "orgId": "org_xyz789",
    "name": "Acme Beauty",
    "category": "beauty_skincare",
    "targetGeo": ["IN-MH", "IN-KA"],
    "metaAdAccountId": null,
    "cisePackId": null,
    "createdAt": "2024-01-10T08:00:00.000Z"
  }
}
```

**Errors:**
- `404` - Brand not found
- `403` - Forbidden (brand belongs to different organization)

---

### POST /api/v1/brands

Create a new brand.

**Auth Required:** Yes

**Request Body:**
```json
{
  "name": "Acme Beauty",
  "category": "beauty_skincare",
  "targetGeo": ["IN-MH", "IN-KA", "IN-DL"]
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | Yes | Brand name |
| `category` | string | Yes | Product category |
| `targetGeo` | string[] | No | Target geographic regions (ISO 3166-2 codes) |

**Response:** `201 Created`
```json
{
  "success": true,
  "data": {
    "id": "brd_abc123",
    "orgId": "org_xyz789",
    "name": "Acme Beauty",
    "category": "beauty_skincare",
    "targetGeo": ["IN-MH", "IN-KA", "IN-DL"],
    "metaAdAccountId": null,
    "cisePackId": null,
    "createdAt": "2024-01-10T08:00:00.000Z"
  }
}
```

---

## CISE (Consumer Intelligence Scraping & Extraction)

### POST /api/v1/cise/scrape

Trigger scraping job for a category and geography.

**Auth Required:** Yes

**Request Body:**
```json
{
  "category": "consumer_electronics",
  "geo": "IN",
  "platforms": ["amazon", "flipkart", "reddit", "youtube"],
  "forceRefresh": false
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `category` | string | Yes | Product category to scrape |
| `geo` | string | Yes | Geographic region |
| `platforms` | string[] | No | Platforms to scrape (default: all) |
| `forceRefresh` | boolean | No | Force re-scrape even if cached |

**Response:** `201 Created`
```json
{
  "success": true,
  "data": {
    "jobId": "job_abc123",
    "status": "queued",
    "category": "consumer_electronics",
    "geo": "IN",
    "platforms": ["amazon", "flipkart", "reddit", "youtube"],
    "estimatedTime": 120,
    "createdAt": "2024-01-15T10:30:00.000Z"
  }
}
```

---

### GET /api/v1/cise/packs/:category/:geo

Get the latest CISE Focus Group Pack for a category and geography.

**Auth Required:** Yes

**Path Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `category` | string | Product category |
| `geo` | string | Geographic region |

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "cise_abc123",
    "category": "consumer_electronics",
    "geo": "IN",
    "packData": {
      "painPoints": [
        {
          "text": "High prices compared to alternatives",
          "frequency": 45,
          "sentiment": -0.6,
          "sources": ["amazon_reviews", "reddit"]
        }
      ],
      "desires": [
        {
          "text": "Quick and reliable delivery",
          "frequency": 67,
          "sentiment": 0.8,
          "sources": ["surveys", "reviews"]
        }
      ],
      "objections": [
        {
          "text": "Not sure if quality matches the price",
          "frequency": 38,
          "sentiment": -0.3,
          "sources": ["reviews", "social"]
        }
      ],
      "triggers": [
        {
          "text": "Festival season offers",
          "frequency": 55,
          "sentiment": 0.6,
          "sources": ["social", "search_trends"]
        }
      ],
      "languagePatterns": [
        {
          "pattern": "paisa vasool",
          "examples": ["Completely paisa vasool product!"],
          "context": "Value assessment"
        }
      ],
      "competitors": [
        {
          "name": "Competitor A",
          "sentiment": 0.3,
          "mentions": 120,
          "strengths": ["Brand trust", "Wide availability"],
          "weaknesses": ["Higher pricing"]
        }
      ]
    },
    "sourcesCount": 1250,
    "builtAt": "2024-01-15T08:00:00.000Z",
    "expiresAt": "2024-01-22T08:00:00.000Z"
  }
}
```

---

### POST /api/v1/cise/packs/build

Trigger CISE pack building from scraped sources.

**Auth Required:** Yes

**Request Body:**
```json
{
  "category": "consumer_electronics",
  "geo": "IN",
  "forceRefresh": false
}
```

**Response:** `201 Created`
```json
{
  "success": true,
  "data": {
    "jobId": "build_abc123",
    "status": "queued",
    "category": "consumer_electronics",
    "geo": "IN",
    "forceRefresh": false,
    "estimatedTime": 120,
    "createdAt": "2024-01-15T10:30:00.000Z"
  }
}
```

---

### GET /api/v1/cise/sources

List scraped sources (paginated).

**Auth Required:** Yes

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `page` | number | Page number (default: 1) |
| `pageSize` | number | Items per page (default: 20, max: 100) |
| `category` | string | Filter by category |
| `platform` | string | Filter by platform |
| `sourceType` | string | Filter by source type |

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "src_abc123",
      "category": "consumer_electronics",
      "sourceType": "review",
      "platform": "amazon",
      "rawText": "Great product, paisa vasool!",
      "url": "https://amazon.in/review/1234",
      "scrapedAt": "2024-01-15T10:30:00.000Z",
      "language": "hinglish"
    }
  ],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 150,
    "totalPages": 8
  }
}
```

---

### GET /api/v1/cise/extractions/:sourceId

Get extractions for a specific source.

**Auth Required:** Yes

**Path Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `sourceId` | string | Source ID |

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "ext_abc123",
      "sourceId": "src_abc123",
      "extractionType": "pain_point",
      "data": {
        "text": "Price could be better",
        "sentiment": -0.3,
        "keywords": ["price", "expensive"]
      },
      "modelUsed": "gpt-4o-mini",
      "confidence": 0.85,
      "createdAt": "2024-01-15T10:30:00.000Z"
    }
  ]
}
```

---

## Strategy

### POST /api/v1/strategy/sessions

Create a new strategy session. Deducts credits based on session type.

**Auth Required:** Yes

**Request Body:**
```json
{
  "brandId": "brd_abc123",
  "type": "full_strategy",
  "theme": "value_messaging",
  "formats": ["static_image", "video_15s", "carousel"],
  "jurySize": 20
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `brandId` | string | Yes | Brand ID |
| `type` | string | No | Session type: `full_strategy`, `quick`, `refresh` |
| `theme` | string | No | Optional theme constraint |
| `formats` | string[] | No | Ad formats to consider |
| `jurySize` | number | No | Number of persona jurors (default: 20) |

**Response:** `201 Created`
```json
{
  "success": true,
  "data": {
    "id": "sess_abc123",
    "brandId": "brd_abc123",
    "type": "full_strategy",
    "status": "queued",
    "theme": "value_messaging",
    "anglesCount": 0,
    "formats": ["static_image", "video_15s", "carousel"],
    "personasCount": 0,
    "jurySize": 20,
    "llmCostUsd": 0,
    "createdAt": "2024-01-15T10:30:00.000Z",
    "completedAt": null,
    "creditsCost": 5
  }
}
```

---

### GET /api/v1/strategy/sessions/:id

Get session details and status.

**Auth Required:** Yes

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "sess_abc123",
    "brandId": "brd_abc123",
    "type": "full_strategy",
    "status": "completed",
    "theme": "value_messaging",
    "anglesCount": 5,
    "formats": ["static_image", "video_15s", "carousel"],
    "personasCount": 20,
    "jurySize": 20,
    "llmCostUsd": 0.45,
    "createdAt": "2024-01-15T10:30:00.000Z",
    "completedAt": "2024-01-15T10:35:00.000Z"
  }
}
```

---

### POST /api/v1/strategy/sessions/:id/run

Execute the full strategy pipeline with streaming progress updates (SSE).

**Auth Required:** Yes

**Response:** `text/event-stream`

```
event: progress
data: {"sessionId":"sess_abc123","stage":"building_pack","message":"Building CISE pack...","progress":0}

event: progress
data: {"sessionId":"sess_abc123","stage":"generating","message":"Extracting themes...","progress":20}

event: progress
data: {"sessionId":"sess_abc123","stage":"generating","message":"Generating angles...","progress":40}

event: progress
data: {"sessionId":"sess_abc123","stage":"jury_scoring","message":"Collecting jury votes...","progress":85}

event: complete
data: {"sessionId":"sess_abc123","status":"completed","anglesCount":5,"personasCount":20,"llmCostUsd":0.45}
```

---

### GET /api/v1/strategy/sessions/:id/matrix

Get the TAFP (Theme × Angle × Format × Persona) matrix for a session.

**Auth Required:** Yes

**Response:**
```json
{
  "success": true,
  "data": {
    "sessionId": "sess_abc123",
    "dimensions": {
      "themes": ["Value Champion", "Trust Builder", "Festival Ready"],
      "angles": ["price_value", "social_proof", "seasonal"],
      "formats": ["static_image", "video_15s", "carousel"],
      "personas": ["price_conscious_millennial", "family_decision_maker"]
    },
    "predictions": [
      {
        "id": "pred_abc123",
        "sessionId": "sess_abc123",
        "angle": "Value Champion",
        "format": "static_image",
        "personaType": "price_conscious_millennial",
        "stage": "awareness",
        "score": 8.5,
        "compositeScore": 82.3,
        "percentileRank": 0.85,
        "juryConsensus": 0.78,
        "juryDetails": {
          "votes": [
            {"personaId": "p1", "score": 9, "reasoning": "Clear value proposition"}
          ],
          "consensusReason": "Strong value messaging",
          "dissent": ["Message too generic"]
        },
        "briefCard": {
          "headline": "Premium Quality, Smart Price",
          "bodyCopy": "Why pay more when you can get the best?",
          "cta": "Shop Smart Today",
          "visualDirection": "Clean, minimalist product shot",
          "toneNotes": "Confident but not arrogant"
        },
        "actualPerformance": null,
        "createdAt": "2024-01-15T10:35:00.000Z"
      }
    ],
    "summary": {
      "totalCells": 15,
      "avgScore": 8.2,
      "topPerformer": { "angle": "Festival Ready", "score": 9.2 },
      "consensusRate": 0.82
    }
  }
}
```

---

### GET /api/v1/strategy/sessions/:id/briefs

Get production-ready brief cards for a session.

**Auth Required:** Yes

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "brief_abc123",
      "angle": "Value Champion",
      "format": "static_image",
      "personaType": "price_conscious_millennial",
      "score": 8.5,
      "percentileRank": 0.85,
      "headline": "Premium Quality, Smart Price",
      "bodyCopy": "Why pay more when you can get the best?",
      "cta": "Shop Smart Today",
      "visualDirection": "Clean, minimalist product shot with price comparison",
      "toneNotes": "Confident but not arrogant. Emphasize smart decision-making."
    }
  ]
}
```

---

### GET /api/v1/strategy/sessions/:id/insights

Get decision insights and recommendations for a session.

**Auth Required:** Yes

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "ins_abc123",
      "type": "recommendation",
      "priority": "high",
      "title": "Lead with Festival Ready angle",
      "description": "The Festival Ready angle scored highest (9.2) with 92% jury consensus.",
      "supportingData": [
        {"metric": "Jury Score", "value": 9.2, "benchmark": 7.5},
        {"metric": "Consensus Rate", "value": 0.91, "benchmark": 0.7}
      ],
      "suggestedActions": [
        "Allocate 50% of budget to Festival Ready creatives",
        "Time launch for 2 weeks before Diwali"
      ]
    }
  ]
}
```

---

## Shadow Mode

### POST /api/v1/shadow/connect

Connect a Meta (Facebook) Ad Account for performance tracking.

**Auth Required:** Yes

**Request Body:**
```json
{
  "brandId": "brd_abc123",
  "accessToken": "EAA...",
  "adAccountId": "act_123456789"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `brandId` | string | Yes | Brand ID to connect |
| `accessToken` | string | Yes | Meta API access token |
| `adAccountId` | string | Yes | Meta Ad Account ID |

**Response:** `201 Created`
```json
{
  "success": true,
  "data": {
    "brandId": "brd_abc123",
    "adAccountId": "act_123456789",
    "accessToken": "***redacted***",
    "connectedAt": "2024-01-15T10:30:00.000Z",
    "lastSyncAt": null
  }
}
```

---

### GET /api/v1/shadow/:brandId/report

Get Shadow Mode performance report with insights.

**Auth Required:** Yes

**Path Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `brandId` | string | Brand ID |

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `start` | string | Start date (YYYY-MM-DD) |
| `end` | string | End date (YYYY-MM-DD) |

**Response:**
```json
{
  "success": true,
  "data": {
    "brandId": "brd_abc123",
    "dateRange": {
      "start": "2024-01-01",
      "end": "2024-01-15"
    },
    "campaigns": [
      {
        "id": "camp_001",
        "name": "Diwali Sale - Awareness",
        "status": "active",
        "spend": 125000,
        "impressions": 2500000,
        "clicks": 75000,
        "conversions": 1250,
        "ctr": 3.0,
        "cpc": 1.67,
        "roas": 4.2
      }
    ],
    "insights": [
      {
        "type": "opportunity",
        "title": "Underperforming Creative Detected",
        "description": "Creative variant C has 40% lower CTR than average.",
        "impact": "high",
        "suggestedAction": "A/B test new creative"
      }
    ],
    "recommendations": [
      "Pause underperforming campaign",
      "Reallocate budget to higher ROAS campaigns"
    ]
  }
}
```

---

## Demographics

### POST /api/v1/demographics/load

Load demographic data via ETL pipeline.

**Auth Required:** Yes

**Request Body:**
```json
{
  "source": "hces",
  "data": "<CSV or fixed-width data>",
  "surveyYear": "2023-24",
  "format": "csv"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `source` | string | Yes | Data source: `hces`, `trai`, `rbi` |
| `data` | string | Yes | Raw data content |
| `surveyYear` | string | Conditional | Required for HCES |
| `quarter` | string | Conditional | Required for TRAI |
| `format` | string | No | Data format: `csv`, `fixed-width` |

**Response:**
```json
{
  "success": true,
  "data": {
    "success": true,
    "source": "hces",
    "recordsInserted": 1250,
    "recordsSkipped": 12,
    "errors": ["Row 45: Invalid NCCS code"],
    "duration": 3500
  }
}
```

---

### GET /api/v1/demographics/hces

Query HCES (Household Consumption Expenditure Survey) data.

**Auth Required:** Yes

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `state` | string | Filter by state |
| `category` | string | Filter by consumption category |

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "state": "Maharashtra",
      "ruralUrban": "urban",
      "nccs": "A1",
      "category": "consumer_electronics",
      "avgMonthlySpend": 15000,
      "householdPct": 12.5,
      "surveyYear": "2023-24"
    }
  ]
}
```

---

### GET /api/v1/demographics/telecom

Query TRAI telecom statistics.

**Auth Required:** Yes

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `circle` | string | Filter by telecom circle |

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "telecomCircle": "Maharashtra",
      "ruralUrban": "urban",
      "internetSubscribers": 45000000,
      "wirelessPct": 98.5,
      "fiveGPct": 15.2,
      "avgDataGb": 18.5,
      "quarter": "Q3-2024"
    }
  ]
}
```

---

### GET /api/v1/demographics/confidence

Query RBI Consumer Confidence Survey data.

**Auth Required:** Yes

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "surveyRound": "March 2024",
      "ruralUrban": "urban",
      "currentPerceptionIndex": 89.5,
      "futureExpectationIndex": 118.2,
      "spendingIntentPct": 45.2,
      "surveyDate": "2024-03-15"
    }
  ]
}
```

---

### GET /api/v1/demographics/weights/:category/:geo

Get population weights for persona calibration.

**Auth Required:** Yes

**Path Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `category` | string | Product category |
| `geo` | string | Geographic region |

**Response:**
```json
{
  "success": true,
  "data": {
    "category": "consumer_electronics",
    "geo": "IN",
    "weights": {
      "nccs_A1_urban": 0.08,
      "nccs_A2_urban": 0.12,
      "nccs_B1_urban": 0.15,
      "nccs_B2_urban": 0.18,
      "nccs_C_urban": 0.12,
      "rural_affluent": 0.10,
      "rural_mass": 0.25
    },
    "totalPopulation": 1400000000,
    "targetablePopulation": 450000000
  }
}
```

---

## Personas

### GET /api/v1/personas/:category/:geo

Get personas for a category and geography.

**Auth Required:** Yes

**Path Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `category` | string | Product category |
| `geo` | string | Geographic region |

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "per_abc123",
      "category": "consumer_electronics",
      "geo": "IN",
      "personaJson": {
        "name": "Priya",
        "age": 28,
        "occupation": "Software Engineer",
        "city": "Bangalore",
        "nccs": "A1",
        "traits": ["tech-savvy", "value-conscious", "early-adopter"],
        "motivations": ["quality", "brand trust", "peer recommendations"],
        "mediaHabits": ["Instagram", "YouTube", "Reddit"]
      },
      "demographicSource": "hces",
      "accuracyTier": "calibrated",
      "calibrationScore": 0.85
    }
  ]
}
```

---

### POST /api/v1/personas/generate

Generate personas for a category and geography.

**Auth Required:** Yes

**Request Body:**
```json
{
  "category": "consumer_electronics",
  "geo": "IN",
  "cisePackData": { ... },
  "minPersonas": 15,
  "maxPersonas": 25
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `category` | string | Yes | Product category |
| `geo` | string | Yes | Geographic region |
| `cisePackData` | object | No | CISE pack data for enrichment |
| `minPersonas` | number | No | Minimum personas to generate |
| `maxPersonas` | number | No | Maximum personas to generate |

**Response:** `201 Created`
```json
{
  "success": true,
  "data": [
    {
      "id": "per_abc123",
      "category": "consumer_electronics",
      "geo": "IN",
      "personaJson": { ... },
      "demographicSource": "hces",
      "accuracyTier": "generated",
      "calibrationScore": null
    }
  ]
}
```

---

### POST /api/v1/personas/jury

Assemble a jury from available personas.

**Auth Required:** Yes

**Request Body:**
```json
{
  "category": "consumer_electronics",
  "geo": "IN",
  "sessionType": "strategy",
  "targetSize": 20
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `category` | string | Yes | Product category |
| `geo` | string | Yes | Geographic region |
| `sessionType` | string | No | `strategy` or `quick` |
| `targetSize` | number | No | Target jury size |

**Response:**
```json
{
  "success": true,
  "data": {
    "juryId": "jury_abc123",
    "members": [
      {
        "personaId": "per_abc123",
        "role": "primary",
        "weight": 1.2
      }
    ],
    "composition": {
      "nccsCoverage": ["A1", "A2", "B1", "B2", "C"],
      "urbanRuralSplit": { "urban": 0.65, "rural": 0.35 },
      "avgCalibrationScore": 0.78
    }
  }
}
```

---

### GET /api/v1/personas/:id/calibration

Get calibration history for a persona.

**Auth Required:** Yes

**Path Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `id` | string | Persona ID |

**Response:**
```json
{
  "success": true,
  "data": {
    "personaId": "per_abc123",
    "currentCalibrationScore": 0.85,
    "history": [
      {
        "timestamp": "2024-01-15T10:30:00.000Z",
        "accuracy": 0.82,
        "calibrationScoreAfter": 0.85,
        "sourceId": "shadow_abc123"
      }
    ]
  }
}
```

---

## Assets

### POST /api/v1/assets/upload

Upload an asset to R2 storage.

**Auth Required:** Yes

**Headers:**
- `Content-Type: multipart/form-data` (for form upload)
- `X-File-Type: image/png` (for binary upload)
- `X-File-Name: creative.png` (for binary upload)

**Form Data (multipart):**
| Field | Type | Description |
|-------|------|-------------|
| `file` | File | The file to upload |

**Allowed Types:**
- `image/jpeg`, `image/png`, `image/webp`, `image/gif`
- `video/mp4`, `video/webm`
- `application/pdf`

**Max Size:** 50MB

**Response:** `201 Created`
```json
{
  "success": true,
  "data": {
    "id": "ast_abc123",
    "url": "https://assets.synthetica.bharathdigital.com/org_xyz/ast_abc123.png",
    "signedUrl": "https://...",
    "expiresAt": "2024-01-15T11:30:00.000Z"
  }
}
```

**Errors:**
- `400` - Invalid file type or file too large

---

## Organic Viral Analytics

Base path: `/api/v1/organic-viral`

All endpoints in this section require Bearer authentication, including `/api/v1/organic-viral/health`. The only public route under the same prefix is media serving, which is implemented in a different route module.

### Endpoint Inventory

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/api/v1/organic-viral/pages` | Add a monitored Facebook page |
| `GET` | `/api/v1/organic-viral/pages` | List monitored pages for the authenticated org |
| `GET` | `/api/v1/organic-viral/pages/:id` | Get a single monitored page |
| `DELETE` | `/api/v1/organic-viral/pages/:id` | Remove a monitored page |
| `POST` | `/api/v1/organic-viral/posts/ingest` | Ingest post URLs from the scraper flow |
| `GET` | `/api/v1/organic-viral/posts` | List posts with filters and pagination |
| `GET` | `/api/v1/organic-viral/posts/:id` | Get one post |
| `POST` | `/api/v1/organic-viral/posts/:id/dna` | Viral DNA Extractor |
| `POST` | `/api/v1/organic-viral/posts/:id/velocity` | Pre-Viral Radar |
| `GET` | `/api/v1/organic-viral/posts/:id/contagion` | Cross-Platform Contagion Map |
| `POST` | `/api/v1/organic-viral/posts/:id/sound-genome` | Sound Genome Tagger |
| `GET` | `/api/v1/organic-viral/posts/:id/decay` | Engagement Decay Half-Life |
| `POST` | `/api/v1/organic-viral/posts/:id/sentiment` | Comment Sentiment Swarm |
| `POST` | `/api/v1/organic-viral/posts/:id/hook-pattern` | Hook Pattern Matcher |
| `GET` | `/api/v1/organic-viral/posts/:id/geo-arbitrage` | Geo-Arbitrage Detector |
| `POST` | `/api/v1/organic-viral/posts/:id/enrich` | Persist media enrichment from a worker |
| `POST` | `/api/v1/organic-viral/posts/:id/analyze-all` | Run all synthetic analyses for one post |
| `POST` | `/api/v1/organic-viral/batch-analyze` | Run synthetic analyses for multiple posts |
| `POST` | `/api/v1/organic-viral/cron/analyze-new` | Cron helper for unanalyzed posts |
| `POST` | `/api/v1/organic-viral/scan` | Trigger an on-demand scan |
| `GET` | `/api/v1/organic-viral/scans` | List scan history |
| `POST` | `/api/v1/organic-viral/posts/ingest-screenshot` | Ingest a post from a screenshot |
| `GET` | `/api/v1/organic-viral/highlights` | Get top viral highlights |
| `GET` | `/api/v1/organic-viral/hashtags/velocity` | Hashtag Velocity Tracker |
| `POST` | `/api/v1/organic-viral/hashtags/velocity/snapshot` | Snapshot hashtag velocity |
| `GET` | `/api/v1/organic-viral/timing/optimal` | Algorithmic Slot Timing |
| `POST` | `/api/v1/organic-viral/cleanup` | Admin cleanup for old posts/scans |
| `GET` | `/api/v1/organic-viral/health` | Health check for scraper + OG extraction |
| `POST` | `/api/v1/organic-viral/pages/:id/reactivate` | Reactivate a paused/error page |

### Shared Organic Viral Types

```typescript
import type {
  ApiResponse,
  CommentSentimentAnalysis,
  FBOrganicPost,
  GeoArbitrageAnalysis,
  HashtagVelocityMetric,
  HookPatternAnalysis,
  MonitoredFBPage,
  OrganicViralDecayAnalysis,
  OrganicViralKeyframe,
  OrganicViralTimingSnapshot,
  OrganicViralVelocityRadar,
  PaginatedResponse,
  SoundGenome,
  ViralDNA,
} from '@synthetica/shared';

interface OrganicViralScanRecord {
  id: string;
  orgId: string;
  scanType: string; // runtime currently emits "manual" for on-demand/manual jobs
  status: string;
  pagesScanned: number;
  newPostsFound: number;
  viralPostsFound: number;
  viralThreshold: number;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
  createdAt: string;
}

interface ContagionTimelineEntry {
  postId: number;
  pageId: string;
  pageName: string | null;
  platform: string;
  postUrl: string;
  postType: string;
  caption: string | null;
  postedAt: string | null;
  detectedAt: string;
  viralScore: number;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  hammingDistance: number;
  isSource: boolean;
}

interface PlatformMigrationEntry {
  platform: string;
  firstSeenAt: string;
  latestSeenAt: string;
  postCount: number;
  pageNames: string[];
  postIds: number[];
}

interface ContagionMap {
  perceptualHash: string | null;
  hammingThreshold: number;
  mirrorsCount: number;
  firstSeenAt: string | null;
  latestSeenAt: string | null;
  platforms: string[];
  platformMigrationTimeline: PlatformMigrationEntry[];
  timeline: ContagionTimelineEntry[];
}

interface PostContagionResponse {
  post: FBOrganicPost;
  contagion_map: ContagionMap;
}

interface OrganicViralCommentSentiment extends CommentSentimentAnalysis {
  id: string;
  postId: number;
  orgId: string;
  pageId: string;
  createdAt: string;
  updatedAt: string;
}

type OrganicViralAnalysisName =
  | 'dna'
  | 'velocity'
  | 'contagion'
  | 'sound'
  | 'decay'
  | 'sentiment'
  | 'hook'
  | 'geo'
  | 'hashtag'
  | 'timing';

interface OrganicViralAnalysisResult {
  analysis: OrganicViralAnalysisName;
  score: number;
  summary: string;
  data: Record<string, unknown>;
  analyzedAt: string;
}

interface OrganicViralAnalysisFailure {
  analysis: OrganicViralAnalysisName;
  error: string;
}

interface OrganicViralPostAnalysisResponse {
  postId: number;
  completed: number;
  failed: number;
  analyses: Partial<Record<OrganicViralAnalysisName, OrganicViralAnalysisResult>>;
  errors: OrganicViralAnalysisFailure[];
}

interface ScreenshotExtractedData {
  pageName: string;
  caption: string;
  likes: number;
  comments: number;
  shares: number;
  postType: string;
  postedAgo: string;
}

interface ScreenshotIngestResponse {
  extracted: ScreenshotExtractedData;
  page: {
    id: string;
    pageName: string | null;
    pageUrl: string;
    isNew: boolean;
  };
  post: FBOrganicPost;
}

interface CleanupResponse {
  expiredPosts: number;
  oldScans: number;
  cappedPosts: number;
}

interface PageStatusUpdate {
  pageId: string;
  previousStatus: string;
  newStatus: string;
  reason: string;
  errorCount: number;
}

interface ScraperHealthStatus {
  status: 'healthy' | 'degraded' | 'down';
  lastCheckAt: string;
  scraperEndpointReachable: boolean;
  ogTagExtractionWorking: boolean;
  details: string;
  responseTimeMs: number;
}
```

### POST /api/v1/organic-viral/pages

Adds a monitored Facebook page for the authenticated org.

**Request Body:**
```typescript
interface CreatePageBody {
  pageUrl: string;
  pageName?: string;
  pageCategory?: string;
}
```

**Behavior:**
- `pageUrl` is required, must be a valid absolute URL, and must be a Facebook URL (`facebook.com`, `m.facebook.com`, or `fb.watch`).
- `pageName` and `pageCategory`, when provided, must be non-empty strings.
- The URL is normalized before storage.

**Response:** `201 Created`
```typescript
ApiResponse<MonitoredFBPage>
```

### GET /api/v1/organic-viral/pages

Lists all monitored pages for the authenticated org.

**Response:**
```typescript
ApiResponse<MonitoredFBPage[]>
```

### GET /api/v1/organic-viral/pages/:id

Returns one monitored page.

**Path Params:**
```typescript
interface PagePathParams {
  id: string;
}
```

**Response:**
```typescript
ApiResponse<MonitoredFBPage>
```

### DELETE /api/v1/organic-viral/pages/:id

Removes a monitored page owned by the current org.

**Path Params:**
```typescript
interface PagePathParams {
  id: string;
}
```

**Response:**
```typescript
ApiResponse<{
  id: string;
  deleted: true;
}>
```

### POST /api/v1/organic-viral/posts/ingest

Ingests one or more Facebook post URLs. If `pageId` is omitted, the handler attempts to detect or auto-create the monitored page and falls back to an `Imported Reels (auto)` catch-all page when needed.

**Request Body:**
```typescript
interface IngestPostsBody {
  urls: string[];
  pageId?: string;
}
```

**Behavior:**
- `urls` must be a non-empty array of valid absolute Facebook URLs.
- `pageId`, when supplied, must belong to the authenticated org.
- The route creates a queued scan record and then runs ingestion immediately.

**Response:**
```typescript
ApiResponse<{
  ingestionId: string;
  pageId?: string;
  detectedPages: Array<{
    pageUrl: string;
    pageId: string;
  }>;
  ingested: number;
  failed: number;
  posts: FBOrganicPost[];
}>
```

### GET /api/v1/organic-viral/posts

Lists posts for the org, optionally scoped to a monitored page.

**Query Params:**
```typescript
interface OrganicViralPostsQuery {
  page?: number; // default 1
  limit?: number; // default DEFAULT_PAGE_SIZE, capped at MAX_PAGE_SIZE
  sortBy?: 'postedAt' | 'viralScore' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
  postType?: 'post' | 'reel' | 'video' | 'image' | 'carousel' | 'text';
  pageId?: string;
  minViralScore?: number;
  dateFrom?: string; // any Date.parse-compatible string
  dateTo?: string;   // any Date.parse-compatible string
}
```

**Notes:**
- `page` and `limit` must be positive integers.
- `dateFrom` must be earlier than or equal to `dateTo`.
- If `pageId` is provided, it must exist and belong to the current org.
- The query validator accepts `postType=image` and `postType=post`, while stored posts are returned as `FBOrganicPost['postType']`.

**Response:**
```typescript
PaginatedResponse<FBOrganicPost>
```

### GET /api/v1/organic-viral/posts/:id

Returns one post by ID.

**Path Params:**
```typescript
interface PostPathParams {
  id: string;
}
```

**Response:**
```typescript
ApiResponse<FBOrganicPost>
```

### POST /api/v1/organic-viral/posts/:id/dna

Viral DNA Extractor. Returns a stored DNA analysis if one exists; otherwise it runs a new LLM analysis, stores it, and returns the stored record.

**Path Params:**
```typescript
interface PostPathParams {
  id: string;
}
```

**Response:**
```typescript
ApiResponse<ViralDNA>
```

### POST /api/v1/organic-viral/posts/:id/velocity

Pre-Viral Radar. Captures a velocity snapshot for the post and returns the computed radar output.

**Path Params:**
```typescript
interface PostPathParams {
  id: string;
}
```

**Request Body:**
```typescript
interface PostVelocityBody {
  likesCount?: number;
  viewsCount?: number;
}
```

**Behavior:**
- Empty or missing JSON body is allowed.
- Provided counts must be non-negative finite numbers.
- If `viewsCount` is absent or `<= 0`, the route estimates views from other engagement signals.
- When counts are supplied, the post record is updated before the snapshot is stored.

**Response:**
```typescript
ApiResponse<OrganicViralVelocityRadar>
```

### GET /api/v1/organic-viral/posts/:id/contagion

Cross-Platform Contagion Map. Computes or reuses a perceptual hash for the source post thumbnail, finds similar posts in the same org, and returns a contagion map ordered by detection time.

**Path Params:**
```typescript
interface PostPathParams {
  id: string;
}
```

**Response:**
```typescript
ApiResponse<PostContagionResponse>
```

### POST /api/v1/organic-viral/posts/:id/sound-genome

Sound Genome Tagger. Returns a stored sound genome if present; otherwise analyzes audio metadata for the post, stores it, and returns the stored result.

**Path Params:**
```typescript
interface PostPathParams {
  id: string;
}
```

**Response:**
```typescript
ApiResponse<SoundGenome>
```

### GET /api/v1/organic-viral/posts/:id/decay

Engagement Decay Half-Life. Loads stored engagement snapshots for the post, creates an initial snapshot if none exist yet, then fits a decay curve and returns half-life metrics.

**Path Params:**
```typescript
interface PostPathParams {
  id: string;
}
```

**Response:**
```typescript
ApiResponse<OrganicViralDecayAnalysis>
```

### POST /api/v1/organic-viral/posts/:id/sentiment

Comment Sentiment Swarm. Returns cached sentiment by default, or fetches public comments and re-runs analysis when `force` is `true`.

**Path Params:**
```typescript
interface PostPathParams {
  id: string;
}
```

**Request Body:**
```typescript
interface PostSentimentBody {
  force?: boolean;
}
```

**Behavior:**
- JSON body is optional, but if present it must be valid JSON.
- Returns cached sentiment when available and `force !== true`.
- Fetches up to the scraper-backed public comments sample, analyzes it, stores summary ratios/themes, and returns a full response payload.
- Returns `422` when no public comments are available or comments cannot be fetched.

**Response:**
```typescript
ApiResponse<OrganicViralCommentSentiment>
```

### POST /api/v1/organic-viral/posts/:id/hook-pattern

Hook Pattern Matcher. Returns a stored hook pattern when no override input is supplied and a stored record exists; otherwise it runs a new LLM classification on the opening hook.

**Path Params:**
```typescript
interface PostPathParams {
  id: string;
}
```

**Request Body:**
```typescript
interface HookPatternBody {
  caption?: string | null;
  keyframes?: OrganicViralKeyframe[];
}
```

**Behavior:**
- Empty body is allowed.
- `caption` must be a string or `null` when provided.
- `keyframes` must be an array when provided.
- At least one of caption, keyframes, or the stored thumbnail must be available for analysis.

**Response:**
```typescript
ApiResponse<HookPatternAnalysis>
```

### GET /api/v1/organic-viral/posts/:id/geo-arbitrage

Geo-Arbitrage Detector. Returns a stored geo-arbitrage analysis when present; otherwise computes one from the post and page metadata, stores the top opportunity, and returns the computed result.

**Path Params:**
```typescript
interface PostPathParams {
  id: string;
}
```

**Response:**
```typescript
ApiResponse<GeoArbitrageAnalysis>
```

### POST /api/v1/organic-viral/posts/:id/enrich

Accepts enrichment output from a local worker and updates media-related fields on the post.

**Path Params:**
```typescript
interface PostPathParams {
  id: string;
}
```

**Request Body:**
```typescript
interface PostEnrichmentBody {
  mediaType?: 'video' | 'image' | 'link' | 'carousel';
  mediaUrl?: string | null;
  r2VideoKey?: string | null;
  r2OriginalKey?: string | null;
  mediaWidth?: number | null;
  mediaHeight?: number | null;
}
```

**Behavior:**
- At least one enrichment field is required.
- `mediaUrl` must be an absolute URL or `null`.
- `r2VideoKey` and `r2OriginalKey` must be non-empty strings or `null`.
- `mediaWidth` and `mediaHeight` must be positive numbers or `null`.
- On success, the route marks `enrichmentStatus` as `enriched` and sets `enrichedAt`.

**Response:**
```typescript
ApiResponse<FBOrganicPost>
```

### POST /api/v1/organic-viral/posts/:id/analyze-all

Runs all ten synthetic analyses tracked by the organic-viral analysis table for a single post: `dna`, `velocity`, `contagion`, `sound`, `decay`, `sentiment`, `hook`, `geo`, `hashtag`, and `timing`.

**Path Params:**
```typescript
interface AnalyzeAllPathParams {
  id: string; // must parse to a positive integer
}
```

**Response:**
```typescript
ApiResponse<OrganicViralPostAnalysisResponse>
```

### POST /api/v1/organic-viral/batch-analyze

Runs the same synthetic analysis suite for multiple posts and returns per-post success or failure.

**Request Body:**
```typescript
interface BatchAnalyzeBody {
  postIds: Array<number | string>;
}
```

**Behavior:**
- `postIds` must be a non-empty array of positive integers or integer-like strings.
- Duplicate IDs are deduplicated before processing.

**Response:**
```typescript
ApiResponse<{
  requested: number;
  completed: number;
  failed: number;
  results: Array<
    | {
        postId: number;
        status: 'fulfilled';
        data: OrganicViralPostAnalysisResponse;
      }
    | {
        postId: number;
        status: 'rejected';
        error: string;
      }
  >;
}>
```

### POST /api/v1/organic-viral/cron/analyze-new

Cron helper that finds posts missing one or more of the ten synthetic analyses and processes up to `20` of them.

**Query Params / Body:**
```typescript
interface CronAnalyzeBody {
  limit?: number;
}
```

**Behavior:**
- `limit` can be supplied either as a query param or JSON body field.
- The effective limit defaults to `20` and is capped at `20`.
- JSON body is optional; if present with `Content-Type: application/json`, it must be valid JSON.

**Response:**
```typescript
ApiResponse<{
  scanned: number;
  completed: number;
  failed: number;
  results: Array<
    | {
        postId: number;
        status: 'fulfilled';
        data: OrganicViralPostAnalysisResponse;
      }
    | {
        postId: number;
        status: 'rejected';
        error: string;
      }
  >;
}>
```

### POST /api/v1/organic-viral/scan

Triggers an on-demand scan for the authenticated org and returns the queued scan record immediately.

**Behavior:**
- No request body.
- Rate limited per org. The route returns `429` when the daily limit is exceeded.
- The actual scan runs asynchronously after the API response is returned.
- Response headers:
  - `X-RateLimit-Limit`
  - `X-RateLimit-Remaining`
  - `X-RateLimit-Reset`

**Response:** `202 Accepted`
```typescript
ApiResponse<OrganicViralScanRecord>
```

### GET /api/v1/organic-viral/scans

Lists historical scan records for the current org.

**Response:**
```typescript
ApiResponse<OrganicViralScanRecord[]>
```

### POST /api/v1/organic-viral/posts/ingest-screenshot

Ingests a post from a screenshot using AI vision extraction, auto-creates a monitored page if needed, creates a synthetic post record, and best-effort uploads the original screenshot to R2.

**Request:** `multipart/form-data`

**Form Data:**
```typescript
interface ScreenshotIngestFormData {
  screenshot: File; // required image/*
}
```

**Behavior:**
- `screenshot` is required.
- File type must start with `image/`.
- Maximum file size is `10MB`.
- Returns `422` if the AI extractor cannot read a page name from the image.

**Response:**
```typescript
ApiResponse<ScreenshotIngestResponse>
```

### GET /api/v1/organic-viral/highlights

Returns the top viral posts from the last 7 days for the current org.

**Response:**
```typescript
ApiResponse<FBOrganicPost[]>
```

### GET /api/v1/organic-viral/hashtags/velocity

Hashtag Velocity Tracker. Returns the latest computed hashtag velocity metrics for the org.

**Query Params:**
```typescript
interface HashtagVelocityQuery {
  limit?: number; // default 25
}
```

**Behavior:**
- `limit` must be a positive integer.
- Result size is capped at `MAX_PAGE_SIZE`.

**Response:**
```typescript
ApiResponse<HashtagVelocityMetric[]>
```

### POST /api/v1/organic-viral/hashtags/velocity/snapshot

Persists a fresh hashtag velocity snapshot for the current org and returns the generated metrics.

**Response:**
```typescript
ApiResponse<{
  snapshotId: string;
  hashtags: HashtagVelocityMetric[];
}>
```

### GET /api/v1/organic-viral/timing/optimal

Algorithmic Slot Timing. Returns a heatmap plus ranked golden windows for the org, optionally scoped to one monitored page.

**Query Params:**
```typescript
interface TimingOptimalQuery {
  pageId?: string;
}
```

**Behavior:**
- When `pageId` is provided, the page must exist and belong to the authenticated org.

**Response:**
```typescript
ApiResponse<OrganicViralTimingSnapshot>
```

### POST /api/v1/organic-viral/cleanup

Admin cleanup endpoint. Runs post TTL cleanup, old scan cleanup, and per-page post cap enforcement for the current org.

**Access:**
- Requires `user.role` to be `admin` or `owner`.

**Response:**
```typescript
ApiResponse<CleanupResponse>
```

### GET /api/v1/organic-viral/health

Health check for the organic viral scraping stack.

**Behavior:**
- Checks the external scraper endpoint and lightweight OG-tag extraction.
- Returns `200` for `healthy` and `degraded`.
- Returns `503` when the system is `down`.

**Response:**
```typescript
ApiResponse<ScraperHealthStatus>
```

### POST /api/v1/organic-viral/pages/:id/reactivate

Reactivates a monitored page in `paused` or `error` state by resetting status to `active` and clearing the error count.

**Path Params:**
```typescript
interface PagePathParams {
  id: string;
}
```

**Response:**
```typescript
ApiResponse<PageStatusUpdate>
```

### GET /api/organic-viral/pages/:id/stats

Returns aggregated statistics for a monitored page's posts.

**Path Params:** `id` — Monitored page ID

**Response:**
```json
{
  "totalPosts": 150,
  "viralPosts": 42,
  "avgEngagement": 0.032,
  "topContentType": "reel",
  "lastScanAt": "2026-03-14T12:00:00Z",
  "activeScanJob": false
}
```

**Notes:**
- `avgEngagement` = (likes + comments + shares) / follower_count
- `topContentType` uses SQL `mode()` — returns most common post type
- `activeScanJob` checks for queued/running scan jobs for the org

---

## Page Discovery API (v2)

Manages auto-discovered Facebook pages from scraper sidebar extraction and manual search.

**Base path:** `/api/organic-viral/discovery`

### GET /api/organic-viral/discovery

List discovered pages with optional status filter.

**Query Params:**

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `status` | string | (all) | Filter: `suggested`, `approved`, `rejected`, `monitoring` |
| `limit` | number | 50 | Max results (1-100) |
| `offset` | number | 0 | Pagination offset |

**Response:**
```json
{
  "pages": [
    {
      "id": "abc123",
      "orgId": "org-1",
      "pageUrl": "https://www.facebook.com/FitnessIndia",
      "pageName": "Fitness India",
      "pageCategory": "Health & Fitness",
      "followerCount": 125000,
      "source": "sidebar:https://www.facebook.com/SeedPage",
      "status": "suggested",
      "samplePosts": [{"caption": "...", "likes": 500, "shares": 120, "type": "reel"}],
      "relevanceScore": 0.85,
      "rejectedReason": null,
      "createdAt": "2026-03-14T12:00:00Z"
    }
  ],
  "total": 47
}
```

### POST /api/organic-viral/discovery

Create a discovered page. Deduplicates by (org_id, page_url).

**Body:**
```json
{
  "pageUrl": "https://www.facebook.com/FitnessIndia",
  "pageName": "Fitness India",
  "pageCategory": "Health & Fitness",
  "followerCount": 125000,
  "source": "sidebar:https://www.facebook.com/SeedPage",
  "samplePosts": [{"caption": "...", "likes": 500}]
}
```

**Rate limit:** Max 50 creates/hour/org. Returns `429` when exceeded.

**URL normalization:** Trailing slashes stripped, `m.facebook.com` → `www.facebook.com`.

### POST /api/organic-viral/discovery/:id/status

Update discovery status (approve, reject, or promote to monitoring).

**Body:**
```json
{
  "status": "approved",
  "reason": "optional rejection reason"
}
```

**Status values:** `approved`, `rejected`, `monitoring`

**Side effects:**
- `monitoring` → auto-creates entry in `monitored_fb_pages`
- `rejected` → saves reason in `rejected_reason` column

### GET /api/organic-viral/discovery/stats

Discovery statistics by status.

**Response:**
```json
{
  "total": 47,
  "suggested": 30,
  "approved": 8,
  "rejected": 4,
  "monitoring": 5
}
```

---

## Error Codes

| Code | Description |
|------|-------------|
| `400` | Bad Request - Invalid parameters |
| `401` | Unauthorized - Missing or invalid token |
| `402` | Payment Required - Insufficient credits |
| `403` | Forbidden - No access to resource |
| `404` | Not Found - Resource doesn't exist |
| `429` | Too Many Requests - Rate limit exceeded |
| `500` | Internal Server Error |

---

## Rate Limits

| Tier | Requests/minute | Burst |
|------|-----------------|-------|
| Free Trial | 60 | 10 |
| Intelligence | 120 | 20 |
| Strategy | 300 | 50 |
| Agency | 1000 | 100 |

Rate limit headers are included in responses:
```
X-RateLimit-Limit: 120
X-RateLimit-Remaining: 115
X-RateLimit-Reset: 1705312800
```
