# Type Audit: `packages/shared/src/types.ts`

Date: 2026-03-14

Source audited: `packages/shared/src/types.ts`

## Summary

- Exact requested declarations found: 11 / 17
- Exact requested declarations missing: 6 / 17
- `any` keyword usage in audited file: 0
- Important naming drift:
  - `ViralDna` requested, but the file exports `ViralDNA`
  - `VelocitySnapshot` requested, but the file exports `OrganicViralVelocitySnapshot`

## Required Type Audit

| Requirement | Exact name present | Found declaration | Line | Fields / shape | `any` usage | Exported | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ViralDna` | No | `ViralDNA` | 640 | 16 fields | No | Yes | Case mismatch. `ViralDNA` is not the same export as `ViralDna`. |
| `ViralDnaAnalysis` | No | None | - | - | - | No | No analysis companion type found for viral DNA. |
| `VelocitySnapshot` | No | `OrganicViralVelocitySnapshot` | 659 | 7 fields | No | Yes | Name mismatch. Exact `VelocitySnapshot` export is missing. |
| `OrganicViralVelocityRadar` | Yes | `OrganicViralVelocityRadar` | 672 | 11 fields | No | Yes | Uses `OrganicViralVelocitySnapshot[]` for `snapshots`. |
| `ContagionMap` | No | None | - | - | - | No | Missing. |
| `ContagionMatch` | No | None | - | - | - | No | Missing. |
| `SoundGenome` | Yes | `SoundGenome` | 615 | 17 fields | No | Yes | `analysis` is `Record<string, unknown>`, not `any`. |
| `EngagementSnapshot` | Yes | `EngagementSnapshot` | 686 | 10 fields | No | Yes | Present. |
| `PostDecayClassification` | Yes | `PostDecayClassification` | 504 | union of 3 literals | No | Yes | Values: `'flash' | 'standard' | 'evergreen'`. |
| `CommentSentimentSummary` | Yes | `CommentSentimentSummary` | 569 | 8 fields | No | Yes | Present. |
| `CommentSentimentDistribution` | Yes | `CommentSentimentDistribution` | 525 | 5 fields | No | Yes | Present. |
| `HookPatternAnalysis` | Yes | `HookPatternAnalysis` | 596 | 12 fields | No | Yes | Present. |
| `GeoArbitrageSummary` | Yes | `GeoArbitrageSummary` | 731 | 6 fields | No | Yes | Present. |
| `OrganicViralPostHashtag` | Yes | `OrganicViralPostHashtag` | 752 | 6 fields | No | Yes | Present. |
| `HashtagVelocityTrend` | Yes | `HashtagVelocityTrend` | 750 | union of 3 literals | No | Yes | Values: `'rising' | 'peaked' | 'dying'`. |
| `OrganicViralTimingSnapshot` | Yes | `OrganicViralTimingSnapshot` | 871 | 7 fields | No | Yes | Present. |
| `AlgoTimingRecord` | No | None | - | - | - | No | Missing. |

## FBOrganicPost Audit

- `FBOrganicPost` exists and is exported at line 791.
- Total fields: 43
- `any` usage: none

New optional analytics fields present on `FBOrganicPost`:

- `hasViralDna?: boolean`
- `viralDnaHookType?: string | null`
- `mirrorsCount?: number`
- `soundGenome?: SoundGenome | null`
- `decayHalfLifeHours?: number | null`
- `decayLambda?: number | null`
- `decayClassification?: PostDecayClassification | null`
- `decaySnapshotCount?: number`
- `decayLastSnapshotAt?: string | null`
- `commentSentiment?: CommentSentimentSummary | null`
- `hookPattern?: HookPatternAnalysis | null`
- `geoArbitrage?: GeoArbitrageSummary | null`
- `hashtags?: OrganicViralPostHashtag[]`

Requested analytics areas not represented by exact `FBOrganicPost` fields:

- No contagion field family was found (`ContagionMap`, `ContagionMatch`)
- No timing field family was found (`OrganicViralTimingSnapshot`, `AlgoTimingRecord`)

## Gaps To Fix

1. Add exact exports for `ViralDna` and `ViralDnaAnalysis`, or rename `ViralDNA` consistently across the codebase.
2. Add an exact `VelocitySnapshot` export, or rename `OrganicViralVelocitySnapshot` consistently.
3. Add missing contagion types: `ContagionMap` and `ContagionMatch`.
4. Add missing timing type: `AlgoTimingRecord`.
