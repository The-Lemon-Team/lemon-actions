import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePathPoints,
  computeLevelFromXp,
  normalizeAchievementRarity,
  normalizeCraftBonusPct,
  suggestGuildRankFromLevel,
  xpForNextLevel,
} from '../dist/index.js';

test('normalizeAchievementRarity unifies MYTHIC into LEGENDARY', () => {
  assert.equal(normalizeAchievementRarity('MYTHIC'), 'LEGENDARY');
  assert.equal(normalizeAchievementRarity('epic'), 'EPIC');
  assert.equal(normalizeAchievementRarity('unknown'), 'COMMON');
});

test('normalizeCraftBonusPct snaps to discrete capped presets 0/10/20/30', () => {
  assert.equal(normalizeCraftBonusPct(0), 0);
  assert.equal(normalizeCraftBonusPct(15), 10);
  assert.equal(normalizeCraftBonusPct(25), 20);
  assert.equal(normalizeCraftBonusPct(999), 30);
  assert.equal(normalizeCraftBonusPct(-20), 0);
});

test('computeLevelFromXp follows quadratic curve and guild rank hints', () => {
  assert.equal(xpForNextLevel(1), 100);
  assert.equal(xpForNextLevel(2), 150);

  const lv1 = computeLevelFromXp(0);
  assert.equal(lv1.level, 1);
  assert.equal(lv1.nextLevelXp, 100);
  assert.equal(lv1.progressPct, 0);

  const lv2 = computeLevelFromXp(100);
  assert.equal(lv2.level, 2);
  assert.equal(lv2.currentLevelXp, 0);
  assert.equal(lv2.nextLevelXp, 150);

  const lv5 = computeLevelFromXp(850);
  assert.ok(lv5.level >= 5);
  assert.equal(suggestGuildRankFromLevel(lv5.level), 'ADEPT');
  assert.equal(suggestGuildRankFromLevel(10), 'VETERAN');
  assert.equal(suggestGuildRankFromLevel(20), 'MASTER');
});

test('calculatePathPoints computes AP + deliverables + craft bonus + role multiplier with anti-spam caps', () => {
  const result = calculatePathPoints({
    apReward: 1000,
    deliverables: [
      { kind: 'PORTFOLIO_CASE', refId: 'pf-1', title: 'Island Notifications', skillIds: ['ui-controls'] },
      { kind: 'ASSET', refId: 'asset-1', skillIds: ['ui-controls'] },
      { kind: 'ASSET', refId: 'asset-2' },
      { kind: 'ASSET', refId: 'asset-3' },
      { kind: 'ASSET', refId: 'asset-4' }, // 4th ASSET should be capped to 0
    ],
    craftBonusPct: 20,
    craftBonusReason: 'Переиспользуемый островной контрол',
    role: 'LEAD',
  });

  assert.equal(result.baseFromAp, 100);
  assert.equal(result.baseFromContent[4].points, 0);
  // 35 + 15*3 = 80 raw content, cap = max(120, 75) = 120 -> 80 counted
  assert.equal(result.cappedContentPoints, 80);
  assert.equal(result.craftBonusPct, 20);
  // (100 + 80) * 1.2 = 216
  assert.equal(result.totalPP, 216);

  const reviewer = calculatePathPoints({
    apReward: 1000,
    role: 'REVIEWER',
  });
  assert.equal(reviewer.totalPP, 25);
});
