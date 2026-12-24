import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';

const { computeStartsAt, isEventOnLocalDay, validCalendarDate, validLocalTime } =
  await import('./event-time.ts');
const { eventCreateSchema, eventPatchSchema, parseGeoPoint } = await import('./event.schema.ts');

test('calendar date and local time validation', () => {
  assert.equal(validCalendarDate('2028-02-29'), true);
  assert.equal(validCalendarDate('2027-02-29'), false);
  assert.equal(validCalendarDate('2027-13-01'), false);
  assert.equal(validLocalTime('00:00'), true);
  assert.equal(validLocalTime('19:30'), true);
  assert.equal(validLocalTime('24:00'), false);
  assert.equal(validLocalTime('7:30'), false);
});

test('computeStartsAt resolves UTC instants across IST and DST transitions', () => {
  assert.equal(
    computeStartsAt('2027-02-14', '20:00', 'Asia/Kolkata')?.toISOString(),
    '2027-02-14T14:30:00.000Z',
  );
  // Only set startsAt when both date and time are present.
  assert.equal(computeStartsAt('2027-02-14', undefined, 'Asia/Kolkata'), undefined);
  assert.equal(computeStartsAt(undefined, '20:00', 'Asia/Kolkata'), undefined);
  // America/New_York EDT (UTC-4) vs EST (UTC-5)
  assert.equal(
    computeStartsAt('2027-03-14', '03:00', 'America/New_York')?.toISOString(),
    '2027-03-14T07:00:00.000Z',
  );
  assert.equal(
    computeStartsAt('2027-11-08', '01:00', 'America/New_York')?.toISOString(),
    '2027-11-08T06:00:00.000Z',
  );
});

test('isEventOnLocalDay follows the wedding time zone', () => {
  const instant = Date.parse('2027-02-13T19:00:00Z'); // 2027-02-14 00:30 IST
  assert.equal(isEventOnLocalDay('2027-02-14', 'Asia/Kolkata', instant), true);
  assert.equal(isEventOnLocalDay('2027-02-13', 'Asia/Kolkata', instant), false);
  assert.equal(isEventOnLocalDay('2027-02-13', 'America/New_York', instant), true);
});

test('event schema validates GeoJSON [longitude, latitude] and rejects unsafe fields', () => {
  const valid = eventCreateSchema({
    name: '  Reception  ',
    localDate: '2027-02-14',
    localTime: '19:00',
    venue: {
      name: 'Grand Lawn',
      address: 'CG Road, Ahmedabad',
      point: { type: 'Point', coordinates: [72.5714, 23.0225] },
    },
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.name, 'Reception');
    assert.deepEqual(valid.data.venue?.point?.coordinates, [72.5714, 23.0225]);
  }

  assert.equal(parseGeoPoint({ type: 'Point', coordinates: [181, 23] }).ok, false);
  assert.equal(parseGeoPoint({ type: 'Point', coordinates: [72, 91] }).ok, false);
  assert.equal(eventCreateSchema({ name: 'Haldi', weddingId: 'abc' }).ok, false);
  assert.equal(eventCreateSchema({ name: 'Haldi', localTime: '18:00' }).ok, false);
  assert.equal(eventCreateSchema({ name: 'Haldi', status: 'COMPLETED' }).ok, false);
  assert.equal(eventPatchSchema({ rev: 0, status: 'IN_PROGRESS' }).ok, false);
  assert.equal(eventPatchSchema({ rev: 0 }).ok, false);
  assert.equal(eventPatchSchema({ rev: 1, localDate: null, localTime: null }).ok, true);
  assert.equal(
    eventPatchSchema({ rev: 1, venue: { name: 'Updated Hall', placeId: null } }).ok,
    true,
  );
});
