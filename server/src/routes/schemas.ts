import { z } from 'zod';

const petRaritySchema = z.enum(['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic']);
const itemRaritySchema = z.enum(['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'divine']);
const itemCategorySchema = z.enum(['ore', 'gemstone', 'drop', 'forged', 'gear', 'other']);
const recipeTypeSchema = z.enum(['forge', 'craft', 'none']);

export const createListSchema = z.object({
  name: z.string().trim().min(1, 'Listenname darf nicht leer sein.').max(120),
});

export const patchListSchema = z.object({
  name: z.string().trim().min(1, 'Listenname darf nicht leer sein.').max(120).optional(),
  active: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
});

export const duplicateListSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
});

export const addGoalSchema = z.object({
  itemId: z.string().trim().min(1, 'itemId fehlt.').max(128),
  quantity: z.coerce.number().finite().min(1).default(1),
  upgradeOnly: z.boolean().optional().default(false),
  targetRarity: z.union([petRaritySchema, z.string(), z.null()]).optional(),
  katFromRarity: z.union([petRaritySchema, z.string(), z.null()]).optional(),
});

export const patchGoalSchema = z.object({
  quantity: z.coerce.number().finite().min(1).optional(),
  upgradeOnly: z.boolean().optional(),
  targetRarity: z.union([petRaritySchema, z.string(), z.null()]).optional(),
  katFromRarity: z.union([petRaritySchema, z.string(), z.null()]).optional(),
  active: z.boolean().optional(),
  completed: z.boolean().optional(),
});

export const drillPresetSchema = z.object({
  drillItemId: z.string().trim().min(1, 'drillItemId fehlt.').max(128),
  upgradeOnly: z.boolean().optional().default(false),
});

const gemSlotConfigSchema = z.object({
  quality: z.enum(['none', 'fine', 'flawless', 'perfect']),
  count: z.coerce.number().int().min(0).max(40),
});

export const divanPresetSchema = z.object({
  pieces: z.object({
    helmet: z.boolean(),
    chestplate: z.boolean(),
    leggings: z.boolean(),
    boots: z.boolean(),
  }),
  chambers: z.coerce.number().int().min(0).max(20),
  gemstones: z.object({
    jade: gemSlotConfigSchema,
    amber: gemSlotConfigSchema,
    topaz: gemSlotConfigSchema,
  }),
});

export const inventoryUpdateSchema = z.object({
  quantityBase: z.coerce.number().finite().min(0, 'Ungültige Menge.'),
});

export const startForgeSlotSchema = z.object({
  itemId: z.string().trim().min(1, 'itemId fehlt.').max(128),
  quantity: z.coerce.number().finite().min(1).default(1),
  skipUpgradesFrom: z.boolean().optional(),
  elapsedSec: z.coerce.number().finite().min(0).optional().default(0),
});

export const markNotifiedSchema = z.object({
  slotIds: z.array(z.string()).default([]),
});

export const cancelForgeSlotSchema = z.object({
  refund: z.boolean().optional().default(true),
});

export const wikiImportSchema = z.object({
  urlOrTitle: z.string().trim().min(1, 'Bitte gib eine Wiki-URL oder einen Itemnamen ein.').max(500),
  listId: z.string().trim().nullable().optional(),
  quantity: z.coerce.number().finite().min(1).default(1),
});

export const skyblockSyncSchema = z
  .object({
    uuid: z.string().trim().max(64).optional(),
    username: z.string().trim().max(32).optional(),
    profileId: z.string().trim().max(64).optional(),
    profileName: z.string().trim().max(64).optional(),
    profileGameMode: z.string().trim().max(32).optional(),
    syncMode: z.enum(['replace', 'max']).optional(),
  })
  .default({});

export const updateRecipeSchema = z.object({
  recipeType: recipeTypeSchema.optional(),
  forgeTimeSec: z.coerce.number().finite().min(0).optional(),
  outputQty: z.coerce.number().finite().min(1).optional(),
  upgradesFrom: z.string().trim().nullable().optional(),
  ingredients: z
    .array(
      z.object({
        itemId: z.string().trim(),
        qty: z.coerce.number().finite(),
      })
    )
    .optional(),
});

