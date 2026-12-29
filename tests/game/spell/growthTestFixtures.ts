import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type IItemData,
  type ISpellData,
  type SaveDataV1,
  SpellCategory,
  type SpellSubUpgradeKey,
} from '../../../game/assets/scripts/data/GameTypes';
import { createInitialSaveData } from '../../../game/assets/scripts/logic/shared/SaveLogic';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SPELLS_JSON_PATH = path.resolve(HERE, '../../../game/assets/resources/data/spells.json');

export const ALL_SUB_KEYS: readonly SpellSubUpgradeKey[] = [
  'damage',
  'cooldown',
  'range',
  'duration',
  'projectileCount',
  'chainCount',
  'procChance',
  'effectPower',
];

/** 실제 게임 데이터 `spells.json`을 직접 로드해 정본 16종과 런타임 데이터를 단일 진실로 검증한다. */
export const MVP_SPELLS: readonly ISpellData[] = JSON.parse(
  fs.readFileSync(SPELLS_JSON_PATH, 'utf8'),
) as ISpellData[];

export const EXPECTED_ALLOWED_SUBS: Record<string, readonly SpellSubUpgradeKey[]> = {
  fire_bolt: ['damage', 'cooldown', 'projectileCount'],
  ice_missile: ['damage', 'cooldown', 'projectileCount', 'duration'],
  spark: ['damage', 'cooldown', 'projectileCount', 'duration'],
  double_cast: ['procChance'],
  flame_ring: ['damage', 'cooldown', 'projectileCount', 'duration'],
  ice_lance: ['damage', 'cooldown', 'projectileCount'],
  ball_lightning: ['damage', 'cooldown', 'range', 'duration'],
  mana_shield: ['effectPower', 'duration'],
  fireball: ['damage', 'cooldown', 'projectileCount', 'range'],
  frost_nova: ['damage', 'cooldown', 'range', 'duration'],
  lightning_bolt: ['damage', 'cooldown', 'range'],
  arcane_mark: ['effectPower'],
  flame_pillar: ['damage', 'cooldown', 'projectileCount', 'range'],
  frost_field: ['damage', 'cooldown', 'range', 'duration'],
  chain_lightning: ['damage', 'cooldown', 'chainCount', 'range'],
  sages_eye: ['procChance', 'effectPower'],
};

export const SPELL_CATALOG: Record<string, ISpellData> = Object.fromEntries(
  MVP_SPELLS.map((s) => [s.id, s]),
);

export const ITEM_CATALOG: Record<string, IItemData> = {
  oak_staff: {
    id: 'oak_staff',
    nameKey: 'item.oak_staff.name',
    descKey: 'item.oak_staff.desc',
    itemKind: 'equipment',
    gearSlot: 'staff',
    sellSp: 500,
    effects: [{ stat: 'damageBonus', value: 0.05 }],
  },
  mana_cloth_robe: {
    id: 'mana_cloth_robe',
    nameKey: 'item.mana_cloth_robe.name',
    descKey: 'item.mana_cloth_robe.desc',
    itemKind: 'equipment',
    gearSlot: 'armor',
    sellSp: 500,
    effects: [
      { stat: 'maxHpBonus', value: 30 },
      { stat: 'defenseBonus', value: 2 },
    ],
  },
  inactive_helmet: {
    id: 'inactive_helmet',
    nameKey: 'item.inactive_helmet.name',
    descKey: 'item.inactive_helmet.desc',
    itemKind: 'equipment',
    gearSlot: 'helmet',
    sellSp: 500,
    effects: [{ stat: 'maxHpBonus', value: 999 }],
  },
  yeouiju: {
    id: 'yeouiju',
    nameKey: 'item.yeouiju.name',
    descKey: 'item.yeouiju.desc',
    itemKind: 'relic',
    relicOrigin: 'monster',
    zoneId: 1,
    sellSp: 1000,
    effects: [
      { stat: 'damageBonus', value: 0.08 },
      { stat: 'castSpeedBonus', value: 0.03 },
      { stat: 'spGainBonus', value: 0.05 },
    ],
  },
  gold_crown: {
    id: 'gold_crown',
    nameKey: 'item.gold_crown.name',
    descKey: 'item.gold_crown.desc',
    itemKind: 'relic',
    relicOrigin: 'region',
    zoneId: 1,
    sellSp: 1000,
    effects: [
      { stat: 'spGainBonus', value: 0.1 },
      { stat: 'maxHpBonus', value: 20 },
      { stat: 'damageBonus', value: 0.5, condition: { spellCategory: SpellCategory.Fire } },
    ],
  },
  book_flame_pillar: {
    id: 'book_flame_pillar',
    nameKey: 'item.book_flame_pillar.name',
    descKey: 'item.book_flame_pillar.desc',
    itemKind: 'spell_book',
    sellSp: 1200,
    unlocksSpellId: 'flame_pillar',
  },
};

export function makeSave(overrides: Partial<SaveDataV1> = {}): SaveDataV1 {
  const base = createInitialSaveData();
  return { ...base, ...overrides };
}
