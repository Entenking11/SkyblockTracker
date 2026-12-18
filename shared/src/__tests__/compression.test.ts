import { describe, expect, it } from 'vitest';
import {
  convertBaseToTier,
  convertTierToBase,
  formatQuantityDe,
  parseSmartQuantityInput,
  pickBestReadableTier,
  resolveRawPoolKey,
} from '../compression.js';

describe('compression & quantity conversion', () => {
  it('maps compressed ore and gemstone tiers to base pool units', () => {
    expect(resolveRawPoolKey('enchanted_titanium')).toEqual({
      baseItemId: 'titanium',
      multiplier: 160,
    });
    expect(resolveRawPoolKey('enchanted_diamond_block')).toEqual({
      baseItemId: 'diamond',
      multiplier: 25600,
    });
    expect(resolveRawPoolKey('fine_jade_gemstone')).toEqual({
      baseItemId: 'rough_jade_gemstone',
      multiplier: 6400,
    });
    expect(resolveRawPoolKey('flawless_ruby_gemstone')).toEqual({
      baseItemId: 'rough_ruby_gemstone',
      multiplier: 512000,
    });
    // Forged parts stay distinct pool items
    expect(resolveRawPoolKey('refined_titanium')).toEqual({
      baseItemId: 'refined_titanium',
      multiplier: 1,
    });
  });

  it('picks the best readable compression tier automatically', () => {
    expect(pickBestReadableTier('titanium', 25600, 0)?.id).toBe('enchanted');
    expect(pickBestReadableTier('titanium', 80, 0)?.id).toBe('base');
    expect(pickBestReadableTier('diamond', 51200, 0)?.id).toBe('block');
    expect(pickBestReadableTier('jade', 64000, 0)?.id).toBe('fine');
    expect(pickBestReadableTier('ruby', 512000, 0)?.id).toBe('flawless');
  });

  it('converts between base units and tiers accurately', () => {
    expect(convertTierToBase(16, 160)).toBe(2560);
    expect(convertBaseToTier(2560, 160)).toBe(16);
    expect(formatQuantityDe(25600)).toBe('25.600');
    expect(formatQuantityDe(1.5)).toBe('1,5');
  });

  it('parses +add, -subtract, =set and German comma inputs safely', () => {
    // Base = 1600 (10 Enchanted Titanium at 160/unit)
    expect(parseSmartQuantityInput('+32', 1600, 160, 'add')).toMatchObject({
      valid: true,
      newBaseQuantity: 1600 + 32 * 160,
      mode: 'add',
    });

    // Bare number in add mode adds directly
    expect(parseSmartQuantityInput('5', 1600, 160, 'add')).toMatchObject({
      valid: true,
      newBaseQuantity: 1600 + 5 * 160,
      mode: 'add',
    });

    // Subtract clamps at 0
    expect(parseSmartQuantityInput('-50', 1600, 160, 'add')).toMatchObject({
      valid: true,
      newBaseQuantity: 0,
      mode: 'subtract',
    });

    // = sets total in current tier
    expect(parseSmartQuantityInput('=2,5', 1600, 160, 'add')).toMatchObject({
      valid: true,
      newBaseQuantity: 400,
      mode: 'set',
    });

    // k and m suffixes (used for powder & large counts)
    expect(parseSmartQuantityInput('4m', 0, 1, 'set')).toMatchObject({
      valid: true,
      newBaseQuantity: 4_000_000,
      mode: 'set',
    });
    expect(parseSmartQuantityInput('+250k', 1_000_000, 1, 'add')).toMatchObject({
      valid: true,
      newBaseQuantity: 1_250_000,
      mode: 'add',
    });
    expect(parseSmartQuantityInput('1,5M', 0, 1, 'set')).toMatchObject({
      valid: true,
      newBaseQuantity: 1_500_000,
      mode: 'set',
    });
  });
});
