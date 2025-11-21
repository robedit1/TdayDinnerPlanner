import { GoogleGenAI, Type } from "@google/genai";
import { Recipe, ScheduleItem, ShoppingItem, AppSettings, ApplianceType } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const MODEL_FAST = 'gemini-2.5-flash';
const MODEL_REASONING = 'gemini-3-pro-preview'; // Using Pro for complex schedule logic

// --- Recipe Parsing ---

export const parseRecipeFromText = async (text: string, turkeyWeight?: string): Promise<Recipe> => {
  const turkeyContext = turkeyWeight 
    ? `CRITICAL CONTEXT: The user is cooking a ${turkeyWeight} lb turkey. You MUST calculate 'cookTimeMinutes' specifically for a ${turkeyWeight} lb bird based on the instructions provided. Do not use generic ranges.` 
    : "";

  const prompt = `
    Extract the recipe details from the following text. 
    ${turkeyContext}

    CRITICAL PLANNING ANALYSIS:
    Analyze the text for ANY opportunity to prepare this dish (or parts of it) 1-3 days in advance.
    - Can it be refrigerated overnight? (e.g. Casseroles, Stuffing)
    - Is it a dessert or pie? (Should almost always be made day before)
    - Does flavor improve with time? (e.g. Soups, Stews, Cranberry Sauce)
    - Can ingredients be chopped in advance?
    
    MENU DETAILS:
    - Generate a 'menuDescription': A short, elegant, restaurant-style description of the dish (max 10 words). e.g. "Herb-roasted with savory pan gravy".
    - Generate a 'category': One of ['Appetizer', 'Main', 'Side', 'Dessert', 'Drink', 'Condiment', 'Other'].
    - Generate 'isMenuItem': Boolean. Set to FALSE if this is a sub-component (like stock, brine, spice mix) that wouldn't appear on a restaurant menu. Set to TRUE for actual dishes.

    Populate 'makeAheadTips' with specific instructions like: "Make entire dish on Wednesday and reheat" or "Assemble day before, bake day of".
    
    Return JSON.
    
    Text: ${text.substring(0, 15000)}
  `;

  const response = await ai.models.generateContent({
    model: MODEL_FAST,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          servings: { type: Type.NUMBER },
          ingredients: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                amount: { type: Type.STRING },
                unit: { type: Type.STRING },
                notes: { type: Type.STRING }
              }
            }
          },
          prepInstructions: { type: Type.ARRAY, items: { type: Type.STRING } },
          cookInstructions: { type: Type.ARRAY, items: { type: Type.STRING } },
          prepTimeMinutes: { type: Type.NUMBER },
          cookTimeMinutes: { type: Type.NUMBER },
          ovenTempF: { type: Type.NUMBER, nullable: true },
          equipmentNeeded: { type: Type.ARRAY, items: { type: Type.STRING } },
          makeAheadTips: { type: Type.STRING, description: "Specific strategy for making this 1-3 days ahead." },
          menuDescription: { type: Type.STRING, description: "Short elegant description for a menu card" },
          category: { type: Type.STRING },
          isMenuItem: { type: Type.BOOLEAN }
        },
        required: ["title", "ingredients", "prepInstructions", "makeAheadTips"]
      }
    }
  });

  if (!response.text) throw new Error("Failed to parse recipe");
  const data = JSON.parse(response.text);
  return { ...data, id: crypto.randomUUID() };
};

export const findRecipeFromUrl = async (url: string, turkeyWeight?: string): Promise<Recipe> => {
  // Since we can't browse arbitrary URLs directly reliably without search grounding,
  // we use the search tool to find the recipe details.
  
  const turkeyContext = turkeyWeight 
    ? `CRITICAL CONTEXT: The user is cooking a ${turkeyWeight} lb turkey. You MUST calculate 'cookTimeMinutes' specifically for a ${turkeyWeight} lb bird based on the recipe's method.` 
    : "";

  const prompt = `
    Find the recipe details for the recipe located at this URL: ${url}. 
    Return the structured recipe data in valid JSON format.
    Do not include markdown formatting (like \`\`\`json). Only return the JSON object.

    ${turkeyContext}

    CRITICAL: In the "makeAheadTips" field, you MUST analyze if this dish can be made 1-3 days in advance. 
    (e.g. "Make pie on Wednesday", "Assemble casserole Tuesday", "Make cranberry sauce 3 days ahead").

    MENU DETAILS:
    - Generate a 'menuDescription': A short, elegant, restaurant-style description of the dish (max 10 words).
    - Generate a 'category': One of ['Appetizer', 'Main', 'Side', 'Dessert', 'Drink', 'Condiment', 'Other'].
    - Generate 'isMenuItem': Boolean. Set to FALSE if this is a sub-component (like stock, brine, spice mix).

    The JSON object must have this structure:
    {
      "title": "string",
      "servings": number,
      "ingredients": [
        { "name": "string", "amount": "string", "unit": "string", "notes": "string" }
      ],
      "prepInstructions": ["string"],
      "cookInstructions": ["string"],
      "prepTimeMinutes": number,
      "cookTimeMinutes": number,
      "ovenTempF": number or null,
      "equipmentNeeded": ["string"],
      "makeAheadTips": "string",
      "menuDescription": "string",
      "category": "string",
      "isMenuItem": boolean
    }
  `;
  
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }]
    }
  });

  if (!response.text) throw new Error("Failed to find recipe");
  
  let jsonStr = response.text.trim();
  
  // Robust JSON extraction to handle potential conversational prefixes/suffixes
  const startIndex = jsonStr.indexOf('{');
  const endIndex = jsonStr.lastIndexOf('}');
  
  if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
    jsonStr = jsonStr.substring(startIndex, endIndex + 1);
  } else {
    // If no JSON structure found, throw with a snippet of the text for debugging
    throw new Error(`AI did not return valid JSON. Received: ${jsonStr.substring(0, 100)}...`);
  }

  try {
    const data = JSON.parse(jsonStr);
    return { ...data, id: crypto.randomUUID(), source: url };
  } catch (e) {
    console.error("JSON Parse Error", e);
    console.error("String attempting to parse:", jsonStr);
    throw new Error("The AI found the recipe but failed to return valid JSON data.");
  }
};

