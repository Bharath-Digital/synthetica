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
