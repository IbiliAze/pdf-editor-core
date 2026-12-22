////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { ApiRoute } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The path a controller mounts a route at, taken from the route table: `ROUTES.signIn` is mounted at `auth/login`,
 * and the global `api` prefix puts it back at `/api/auth/login`. Controllers never spell a path themselves, so the
 * table and the server cannot drift apart. `routes.e2e.test.ts` checks the methods.
 */
export const mountPath = (route: Pick<ApiRoute, 'path'>): string => route.path.replace(/^\/api\//, '').replace(/^\//, '');
