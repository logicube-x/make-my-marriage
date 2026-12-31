import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';

const { defaultDesign, parseDesign, templates } = await import('./design.schema.ts');
const { composeCard } = await import('./design.card.ts');
const { Wedding } = await import('../onboarding/onboarding.model.ts');

test('presets survive wedding storage with and without an approved image reference', () => {
  for (const template of templates) {
    for (const photoId of [null, 'a'.repeat(24)]) {
      const draft = { ...defaultDesign(template), photoId, opening: '', closing: '' };
      const wedding = new Wedding({ invitationDesign: { draft, rev: 1 } });
      assert.deepEqual(parseDesign(wedding.toObject().invitationDesign.draft), draft);
    }
  }
});

test('rejects invalid settings, low contrast and injected family data', () => {
  const original = defaultDesign();
  for (const patch of [
    { text: original.background },
    { template: 'custom' },
    { message: ' ' },
    { closing: 'x'.repeat(101) },
    { householdId: 'other' },
    { photoId: 'https://example.org' },
  ]) {
    assert.equal(parseDesign({ ...original, ...patch }), null);
  }
});

test('only named cards include the greeting and both retain their selected functions', () => {
  const source = {
    couple: 'Riya & Kabir',
    name: 'Shah family',
    events: [{ name: 'Mehendi', id: 'event-id', answer: 'YES' }],
  };
  const general = composeCard(defaultDesign(), { ...source, style: 'GENERAL' });
  const named = composeCard(defaultDesign(), { ...source, style: 'NAMED' });
  assert.equal(named.greeting, 'Dear Shah family,');
  assert.equal(general.greeting, '');
  assert.ok(!JSON.stringify(general).includes(source.name));
  assert.deepEqual(named.functions, general.functions);
  assert.deepEqual(general.functions, [{ name: 'Mehendi', details: 'Date to be confirmed' }]);
});