// --- Schedule Generation ---

export const generateSchedule = async (recipes: Recipe[], settings: AppSettings): Promise<ScheduleItem[]> => {
  const appliancesStr = Object.entries(settings.appliances)
    .filter(([_, count]) => count && count > 0)
    .map(([type, count]) => `${count}x ${type}`)
    .join(", ");

  const recipesStr = JSON.stringify(recipes.map(r => ({
    id: r.id,
    title: r.title,
    prepTime: r.prepTimeMinutes,
    cookTime: r.cookTimeMinutes,
    ovenTemp: r.ovenTempF,
    makeAhead: r.makeAheadTips
  })));

  const prompt = `
    Create a detailed cooking schedule for Thanksgiving Dinner.
    Dinner Time: ${settings.dinnerTime}.
    Available Appliances: ${appliancesStr}.
    
    Recipes: ${recipesStr}

    STRATEGY: MINIMIZE WORK ON THANKSGIVING DAY (Day 0).
    
    1. AGGRESSIVE PRE-PREP STRATEGY (Days -3 to -1):
       - DESSERTS/PIES: Schedule baking/finishing for Day -1 (Wednesday) or Day -2. 
         * NOTE: If a dessert can be stored at room temperature (e.g., fruit pies, cookies), explicitly note this in the 'notes' field (e.g. "Store at room temp").
         * If it needs refrigeration (e.g., cream pies), note "Refrigerate".
       - CASSEROLES (Stuffing, Sweet Potato, etc): Schedule "Assembly" for Day -1. Schedule "Bake/Reheat" for Day 0.
       - COLD SIDES (Cranberry Sauce, Dips): Schedule make-ahead for Day -2 or -1.
       - SOUPS/GRAVY BASE: Schedule for Day -1.
       - INGREDIENTS: Schedule a "Prep Ingredients" block on Day -1 to chop all vegetables for Day 0 dishes.
    
    2. THANKSGIVING DAY (Day 0) is RESERVED for:
       - Roasting the Turkey (include Resting time).
       - Cooking fresh items that spoil if made early (e.g. dressed salads, mashed potatoes if preferred fresh).
       - Reheating the pre-made casseroles/sides.
       - Making Pan Gravy.
    
    3. OPTIMIZATION:
       - Work backwards from Dinner Time (Offset 0).
       - Ensure oven capacity is not exceeded on Day 0.
       - If multiple appliances of the same type are available (e.g. "2x Oven"), specify which one in 'applianceLabel' (e.g. "Oven 1", "Oven 2").
    
    Return a JSON array of schedule items.
    startTimeOffsetMinutes is relative to Dinner Time. e.g. -30 means 30 mins before dinner.
    dayOffset: 0 is Thanksgiving, -1 is Wednesday, etc.
  `;

  const response = await ai.models.generateContent({
    model: MODEL_REASONING,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            recipeId: { type: Type.STRING },
            taskName: { type: Type.STRING },
            startTimeOffsetMinutes: { type: Type.NUMBER },
            durationMinutes: { type: Type.NUMBER },
            appliance: { type: Type.STRING },
            applianceLabel: { type: Type.STRING, nullable: true, description: "Specific instance like 'Oven 1', 'Oven 2'" },
            isPrep: { type: Type.BOOLEAN },
            dayOffset: { type: Type.NUMBER },
            notes: { type: Type.STRING }
          },
          required: ["recipeId", "taskName", "startTimeOffsetMinutes", "durationMinutes", "dayOffset"]
        }
      }
    }
  });

  if (!response.text) throw new Error("Failed to generate schedule");
  const rawItems = JSON.parse(response.text);
  
  // Post-process to ensure IDs are unique and match types
  return rawItems.map((item: any) => ({
    ...item,
    id: crypto.randomUUID(),
    appliance: item.appliance || ApplianceType.COUNTERTOP
  }));
};

// --- Shopping List Generation ---

export const generateShoppingList = async (recipes: Recipe[]): Promise<ShoppingItem[]> => {
  const ingredientsBlob = JSON.stringify(recipes.map(r => ({
    recipeTitle: r.title,
    ingredients: r.ingredients
  })));

  const prompt = `
    Consolidate this list of ingredients into a master shopping list.
    Combine similar items (e.g., "2 onions" and "1 onion" -> "3 onions").
    Group them by grocery store section (Produce, Meat, Dairy, Dry Goods, Spices, etc.).
    
    Ingredients: ${ingredientsBlob}
  `;

  const response = await ai.models.generateContent({
    model: MODEL_FAST,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            amount: { type: Type.STRING },
            unit: { type: Type.STRING },
            section: { type: Type.STRING },
            usedInRecipes: { type: Type.ARRAY, items: { type: Type.STRING } }
          }
        }
      }
    }
  });

  if (!response.text) throw new Error("Failed to generate shopping list");
  return JSON.parse(response.text);
};