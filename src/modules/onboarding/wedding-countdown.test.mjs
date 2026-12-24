import assert from 'node:assert/strict';
import test from 'node:test';
import { weddingCountdown } from './wedding-countdown.ts';

const wedding = { date: '2028-03-01', timeZone: 'Asia/Kolkata', undecided: false };

test('an unknown or undecided date has no numeric countdown', () => {
  const now = Date.parse('2028-02-28T12:00:00Z');
  assert.equal(weddingCountdown({ ...wedding, date: '' }, now), 'Date to be confirmed');
  assert.equal(weddingCountdown({ ...wedding, undecided: true }, now), 'Date to be confirmed');
});

test('countdown follows local midnight, leap day and the wedding time zone', () => {
  const calculate = (instant) => weddingCountdown(wedding, Date.parse(instant));
  assert.equal(calculate('2028-02-28T18:29:59Z'), 2);
  assert.equal(calculate('2028-02-28T18:30:00Z'), 1);
  assert.equal(calculate('2028-02-29T18:30:00Z'), 'Wedding today');
  assert.equal(calculate('2028-03-01T18:30:00Z'), 'Celebration complete');
  assert.equal(
    weddingCountdown(
      { ...wedding, timeZone: 'America/New_York' },
      Date.parse('2028-02-29T18:30:00Z'),
    ),
    1,
  );
});

test('both the 23-hour and 25-hour days count as one calendar day', () => {
  const count = (date, instant) =>
    weddingCountdown({ ...wedding, date, timeZone: 'America/New_York' }, Date.parse(instant));
  assert.equal(count('2027-03-15', '2027-03-14T05:00:00Z'), 1);
  assert.equal(count('2027-11-08', '2027-11-07T04:00:00Z'), 1);
});
