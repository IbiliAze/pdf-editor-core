////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { z } from 'zod';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { ApiRoute } from './routes';
//////////////////////////////////////////////////////////////////////////////////?SCHEMAS
import { buildOpenApi } from './openapi';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The shapes that the real table does not happen to use yet. Each case builds the document from a table of its own, put
 * in place of `ROUTES`.
 */
const table = vi.hoisted(() => ({ routes: {} as Record<string, unknown> }));

vi.mock('./routes', () => ({
  get ROUTES() {
    return table.routes;
  },
}));

const buildWith = (routes: Record<string, ApiRoute>) => {
  table.routes = routes;
  return buildOpenApi({ version: '0.0.0' }) as { paths: Record<string, Record<string, { parameters?: { name: string; required: boolean }[]; responses: Record<string, { content?: Record<string, { schema: unknown }> }> }>> };
};

describe('the contract document, from a route table of its own', () => {
  it('writes an answer that is not a named schema inline', () => {
    const doc = buildWith({ inline: { method: 'get', path: '/api/inline', auth: 'public', response: z.object({ done: z.boolean() }) } });
    expect(doc.paths['/api/inline']?.get?.responses['200']?.content?.['application/json']?.schema).toMatchObject({ type: 'object', properties: { done: { type: 'boolean' } } });
  });

  it('marks a query field that is required, and makes no parameters of a query without fields', () => {
    const doc = buildWith({
      required: { method: 'get', path: '/api/required', auth: 'session', query: z.object({ page: z.string() }), response: z.object({}) },
      record: { method: 'get', path: '/api/record', auth: 'session', query: z.record(z.string(), z.string()), response: z.object({}) },
    });
    expect(doc.paths['/api/required']?.get?.parameters).toEqual([expect.objectContaining({ name: 'page', in: 'query', required: true })]);
    expect(doc.paths['/api/record']?.get?.parameters).toBeUndefined();
  });
});
