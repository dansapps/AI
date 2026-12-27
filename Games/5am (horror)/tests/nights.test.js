// nights.test.js
// @version 0.10.0
// A few whole nights, to see that each one comes to an end and that neither side
// always wins. For the balance itself play many, and read the sums:
//
//   NIGHTS=100 npx vitest run tests/nights.test.js --silent=false
//
// (MANNER=curious, shy or rash for one kind of player only, FROM for other nights.)

import { describe, expect, it } from 'vitest';
import { createNight, MANNERS } from './nights.js';

const { NIGHTS = '5', FROM = '1', MANNER } = process.env;
const manners = MANNER ? [MANNER] : Object.keys(MANNERS);
const share = (list, test) => `${list.filter(test).length} of ${list.length}`;

const sums = (manner, nights) => {
  const hunts = nights.flatMap(({ chases }) => chases).filter(({ ended }) => ended);
  const lost = ({ lost }) => lost;
  return [
    `${manner}: ${share(nights, ({ out }) => out)} got out; caught with 0, 1, 2 and 3 things found: ${[0, 1, 2, 3].map((n) => nights.filter(({ caughtAt }) => caughtAt === n).length).join(', ')}`,
    `  hunts they got away from, by what they had found: ${[0, 1, 2, 3].map((n) => share(hunts.filter(({ stage }) => stage === n), lost)).join(', ')}`,
    `  by how near it was at first: ${[[0, 6], [6, 16], [16, 99]].map(([a, b]) => `${a} to ${b} m ${share(hunts.filter(({ near }) => near >= a && near < b), lost)}`).join(', ')}`,
    `  by where they were: ${['trail', 'shed', 'camp', 'lookout', 'truck'].map((where) => `${where} ${share(hunts.filter((h) => h.where === where), lost)}`).join(', ')}`,
  ].join('\n');
};

describe('whole nights', () => {
  it('end at the gate or in its hands, and never in between', async () => {
    const all = [];
    for (const manner of manners) {
      const nights = [];
      for (let i = 0; i < Number(NIGHTS); i++) nights.push((await createNight({ seed: Number(FROM) + i, manner })).play(20));
      console.log(sums(manner, nights));
      all.push(...nights);
    }
    for (const { out, caughtAt, stuck } of all) expect([stuck, out || caughtAt !== null]).toEqual([null, true]);
    expect(all.some(({ out }) => out)).toBe(true);
    expect(all.some(({ caughtAt }) => caughtAt !== null)).toBe(true);
    expect(all.some(({ talks }) => talks.length > 0)).toBe(true);
  }, 600000);
});