export const patchSettingsSchema = z
  .object({
    quickForgeLevel: z.coerce.number().finite().min(0).max(20).optional(),
    moltenForgeActive: z.boolean().optional(),
    moltenForgeManualOverride: z.boolean().nullable().optional(),
    unlockedForgeSlots: z.coerce.number().finite().min(1).max(7).optional(),
    countFinishedPartsTowardRaw: z.boolean().optional(),
    wikiSyncInterval: z.enum(['weekly', 'daily', 'manual']).optional(),
    notificationsEnabled: z.boolean().optional(),
    notificationSound: z.boolean().optional(),
    notificationSoundPreset: z.enum(['chime', 'bell', 'anvil']).optional(),
    notificationSoundVolume: z.coerce.number().finite().min(0).max(100).optional(),
    minimizeToTrayOnClose: z.boolean().optional(),
    language: z.enum(['de', 'en']).optional(),
    skyblockUsername: z.string().max(64).optional(),
    skyblockUuid: z.string().max(64).optional(),
    skyblockProfileId: z.string().max(64).optional(),
    skyblockProfileName: z.string().max(64).optional(),
    skyblockProfileGameMode: z.string().max(32).optional(),
    skyblockSyncMode: z.enum(['replace', 'max']).optional(),
    skyblockAutoSync: z.boolean().optional(),
    skyblockAdaptiveAutoSync: z.boolean().optional(),
    onboardingCompleted: z.boolean().optional(),
  })
  .strict();

const backupItemSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  wikiTitle: z.string(),
  wikiUrl: z.string(),
  category: itemCategorySchema,
  rarity: itemRaritySchema,
  compressionFamily: z.string().nullable(),
  compressionTier: z.string().nullable(),
  baseUnits: z.number(),
  iconFile: z.string().nullable(),
  updatedAt: z.number(),
});

const backupRecipeSchema = z.object({
  itemId: z.string().min(1),
  recipeType: recipeTypeSchema,
  forgeTimeSec: z.number(),
  outputQty: z.number(),
  upgradesFrom: z.string().nullable(),
  hotmReq: z.number().nullable(),
  ingredients: z.array(z.object({ itemId: z.string(), qty: z.number() })),
  source: z.enum(['seed', 'wiki', 'manual']),
  isManualOverride: z.boolean(),
  updatedAt: z.number(),
});

export const backupImportSchema = z.object({
  version: z.number().optional(),
  exportedAt: z.number().optional(),
  lists: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      active: z.boolean(),
      sortOrder: z.number().optional(),
      createdAt: z.number().optional(),
    })
  ),
  goals: z.array(
    z.object({
      id: z.string().min(1),
      listId: z.string().min(1),
      itemId: z.string().min(1),
      quantity: z.number().min(1),
      upgradeOnly: z.boolean().optional(),
      targetRarity: z.union([petRaritySchema, z.null()]).optional(),
      katFromRarity: z.union([petRaritySchema, z.null()]).optional(),
      active: z.boolean().optional(),
      completed: z.boolean().optional(),
      completedAt: z.number().nullable().optional(),
      sortOrder: z.number().optional(),
    })
  ),
  inventoryPool: z.record(z.string(), z.number()),
  activeForgeSlots: z
    .array(
      z.object({
        id: z.string().min(1),
        slotNumber: z.number().int().min(1).max(7),
        itemId: z.string().min(1),
        quantity: z.number().min(1),
        startedAt: z.number(),
        endsAt: z.number(),
        baseDurationSec: z.number(),
        effectiveDurationSec: z.number(),
        quickForgeLevel: z.number(),
        notified: z.boolean().optional(),
      })
    )
    .optional(),
  settings: patchSettingsSchema.partial().passthrough().optional(),
  manualRecipes: z.array(backupRecipeSchema).optional(),
  customItems: z.array(backupItemSchema).optional(),
});

export const createMaterialAlertSchema = z.object({
  itemId: z.string().trim().min(1),
  targetQty: z.number().finite().positive(),
  mode: z.enum(['total', 'delta']).default('total'),
});

export const markMaterialAlertsNotifiedSchema = z.object({
  alertIds: z.array(z.string().trim().min(1)).max(100),
});
