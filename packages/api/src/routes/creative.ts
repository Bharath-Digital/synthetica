import { Hono } from 'hono';
import type { Env } from '../types.js';
import type { ApiResponse } from '@synthetica/shared';

const app = new Hono<{ Bindings: Env }>();

// POST /generate — Generate creative set from brief
app.post('/generate', async (c) => {
  const body = await c.req.json();
  const { briefId, brandVoice, options } = body;

  return c.json<ApiResponse<{ message: string; briefId: string }>>({
    success: true,
    data: {
      message: 'Creative generation started',
      briefId: briefId || 'demo',
    },
  });
});

// POST /variants — Generate A/B variants
app.post('/variants', async (c) => {
  const body = await c.req.json();
  return c.json<ApiResponse<{ variants: Array<{ id: string; label: string; copy: string }> }>>({
    success: true,
    data: {
      variants: [
        { id: 'a', label: 'Variant A', copy: 'Original version' },
        { id: 'b', label: 'Variant B', copy: 'Alternate headline' },
        { id: 'c', label: 'Variant C', copy: 'Emotional approach' },
      ],
    },
  });
});

// POST /adapt/festival — Festival adaptation
app.post('/adapt/festival', async (c) => {
  const body = await c.req.json();
  const { creativeSetId, festival } = body;
  return c.json<ApiResponse<{ adapted: boolean; festival: string }>>({
    success: true,
    data: { adapted: true, festival: festival || 'diwali' },
  });
});

// GET /templates — List available templates
app.get('/templates', (c) => {
  return c.json<ApiResponse<{ templates: Array<{ id: string; name: string; format: string }> }>>({
    success: true,
    data: {
      templates: [
        { id: 'static-product', name: 'Product Showcase', format: 'static' },
        { id: 'carousel-story', name: 'Story Carousel', format: 'carousel' },
        { id: 'video-hook', name: 'Hook Video', format: 'video' },
        { id: 'reels-ugc', name: 'UGC Reels', format: 'reels' },
        { id: 'festival-special', name: 'Festival Special', format: 'static' },
      ],
    },
  });
});

export default app;
