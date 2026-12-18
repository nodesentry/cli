import { describe, expect, it } from 'vitest';

import { digestAudit } from '~/n8n/audit';

describe('digestAudit', () => {
  it('keeps the risk, titles and counts, and drops every location detail', () => {
    const stdout = [
      'Loading security audit',
      JSON.stringify(
        {
          'Nodes Risk Report': {
            risk: 'nodes',
            sections: [
              {
                title: 'Community nodes',
                description: 'detail',
                location: [
                  { kind: 'community', nodeType: 'n8n-nodes-alpha.echo' },
                  { kind: 'community', nodeType: 'n8n-nodes-beta.echo' },
                ],
              },
              { title: 'Instance version' },
            ],
          },
        },
        null,
        2,
      ),
    ].join('\n');

    expect(digestAudit(stdout)).toEqual({
      'Nodes Risk Report': {
        risk: 'nodes',
        sections: [
          { title: 'Community nodes', location: [null, null] },
          { title: 'Instance version', location: [null] },
        ],
      },
    });
  });

  it('reads an audit with no issues as an empty report', () => {
    expect(digestAudit('No security issues found\n')).toEqual({});
  });

  it('gives nothing for output it does not recognise', () => {
    expect(digestAudit('Error: database is locked\n')).toBeUndefined();
  });
});
