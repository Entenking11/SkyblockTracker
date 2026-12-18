export type ItemCategory = 'ore' | 'gemstone' | 'drop' | 'forged' | 'gear' | 'other';

export type StorageCategory =
  | 'ores'
  | 'gemstones'
  | 'forge_items'
  | 'drills'
  | 'drill_parts'
  | 'pets'
  | 'misc';

export type ItemRarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic'
  | 'divine';

export type RecipeType = 'forge' | 'craft' | 'none';
export type RecipeSource = 'seed' | 'wiki' | 'manual';

export interface ItemDefinition {
  id: string;
  name: string;
  wikiTitle: string;
  wikiUrl: string;
  category: ItemCategory;
  rarity: ItemRarity;
  compressionFamily: string | null;
  compressionTier: string | null;
  baseUnits: number;
  iconFile: string | null;
  updatedAt: number;
}

export interface RecipeIngredient {
  itemId: string;
  qty: number;
}

export interface RecipeDefinition {
  itemId: string;
  recipeType: RecipeType;
  forgeTimeSec: number;
  outputQty: number;
  upgradesFrom: string | null;
  hotmReq: number | null;
  ingredients: RecipeIngredient[];
  source: RecipeSource;
  isManualOverride: boolean;
  updatedAt: number;
}

export interface CompressionTier {
  id: string;
  label: string;
  shortLabel: string;
  itemId: string;
  baseUnits: number;
  isForgedEquivalent?: boolean;
}

export interface CompressionFamily {
  id: string;
  baseItemId: string;
  displayName: string;
  category: 'ore' | 'gemstone';
  tiers: CompressionTier[];
}

export interface GoalList {
  id: string;
  name: string;
  active: boolean;
  sortOrder: number;
  createdAt: number;
}

export type PetRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

export interface GoalItem {
  id: string;
  listId: string;
  itemId: string;
  quantity: number;
  upgradeOnly: boolean;
  targetRarity?: PetRarity | null;
  katFromRarity?: PetRarity | null;
  active?: boolean;
  completed: boolean;
  completedAt: number | null;
  sortOrder: number;
}

export interface ActiveForgeSlot {
  id: string;
  slotNumber: number;
  itemId: string;
  quantity: number;
  startedAt: number;
  endsAt: number;
  baseDurationSec: number;
  effectiveDurationSec: number;
  quickForgeLevel: number;
  notified: boolean;
}

export type WikiSyncInterval = 'weekly' | 'daily' | 'manual';
export type AppLanguage = 'de' | 'en';
export type NotificationSoundPreset = 'chime' | 'bell' | 'anvil';
export type ProfileSyncMode = 'replace' | 'max';

export interface SkyBlockProfileSummary {
  profileId: string;
  profileName: string;
  gameMode: string | null;
  selected: boolean;
}

export interface ProfileSyncStatus {
  lastProfileSyncAt: number | null;
  lastProfileSyncStatus: 'idle' | 'running' | 'ok' | 'error';
  lastProfileSyncMessage: string | null;
  inventoryApiEnabled: boolean | null;
  syncedItemsCount: number;
  syncedForgeSlotsCount: number;
  syncedQuickForgeLevel: number | null;
  autoSyncMode?: 'off' | 'active_1m' | 'standby_5m';
  minecraftRunning?: boolean | null;
  nextAutoSyncAt?: number | null;
  /** When Hypixel produced the data we last saw (ms). Older than lastProfileSyncAt because the API lags. */
  dataUpdatedAt?: number | null;
  /** Set with lastProfileSyncStatus 'error' so the UI can tell a rate limit from a real failure. */
  lastErrorKind?: 'rate_limit' | 'other' | null;
}

