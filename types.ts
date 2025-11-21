export enum ApplianceType {
  OVEN = 'Oven',
  STOVETOP = 'Stovetop',
  GRILL = 'Grill',
  SMOKER = 'Smoker',
  SLOW_COOKER = 'Slow Cooker',
  AIR_FRYER = 'Air Fryer',
  MICROWAVE = 'Microwave',
  COUNTERTOP = 'Countertop (Prep)'
}

export interface Ingredient {
  name: string;
  amount: string;
  unit: string;
  notes?: string;
}

export interface Recipe {
  id: string;
  title: string;
  servings: number;
  ingredients: Ingredient[];
  prepInstructions: string[];
  cookInstructions: string[];
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  ovenTempF?: number;
  equipmentNeeded: string[];
  makeAheadTips: string;
  source?: string;
  // New fields for fancy menu generation
  menuDescription?: string; 
  category?: string; // 'Appetizer', 'Main', 'Side', 'Dessert', 'Drink', 'Condiment', 'Other'
  isMenuItem?: boolean; // false for components like stock/brine
}

export interface ScheduleItem {
  id: string;
  recipeId: string;
  taskName: string;
  startTimeOffsetMinutes: number; // Minutes relative to meal time (negative is before)
  durationMinutes: number;
  appliance: ApplianceType;
  applianceLabel?: string; // Specific instance (e.g., "Oven 1")
  isPrep: boolean;
  notes: string;
  dayOffset: number; // 0 = Thanksgiving, -1 = Wednesday, etc.
}

export interface ShoppingItem {
  name: string;
  amount: string;
  unit: string;
  section: string;
  usedInRecipes: string[]; // recipe titles
}

export interface AppSettings {
  thanksgivingDate: Date;
  dinnerTime: string; // "16:00"
  appliances: {
    [key in ApplianceType]?: number;
  };
  useCalendarDates: boolean;
}