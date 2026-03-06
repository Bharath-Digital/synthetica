/**
 * Mock data for Brands page
 * Move to real API calls when backend is ready
 */

import type { Brand } from '@synthetica/shared';

export const MOCK_BRANDS: Brand[] = [
  {
    id: 'brand-001',
    orgId: 'org-001',
    name: 'VitaBoost Wellness',
    category: 'health_supplements',
    targetGeo: ['maharashtra', 'karnataka', 'delhi'],
    createdAt: '2024-11-15T10:30:00Z',
    metaAdAccountId: 'act_123456789',
    cisePackId: 'cise-001',
  },
  {
    id: 'brand-002',
    orgId: 'org-001',
    name: 'NatureTech Ayurveda',
    category: 'ayurvedic',
    targetGeo: ['pan_india'],
    createdAt: '2024-12-01T14:20:00Z',
    cisePackId: 'cise-002',
  },
  {
    id: 'brand-003',
    orgId: 'org-001',
    name: 'FitFuel Sports',
    category: 'sports_nutrition',
    targetGeo: ['metro_cities'],
    createdAt: '2025-01-10T09:15:00Z',
  },
];