export interface AppSettings {
  quickForgeLevel: number; // 0..20
  moltenForgeActive: boolean; // Mayor Cole -25% additive forge time reduction
  moltenForgeManualOverride?: boolean | null; // null = follow auto-detected Mayor Cole status
  unlockedForgeSlots: number; // 1..7
  countFinishedPartsTowardRaw: boolean;
  wikiSyncInterval: WikiSyncInterval;
  notificationsEnabled: boolean;
  notificationSound: boolean;
  notificationSoundPreset: NotificationSoundPreset;
  notificationSoundVolume: number; // 0..100
  minimizeToTrayOnClose: boolean;
  language: AppLanguage;
  skyblockUsername: string;
  skyblockUuid: string;
  skyblockProfileId: string;
  skyblockProfileName: string;
  skyblockProfileGameMode: string;
  skyblockSyncMode: ProfileSyncMode;
  skyblockAutoSync: boolean;
  skyblockAdaptiveAutoSync: boolean;
  onboardingCompleted: boolean;
}

export interface SyncStatus {
  lastWikiSyncAt: number | null;
  lastWikiSyncStatus: 'idle' | 'running' | 'ok' | 'error';
  lastWikiSyncMessage: string | null;
}

export interface ItemUsageRef {
  listId: string;
  goalId: string;
  goalItemId: string;
  goalItemName: string;
  quantity: number;
}

export interface RawMaterialNeed {
  itemId: string;
  item: ItemDefinition;
  category: ItemCategory;
  requiredBase: number;
  rawOwnedBase: number;
  creditedFromPartsBase: number;
  effectiveOwnedBase: number;
  missingBase: number;
  progressPct: number;
  compressionFamily: CompressionFamily | null;
  preferredTierId: string | null;
  usedBy: ItemUsageRef[];
}

export interface MissingIngredientSummary {
  itemId: string;
  name: string;
  required: number;
  available: number;
  missing: number;
  isBasePoolMaterial: boolean;
}

export interface ForgeStepNeed {
  itemId: string;
  item: ItemDefinition;
  recipe: RecipeDefinition;
  required: number;
  owned: number;
  inForge: number;
  remainingToForge: number;
  effectiveDurationSec: number;
  canForgeNowCount: number;
  directIngredients: MissingIngredientSummary[];
  missingDirectIngredients: MissingIngredientSummary[];
  criticalPathSec: number;
  downstreamDepth: number;
  topoDepth: number;
  usedBy: ItemUsageRef[];
}

export interface ForgeRecommendation {
  itemId: string;
  name: string;
  rarity: ItemRarity;
  canForgeNowCount: number;
  remainingToForge: number;
  effectiveDurationSec: number;
  criticalPathSec: number;
  downstreamDepth: number;
  reason: string;
}

export interface CalculationKPIs {
  activeGoalsCount: number;
  overallProgressPct: number;
  totalRawCategories: number;
  openRawCategories: number;
  totalForgeUnitsRequired: number;
  totalForgeUnitsRemaining: number;
  totalSequentialRemainingSec: number;
  realisticMinRemainingSec: number;
  criticalPathSec: number;
  activeSlotsCount: number;
  unlockedSlotsCount: number;
  nextFinishingSlotAt: number | null;
}

export interface CalculationResult {
  rawMaterials: RawMaterialNeed[];
  forgeSteps: ForgeStepNeed[];
  recommendations: ForgeRecommendation[];
  kpis: CalculationKPIs;
}

export interface CompletionDeduction {
  itemId: string;
  name: string;
  amount: number;
  available: number;
  shortfall: number;
  kind: 'forged_part' | 'raw_material';
}

export interface CompletionPreview {
  goalId: string;
  itemId: string;
  itemName: string;
  quantity: number;
  upgradeOnly: boolean;
  deductions: CompletionDeduction[];
  canFullyCover: boolean;
}

export interface PowderStat {
  available: number;
  total: number;
}

export interface MiningProfileStats {
  hotmLevel: number | null;
  potmLevel: number | null;
  mithrilPowder: PowderStat | null;
  gemstonePowder: PowderStat | null;
  glacitePowder: PowderStat | null;
  /** HotM perk levels by API node id (e.g. mining_speed: 44). */
  perkLevels?: Record<string, number> | null;
}

export interface MayorStatus {
  mayorName: string | null;
  ministerName: string | null;
  moltenForgeDetected: boolean;
  source: 'mayor' | 'minister' | 'jerry' | 'none';
  checkedAt: number | null;
}

export type DrillPartSlot = 'fuel_tank' | 'engine' | 'upgrade_module';

