import assert from 'node:assert/strict';
import test from 'node:test';
import { weddingCountdown } from './wedding-countdown.ts';

const wedding = { date: '2028-03-01', timeZone: 'Asia/Kolkata', undecided: false };

test('an unknown or undecided date has no numeric countdown', () => {
  const now = Date.parse('2028-02-28T12:00:00Z');
  assert.equal(weddingCountdown({ ...wedding, date: '' })(now), 'Date to be confirmed');
  assert.equal(weddingCountdown({ ...wedding, undecided: true })(now), 'Date to be confirmed');
});

test('countdown follows local midnight, leap day and the wedding time zone', () => {
  const calculate = (instant) => weddingCountdown(wedding)(Date.parse(instant));
  assert.deepEqual(calculate('2028-02-28T18:29:59Z'), {
    Days: 1,
    Hours: 0,
    Minutes: 0,
    Seconds: 1,
  });
  assert.deepEqual(calculate('2028-02-28T18:30:00Z'), {
    Days: 1,
    Hours: 0,
    Minutes: 0,
    Seconds: 0,
  });
  assert.deepEqual(calculate('2028-02-29T18:29:59.999Z'), {
    Days: 0,
    Hours: 0,
    Minutes: 0,
    Seconds: 1,
  });
  assert.equal(calculate('2028-02-29T18:30:00Z'), 'Wedding today');
  assert.equal(calculate('2028-03-01T18:30:00Z'), 'Celebration complete');
  assert.deepEqual(
    weddingCountdown({ ...wedding, timeZone: 'America/New_York' })(
      Date.parse('2028-02-29T18:30:00Z'),
    ),
    { Days: 0, Hours: 10, Minutes: 30, Seconds: 0 },
  );
});

test('countdown measures real elapsed time across daylight saving changes', () => {
  const count = (date, instant) =>
    weddingCountdown({ ...wedding, date, timeZone: 'America/New_York' })(Date.parse(instant));
  assert.deepEqual(count('2027-03-15', '2027-03-14T05:00:00Z'), {
    Days: 0,
    Hours: 23,
    Minutes: 0,
    Seconds: 0,
  });
  assert.deepEqual(count('2027-11-08', '2027-11-07T04:00:00Z'), {
    Days: 1,
    Hours: 1,
    Minutes: 0,
    Seconds: 0,
  });
});
