// Checks the season's phases around their edges:  gjs -m tools/test-season.js
import {exit} from 'system';

import {season} from '../new-year@zeroze01/lib/season.js';

const cases = [
    ['2026-12-25T23:59:59', 'off'],
    ['2026-12-26T00:00:00', 'prep', {year: 2027, lit: false, short: '6 days to go'}],
    ['2026-12-30T12:00:00', 'prep', {short: '2 days to go'}],
    ['2026-12-31T22:59:59', 'prep', {short: 'New Year’s Eve', message: null}],
    ['2026-12-31T23:00:00', 'eve', {message: '60:00', forceNight: true}],
    ['2026-12-31T23:59:50', 'eve', {message: '10'}],
    ['2026-12-31T23:59:59', 'eve', {message: '1', year: 2027}],
    ['2027-01-01T00:00:00', 'show', {message: 'Happy 2027', lit: true, year: 2027, forceNight: true}],
    ['2027-01-01T00:10:00', 'party', {forceNight: true}],
    ['2027-01-01T01:00:00', 'party', {forceNight: false}],
    ['2027-01-06T23:59:59', 'party'],
    ['2027-01-07T00:00:00', 'quiet', {message: null}],
    ['2027-01-16T00:00:00', 'quiet', {fireworks: null}],
    ['2027-01-31T23:59:59', 'quiet', {daylight: 1}],
    ['2027-02-01T00:00:00', 'off', {on: false}],
    ['2027-12-26T00:00:00', 'prep', {year: 2028}],
];
let failed = 0;
for (const [when, phase, expect = {}] of cases) {
    const got = season(new Date(when));
    const bad = Object.entries({phase, ...expect}).filter(([k, v]) => got[k] !== v);
    failed += bad.length;
    print(`${bad.length ? 'FAIL' : 'ok  '} ${when} ${got.phase}${bad.map(([k, v]) => `  ${k}: ${got[k]}, expected ${v}`)}`);
}
print(failed ? `${failed} failed` : 'all season checks passed');
if (failed)
    exit(1);