export interface InstalledDrillPart {
  slot: DrillPartSlot;
  skyblockId: string;
  trackerItemId: string | null;
  name: string;
  rarity: ItemRarity;
}

export interface SyncedDrill {
  uuid: string | null;
  skyblockId: string;
  trackerItemId: string | null;
  name: string;
  baseName: string;
  rarity: ItemRarity;
  reforge: string | null;
  recombobulated: boolean;
  stars: number;
  powderCoated: boolean;
  enchantments: Array<{ name: string; level: number; ultimate: boolean }>;
  gemstones: WardrobeGemstoneSlot[];
  parts: {
    fuelTank: InstalledDrillPart | null;
    engine: InstalledDrillPart | null;
    upgradeModule: InstalledDrillPart | null;
  };
}

export interface CoopMemberPet {
  itemId: string;
  rarity: PetRarity;
  level: number | null;
}

export interface CoopMemberSnapshot {
  uuid: string;
  username: string;
  inventoryApiEnabled: boolean;
  quickForgeLevel: number | null;
  maxForgeSlots?: number;
  miningProfile?: MiningProfileStats | null;
  activeForgeSlots: ActiveForgeSlot[];
  pets: CoopMemberPet[];
  inventoryPool: Record<string, number>;
  syncedAt: number;
}

export type ArmorSlotType = 'helmet' | 'chestplate' | 'leggings' | 'boots';

export interface WardrobeGemstoneSlot {
  gemType: string;
  quality: string;
}

export interface WardrobeArmorPiece {
  slot: ArmorSlotType;
  skyblockId: string;
  trackerItemId: string | null;
  name: string;
  baseName: string;
  rarity: ItemRarity;
  reforge: string | null;
  recombobulated: boolean;
  stars: number;
  enchantments: Array<{ name: string; level: number; ultimate: boolean }>;
  gemstones: WardrobeGemstoneSlot[];
}

export interface WardrobeSet {
  slotNumber: number;
  equipped: boolean;
  pieces: Partial<Record<ArmorSlotType, WardrobeArmorPiece>>;
}

export type MaterialAlertMode = 'total' | 'delta';

export interface MaterialAlert {
  id: string;
  itemId: string;
  targetQty: number;
  mode: MaterialAlertMode;
  baselineQty: number;
  createdAt: number;
  notified: boolean;
}

export interface TrackerStatePayload {
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
  lists: GoalList[];
  goals: GoalItem[];
  inventoryPool: Record<string, number>;
  /** Last synced split of each compressed pool entry by concrete item (e.g. diamond / enchanted diamond / block). */
  poolBreakdown?: Record<string, Record<string, number>>;
  activeForgeSlots: ActiveForgeSlot[];
  materialAlerts?: MaterialAlert[];
  coopMembers: CoopMemberSnapshot[];
  wardrobeSets: WardrobeSet[];
  syncedDrills?: SyncedDrill[];
  miningProfile?: MiningProfileStats | null;
  mayorStatus?: MayorStatus;
  settings: AppSettings;
  syncStatus: SyncStatus;
  profileSyncStatus: ProfileSyncStatus;
  /** Last 30 days, oldest first. */
  history?: import('./history.js').DailySnapshot[];
}

export interface BackupPayload {
  version: number;
  exportedAt: number;
  lists: GoalList[];
  goals: GoalItem[];
  inventoryPool: Record<string, number>;
  activeForgeSlots: ActiveForgeSlot[];
  settings: AppSettings;
  manualRecipes?: RecipeDefinition[];
  customItems?: ItemDefinition[];
}

export type GemstoneType = 'jade' | 'amber' | 'topaz' | 'ruby' | 'sapphire' | 'amethyst';
export type GemstoneQuality = 'none' | 'fine' | 'flawless' | 'perfect';

export interface DivanArmorPresetConfig {
  pieces: {
    helmet: boolean;
    chestplate: boolean;
    leggings: boolean;
    boots: boolean;
  };
  chambers: number; // 0..20
  gemstones: {
    jade: { quality: GemstoneQuality; count: number };
    amber: { quality: GemstoneQuality; count: number };
    topaz: { quality: GemstoneQuality; count: number };
  };
}
