//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { leadLines, type Lead } from './lead-list';
////////////////////////////////////////////////////////////////////////////////////////??

const lead = (over: Partial<Lead>): Lead => ({ email: 'ada@example.test', optedInAt: new Date('2026-12-02T10:00:00Z'), source: null, downloads: 0, createdAt: new Date('2026-12-01T09:00:00Z'), ...over });

describe('leadLines', () => {
  it('writes a header, and then everybody in the order they said yes', () => {
    expect(leadLines([lead({ email: 'late@example.test', optedInAt: new Date('2026-12-05T00:00:00Z') }), lead({ source: 'utm_source=x', downloads: 3 })])).toEqual([
      'email,opted_in_at,signup_source,downloads,created_at',
      'ada@example.test,2026-12-02 10:00:00,utm_source=x,3,2026-12-01 09:00:00',
      'late@example.test,2026-12-05 00:00:00,,0,2026-12-01 09:00:00',
    ]);
  });

  it('quotes a cell with a comma, a quote mark or a line end in it', () => {
    expect(leadLines([lead({ source: 'a, "b"\nc' })])[1]).toBe('ada@example.test,2026-12-02 10:00:00,"a, ""b""\nc",0,2026-12-01 09:00:00');
  });

  it.each(['=HYPERLINK(1)', '+1', '-1', '@SUM(1)'])('gives a spreadsheet no formula to run: %s', source => {
    expect(leadLines([lead({ source })])[1]).toContain(`,'${source},`);
  });
});
