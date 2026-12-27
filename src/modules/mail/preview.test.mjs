import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';

const { buildPreview } = await import('./preview.ts');
const meta = { weddingName: 'Riya & Kabir', details: { date: '2027-04-12' } };
const events = [
  { id: '1', name: 'Mehendi', localTime: '12:00', venueName: 'Garden' },
  { id: '2', name: 'Reception' },
];
const family = {
  id: 'a',
  contactName: 'Shah',
  cardStyle: 'NAMED',
  email: 'shah@example.invalid',
  replies: [{ eventId: '1' }, { eventId: 'deleted' }],
};
const list = {
  events,
  timeZone: 'Asia/Kolkata',
  items: [
    family,
    {
      ...family,
      id: 'b',
      cardStyle: 'GENERAL',
      email: 'b@example.invalid',
      replies: [{ eventId: '2' }],
    },
    { ...family, id: 'c', email: undefined },
    { ...family, id: 'd', email: 'bad' },
    { ...family, id: 'e', replies: [] },
  ],
};
test('preview counts each household once and limits wording and functions to that household', () => {
  const result = buildPreview(list, meta, ['a', 'a', 'b'], null);
  assert.equal(result.ok, true);
  assert.equal(result.data.eligibleCount, 2);
  assert.deepEqual(
    result.data.recipients.map((person) => [person.greeting, person.functions]),
    [
      ['Dear Shah,', [events[0]]],
      ['', [events[1]]],
    ],
  );
  assert.equal(result.data.weddingDate, meta.details.date);
  assert.ok(result.data.subject.includes(meta.weddingName));
});
test('preview explains exclusions without disclosing unrelated families', () => {
  const result = buildPreview(list, meta, ['c', 'd', 'e', 'unknown'], null);
  assert.equal(result.data.eligibleCount, 0);
  assert.deepEqual(
    result.data.excluded.map((row) => row.reason),
    ['Missing email', 'Invalid email', 'No functions', 'No longer available'],
  );
});
test('filtering narrows assigned functions and rejects unavailable events', () => {
  assert.equal(buildPreview(list, meta, ['a'], ['2']).data.eligibleCount, 0);
  assert.equal(buildPreview(list, meta, ['a'], ['other']).status, 404);
});

test('individual email escapes guest content and keeps general wording anonymous', async () => {
  const { invitationEmail } = await import('./email.ts');
  const preview = buildPreview(list, meta, ['b'], null).data;
  const email = invitationEmail(preview, 'https://example.invalid/invite#token=test');
  assert.doesNotMatch(email.html, /Shah|Mehendi|Dear /);
  assert.match(email.html, /Riya &amp; Kabir/);
  assert.match(email.text, /Reception/);
  preview.recipients[0].greeting = '<img src=x>';
  assert.doesNotMatch(invitationEmail(preview, 'https://example.invalid').html, /<img/);
  assert.throws(() =>
    invitationEmail(buildPreview(list, meta, ['a', 'b'], null).data, 'https://example.invalid'),
  );
});
