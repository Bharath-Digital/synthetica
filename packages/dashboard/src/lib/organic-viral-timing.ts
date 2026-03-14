import type {
  OrganicViralGoldenWindow,
  OrganicViralTimingSlot,
  OrganicViralTimingSnapshot,
} from '@synthetica/shared';

type RecordLike = Record<string, unknown>;

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function asRecord(value: unknown): RecordLike {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as RecordLike)
    : {};
}

function readString(record: RecordLike, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }

  return null;
}

function readNumber(record: RecordLike, keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }

  return null;
}

function formatSlotLabel(day: number, hour: number, compact = false): string {
  const dayLabel = compact ? DAY_NAMES_SHORT[day] : DAY_NAMES[day];
  const hour12 = hour % 12 || 12;
  const period = hour >= 12 ? 'PM' : 'AM';
  return `${dayLabel} ${hour12} ${period} UTC`;
}

function normalizeSlot(slot: unknown, fallbackDay: number, fallbackHour: number): OrganicViralTimingSlot {
  const record = asRecord(slot);
  const day = readNumber(record, ['day']) ?? fallbackDay;
  const hour = readNumber(record, ['hour']) ?? fallbackHour;

  return {
    day,
    hour,
    avgVelocity: readNumber(record, ['avgVelocity', 'avg_velocity']) ?? 0,
    postCount: readNumber(record, ['postCount', 'post_count']) ?? 0,
    isGoldenWindow: Boolean(record['isGoldenWindow'] ?? record['is_golden_window']),
    label: readString(record, ['label']) ?? formatSlotLabel(day, hour),
  };
}

function normalizeGoldenWindow(window: unknown, fallbackRank: number): OrganicViralGoldenWindow {
  const record = asRecord(window);
  const day = readNumber(record, ['day']) ?? 0;
  const hour = readNumber(record, ['hour']) ?? 0;

  return {
    rank: readNumber(record, ['rank']) ?? fallbackRank,
    day,
    hour,
    avgVelocity: readNumber(record, ['avgVelocity', 'avg_velocity']) ?? 0,
    postCount: readNumber(record, ['postCount', 'post_count']) ?? 0,
    label: readString(record, ['label']) ?? formatSlotLabel(day, hour),
  };
}

export function normalizeTimingSnapshot(payload: unknown): OrganicViralTimingSnapshot {
  const root = asRecord(payload);
  const goldenWindowSource = root['goldenWindows'] ?? root['golden_windows'];
  const heatmap = Array.from({ length: 7 }, (_, day) => {
    const row = Array.isArray(root['heatmap']) ? root['heatmap'][day] : [];
    return Array.from({ length: 24 }, (_, hour) =>
      normalizeSlot(Array.isArray(row) ? row[hour] : null, day, hour)
    );
  });
  const goldenWindows = Array.isArray(goldenWindowSource)
    ? goldenWindowSource.map((window, index) =>
        normalizeGoldenWindow(window, index + 1)
      )
    : [];

  return {
    orgId: readString(root, ['orgId', 'org_id']) ?? '',
    pageId: readString(root, ['pageId', 'page_id']),
    timezone: readString(root, ['timezone']) ?? 'UTC',
    sampleSize: readNumber(root, ['sampleSize', 'sample_size']) ?? 0,
    computedAt: readString(root, ['computedAt', 'computed_at']) ?? new Date(0).toISOString(),
    heatmap,
    goldenWindows,
  };
}

export function getPostTimingSlot(postedAt: string | null): { day: number; hour: number } | null {
  if (!postedAt) {
    return null;
  }

  const date = new Date(postedAt);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return {
    day: date.getUTCDay(),
    hour: date.getUTCHours(),
  };
}

export function findGoldenWindowMatch(
  postedAt: string | null,
  timing: OrganicViralTimingSnapshot | null
): OrganicViralGoldenWindow | null {
  const slot = getPostTimingSlot(postedAt);

  if (!slot || !timing) {
    return null;
  }

  return timing.goldenWindows.find((window) => window.day === slot.day && window.hour === slot.hour) ?? null;
}

export function formatTimingWindowLabel(day: number, hour: number, compact = false): string {
  return formatSlotLabel(day, hour, compact);
}

export function getHeatmapMaxVelocity(timing: OrganicViralTimingSnapshot | null): number {
  if (!timing) {
    return 0;
  }

  let maxVelocity = 0;

  for (const row of timing.heatmap) {
    for (const slot of row) {
      if (slot.avgVelocity > maxVelocity) {
        maxVelocity = slot.avgVelocity;
      }
    }
  }

  return maxVelocity;
}
