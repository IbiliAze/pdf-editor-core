////////////////////////////////////////////////////////////////////////////////////?INFRA
import { appLogger } from './bootstrap';
////////////////////////////////////////////////////////////////////////////////////////??

describe('appLogger', () => {
  it('writes JSON lines in production alone', () => {
    const lineOf = (env: string): string => {
      const written: string[] = [];
      const out = vi.spyOn(process.stdout, 'write').mockImplementation(chunk => written.push(String(chunk)) > 0);
      appLogger('log', { NODE_ENV: env }).log('hello');
      out.mockRestore();
      return written.join('');
    };
    expect(JSON.parse(lineOf('production'))).toMatchObject({ level: 'info', message: 'hello' });
    expect(lineOf('development')).not.toMatch(/^\{/);
  });
});
