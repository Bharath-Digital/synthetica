import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type { Brand, CreateBrandInput, ApiResponse } from '@synthetica/shared';
import { generateId } from '@synthetica/shared';
import { getBrandsByOrgId, getBrandById, createBrand } from '../db/d1.js';

const app = new Hono<HonoEnv>();

// GET /api/v1/brands - List all brands for the organization
app.get('/', async (c) => {
  const user = c.get('user');

  try {
    const brands = await getBrandsByOrgId(c.env.SYNTHETICA_DB, user.orgId);

    return c.json<ApiResponse<Brand[]>>({
      success: true,
      data: brands,
    });
  } catch (error) {
    console.error('Error fetching brands:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch brands',
    }, 500);
  }
});

// GET /api/v1/brands/:id - Get a specific brand
app.get('/:id', async (c) => {
  const user = c.get('user');
  const brandId = c.req.param('id');

  try {
    const brand = await getBrandById(c.env.SYNTHETICA_DB, brandId);

    if (!brand) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Brand not found',
      }, 404);
    }

    // Check organization ownership
    if (brand.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Forbidden',
      }, 403);
    }

    return c.json<ApiResponse<Brand>>({
      success: true,
      data: brand,
    });
  } catch (error) {
    console.error('Error fetching brand:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch brand',
    }, 500);
  }
});

// POST /api/v1/brands - Create a new brand
app.post('/', async (c) => {
  const user = c.get('user');

  let body: CreateBrandInput;
  try {
    body = await c.req.json<CreateBrandInput>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  // Validate required fields
  if (!body.name || typeof body.name !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Name is required',
    }, 400);
  }

  if (!body.category || typeof body.category !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Category is required',
    }, 400);
  }

  try {
    const brand: Brand = {
      id: generateId(),
      orgId: user.orgId,
      name: body.name.trim(),
      category: body.category,
      targetGeo: body.targetGeo || [],
      metaAdAccountId: undefined,
      cisePackId: undefined,
      createdAt: new Date().toISOString(),
    };

    await createBrand(c.env.SYNTHETICA_DB, brand);

    return c.json<ApiResponse<Brand>>({
      success: true,
      data: brand,
    }, 201);
  } catch (error) {
    console.error('Error creating brand:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to create brand',
    }, 500);
  }
});

export default app;
