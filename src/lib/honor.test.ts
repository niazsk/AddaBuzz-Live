import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LEVEL_STEP_COINS,
  LEVEL_THRESHOLDS,
  calculateUserLevel,
  levelFloor,
  levelLadder,
  thresholdForLevel,
} from './honor';

// Level table from user_level_system_rules.md
// L1 0 | L2 10k | L3 25k | L4 60k | L5 100k | L6 600k | L7 1.8M | L8+ +2M
const CASES: Array<[number, number]> = [
  [0, 1],
  [1, 1],
  [9_999, 1],
  [10_000, 2],
  [10_001, 2],
  [24_999, 2],
  [25_000, 3],
  [59_999, 3],
  [60_000, 4],
  [99_999, 4],
  [100_000, 5],
  [599_999, 5],
  [600_000, 6],
  [1_799_999, 6],
  [1_800_000, 7],
  [3_799_999, 7],
  [3_800_000, 8],
  [5_800_000, 9],
  [7_800_000, 10],
  [9_800_000, 11],
];

test('calculateUserLevel maps gifted coins to the exact level table', () => {
  for (const [coins, expectedLevel] of CASES) {
    const info = calculateUserLevel(coins);
    assert.equal(info.currentLevel, expectedLevel, `${coins} coins`);
  }
});

test('boundary values land exactly on the spec levels', () => {
  assert.equal(calculateUserLevel(9_999).currentLevel, 1);
  assert.equal(calculateUserLevel(10_000).currentLevel, 2);
  assert.equal(calculateUserLevel(25_000).currentLevel, 3);
  assert.equal(calculateUserLevel(60_000).currentLevel, 4);
  assert.equal(calculateUserLevel(100_000).currentLevel, 5);
  assert.equal(calculateUserLevel(600_000).currentLevel, 6);
  assert.equal(calculateUserLevel(1_800_000).currentLevel, 7);
  assert.equal(calculateUserLevel(3_800_000).currentLevel, 8);
  assert.equal(calculateUserLevel(5_800_000).currentLevel, 9);
  assert.equal(calculateUserLevel(7_800_000).currentLevel, 10);
});

test('multi-level jumps land on the correct level in one step', () => {
  // Level 1 -> gift 100,000 in a single transaction => Level 5
  assert.equal(calculateUserLevel(100_000).currentLevel, 5);
  // Level 1 -> 1,800,000 => Level 7
  assert.equal(calculateUserLevel(1_800_000).currentLevel, 7);
});

test('negative, zero and null values default to Level 1', () => {
  assert.equal(calculateUserLevel(-500).currentLevel, 1);
  assert.equal(calculateUserLevel(0).currentLevel, 1);
  assert.equal(calculateUserLevel(Number.NaN).currentLevel, 1);
  assert.equal(calculateUserLevel(Number.POSITIVE_INFINITY).currentLevel, 1);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  assert.equal(calculateUserLevel(null as any).currentLevel, 1);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  assert.equal(calculateUserLevel(undefined as any).currentLevel, 1);
});

test('next level, coins needed and progress percentage follow the spec', () => {
  const start = calculateUserLevel(0);
  assert.equal(start.nextLevel, 2);
  assert.equal(start.coinsNeededForNextLevel, 10_000);
  assert.equal(start.progressPercentage, 0);

  const half = calculateUserLevel(5_000); // halfway of the 10k band
  assert.equal(half.progressPercentage, 50);

  const justUnder = calculateUserLevel(9_999);
  assert.equal(justUnder.nextLevel, 2);
  assert.equal(justUnder.coinsNeededForNextLevel, 1);

  const level8 = calculateUserLevel(3_800_000);
  assert.equal(level8.currentLevel, 8);
  assert.equal(level8.nextLevel, 9);
  assert.equal(level8.coinsNeededForNextLevel, 2_000_000);
  assert.equal(level8.progressPercentage, 0);

  const midDynamic = calculateUserLevel(4_800_000); // halfway to level 9
  assert.equal(midDynamic.progressPercentage, 50);
});

test('level 8+ progression uses the +2M formula', () => {
  assert.equal(LEVEL_STEP_COINS, 2_000_000);
  assert.equal(levelFloor(8), 3_800_000);
  assert.equal(levelFloor(9), 5_800_000);
  assert.equal(levelFloor(10), 7_800_000);
  assert.equal(thresholdForLevel(7), 1_800_000);
  assert.deepEqual(LEVEL_THRESHOLDS, [0, 10_000, 25_000, 60_000, 100_000, 600_000, 1_800_000]);
});

test('levelLadder lists consecutive levels with their coin floors', () => {
  const ladder = levelLadder(5, 2);
  assert.deepEqual(
    ladder.map((r) => r.level),
    [5, 6, 7, 8, 9]
  );
  assert.equal(ladder[0].minCoins, 100_000);
  assert.equal(ladder[2].minCoins, 1_800_000);
  assert.equal(ladder[4].minCoins, 5_800_000);
  // never fewer than 5 rungs, even near the bottom
  assert.equal(levelLadder(1).length, 5);
});