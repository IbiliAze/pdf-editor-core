////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ROUTES, zTimestamp } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { mountPath } from './routes';
import { wireTime } from './serialize';
////////////////////////////////////////////////////////////////////////////////////////??

describe('mountPath', () => {
  it('drops the global prefix the app adds back', () => {
    expect(mountPath(ROUTES.signIn)).toBe('auth/login');
    expect(mountPath(ROUTES.health)).toBe('health');
  });
});

describe('wireTime', () => {
  it('writes a time as 0.x did, in UTC and to the second', () => {
    const written = wireTime(new Date('2026-12-01T09:00:59.999Z'));
    expect(written).toBe('2026-12-01 09:00:59');
    expect(zTimestamp.safeParse(written).success).toBe(true);
  });
});
