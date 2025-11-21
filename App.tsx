import React, { useState, useRef, useEffect } from 'react';
import { Recipe, ScheduleItem, ShoppingItem, AppSettings, ApplianceType } from './types';
import { ConfigPanel } from './components/ConfigPanel';
import { RecipeCard } from './components/RecipeCard';
import { TimelineView } from './components/TimelineView';
import { ShoppingListView } from './components/ShoppingListView';
import { parseRecipeFromText, findRecipeFromUrl, generateSchedule, generateShoppingList } from './services/geminiService';
import { Plus, ChefHat, Calendar, ShoppingCart, Download, Loader2, Link as LinkIcon, FileText, Save, FolderOpen, CheckCircle2, Scale } from 'lucide-react';
import jsPDF from 'jspdf';
import { format, parse, addMinutes } from 'date-fns';

// --- Utilities ---

const getNextThanksgivingDate = (): Date => {
  const now = new Date();
  const year = now.getFullYear();

  const getThanksgivingForYear = (y: number) => {
    // Thanksgiving is the 4th Thursday in November
    const nov1 = new Date(y, 10, 1); // November is month 10 (0-indexed)
    const dayOfWeek = nov1.getDay(); // 0 = Sunday, 4 = Thursday
    
    // Calculate offset to the first Thursday
    // If Nov 1 is Thu (4), offset is 0. 
    // If Nov 1 is Fri (5), offset is 6 (Sat, Sun, Mon, Tue, Wed, Thu).
    const offsetToFirstThu = (4 - dayOfWeek + 7) % 7;
    const firstThursdayDate = 1 + offsetToFirstThu;
    
    // 4th Thursday is 3 weeks (21 days) after the 1st Thursday
    return new Date(y, 10, firstThursdayDate + 21);
  };

  let tDate = getThanksgivingForYear(year);

  // If Thanksgiving has already passed this year, get next year's
  if (now > new Date(tDate.getTime() + 86400000)) { // Add a day buffer so it doesn't switch on Thanksgiving day itself
    tDate = getThanksgivingForYear(year + 1);
  }
  return tDate;
};

// Helper to convert "16:00" to "4:00 PM"
const formatTime12 = (time24: string): string => {
  if (!time24) return '';
  const date = parse(time24, 'HH:mm', new Date());
  return format(date, 'h:mm a');
};

const App: React.FC = () => {
  // --- State ---
  const [activeTab, setActiveTab] = useState<'recipes' | 'timeline' | 'shopping'>('recipes');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>([]);

  const [settings, setSettings] = useState<AppSettings>({
    thanksgivingDate: getNextThanksgivingDate(), 
    dinnerTime: "16:00",
    appliances: {
      [ApplianceType.OVEN]: 1,
      [ApplianceType.STOVETOP]: 4,
      [ApplianceType.GRILL]: 0,
      [ApplianceType.SMOKER]: 0,
      [ApplianceType.MICROWAVE]: 1
    },
    useCalendarDates: true
  });

  const [inputMode, setInputMode] = useState<'url' | 'text'>('url');
  const [inputValue, setInputValue] = useState('');
  
  // Turkey Modal State
  const [showTurkeyModal, setShowTurkeyModal] = useState(false);
  const [turkeyWeight, setTurkeyWeight] = useState('');

  // PDF Option State
  const [includeRecipesInPDF, setIncludeRecipesInPDF] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- Helpers ---
  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  };

  // --- Handlers ---

  const handleAddClick = () => {
    if (!inputValue.trim()) return;

    // Check if input suggests a turkey recipe
    if (inputValue.toLowerCase().includes('turkey')) {
      setShowTurkeyModal(true);
    } else {
      // Proceed normally
      processAddRecipe();
    }
  };

  const handleConfirmTurkey = () => {
    setShowTurkeyModal(false);
    processAddRecipe(turkeyWeight);
    setTurkeyWeight(''); // Reset
  };

  const processAddRecipe = async (weightOverride?: string) => {
    setLoading(true);
    setError(null);
    try {
      let newRecipe: Recipe;
      if (inputMode === 'url') {
        newRecipe = await findRecipeFromUrl(inputValue, weightOverride);
      } else {
        newRecipe = await parseRecipeFromText(inputValue, weightOverride);
      }
      setRecipes(prev => [...prev, newRecipe]);
      setInputValue('');
      showNotification("Recipe added successfully!");
    } catch (err) {
      console.error(err);
      setError("Failed to add recipe. Please try again or check the input.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteRecipe = (id: string) => {
    setRecipes(prev => prev.filter(r => r.id !== id));
  };

  const handleUpdateRecipe = (id: string, updates: Partial<Recipe>) => {
    setRecipes(prev => prev.map(r => r.id === id ? { ...r, ...updates } : r));
    showNotification("Recipe updated!");
  };

  const handleGeneratePlan = async () => {
    if (recipes.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const [newSchedule, newShoppingList] = await Promise.all([
        generateSchedule(recipes, settings),
        generateShoppingList(recipes)
      ]);
      setSchedule(newSchedule);
      setShoppingList(newShoppingList);
      setActiveTab('timeline');
      showNotification("Plan generated successfully!");
    } catch (err) {
      console.error(err);
      setError("Failed to generate plan. Gemini API might be busy.");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateScheduleItem = (id: string, updates: Partial<ScheduleItem>) => {
    setSchedule(prev => prev.map(item => 
      item.id === id ? { ...item, ...updates } : item
    ));
    showNotification("Schedule updated!");
  };

  const handleDeleteScheduleItem = (id: string) => {
    setSchedule(prev => prev.filter(item => item.id !== id));
    showNotification("Task removed from schedule.");
  };

  const handleSavePlan = () => {
    const data = {
      version: 1,
      recipes,
      schedule,
      shoppingList,
      settings
    };
    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'thanksgiving-dinner-plan.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showNotification("Plan saved to computer!");
    } catch (e) {
      console.error(e);
      setError("Failed to save plan file.");
    }
  };

  const handleLoadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileLoad = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const data = JSON.parse(content);
        
        // Validate basic structure
        if (!data.recipes || !Array.isArray(data.recipes)) {
             throw new Error("Invalid file format: Missing recipes");
        }

        // Restore State
        setRecipes(data.recipes || []);
        setSchedule(data.schedule || []);
        setShoppingList(data.shoppingList || []);
        
        if (data.settings) {
          setSettings({
            ...data.settings,
            thanksgivingDate: new Date(data.settings.thanksgivingDate)
          });
        }
        showNotification("Plan loaded successfully!");
      } catch (err) {
        console.error(err);
        setError("Failed to parse the plan file. Is it a valid JSON file?");
      }
    };
    reader.readAsText(file);
    // Reset value to allow loading same file again if needed
    event.target.value = ''; 
  };

  const handleExportPDF = () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const margin = 20;
    let yPos = margin;

    // --- Helpers for PDF ---
    const addHeader = (title: string) => {
      doc.setFillColor(234, 88, 12); // Autumn-600
      doc.rect(0, 0, pageWidth, 30, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont("times", "bold");
      doc.setFontSize(22);
      doc.text(title, margin, 20);
      yPos = 45;
    };

    const checkPageBreak = (heightNeeded: number) => {
      if (yPos + heightNeeded > pageHeight - margin) {
        doc.addPage();
        return true;
      }
      return false;
    };

    // --- COVER PAGE (FANCY MENU) ---
    
    // Menu Border
    doc.setDrawColor(154, 52, 18); // Autumn-800
    doc.setLineWidth(1);
    doc.rect(margin - 5, margin - 5, pageWidth - (margin * 2) + 10, pageHeight - (margin * 2) + 10);
    doc.setDrawColor(251, 146, 60); // Autumn-400
    doc.setLineWidth(0.5);
    doc.rect(margin, margin, pageWidth - (margin * 2), pageHeight - (margin * 2));

    // Title
    doc.setFont("times", "bold");
    doc.setTextColor(66, 32, 6); // Autumn-950
    doc.setFontSize(32);
    doc.text("Thanksgiving Menu", pageWidth / 2, 60, { align: "center" });
    
    doc.setFont("times", "italic");
    doc.setFontSize(16);
    const year = settings.thanksgivingDate.getFullYear();
    doc.text(`${year}`, pageWidth / 2, 70, { align: "center" });

    // Divider
    doc.setLineWidth(0.5);
    doc.line(pageWidth / 2 - 30, 75, pageWidth / 2 + 30, 75);

    yPos = 95;

    // Menu Items (Grouped by Category logic for ordering, but category headers removed)
    const menuItems = recipes.filter(r => r.isMenuItem !== false);
    
    const categories = ['Appetizer', 'Main', 'Side', 'Condiment', 'Dessert', 'Drink', 'Other'];
    const groupedMenu: Record<string, Recipe[]> = {};
    
    menuItems.forEach(r => {
      const cat = categories.includes(r.category || '') ? r.category! : 'Other';
      if (!groupedMenu[cat]) groupedMenu[cat] = [];
      groupedMenu[cat].push(r);
    });

    categories.forEach(cat => {
      if (groupedMenu[cat] && groupedMenu[cat].length > 0) {
        // Logic removed: Printing Category Header.
        // Logic removed: yPos spacing for header.

        // Items
        groupedMenu[cat].forEach(item => {
           checkPageBreak(20);
           // Title
           doc.setFont("times", "bold");
           doc.setFontSize(14);
           doc.setTextColor(28, 25, 23); // Stone-900
           doc.setCharSpace(0);
           doc.text(item.title, pageWidth / 2, yPos, { align: "center" });
           yPos += 6;

           // Description
           if (item.menuDescription) {
             doc.setFont("times", "italic");
             doc.setFontSize(11);
             doc.setTextColor(87, 83, 78); // Stone-600
             // Wrap text if too long (though we asked for short)
             const splitDesc = doc.splitTextToSize(item.menuDescription, 140);
             doc.text(splitDesc, pageWidth / 2, yPos, { align: "center" });
             yPos += (splitDesc.length * 5); 
           } else {
             yPos += 2;
           }
           yPos += 4;
        });
        yPos += 6; // Space between implicit groups
      }
    });

    // Footer: Dinner Time
    doc.setFont("times", "italic");
    doc.setFontSize(12);
    doc.setTextColor(120, 53, 15);
    doc.text(`Dinner served at ${formatTime12(settings.dinnerTime)}`, pageWidth / 2, pageHeight - 30, { align: "center" });


    // --- TIMELINE SECTION ---
    if (schedule.length > 0) {
      doc.addPage();
      // Reset standard margin and cursor
      yPos = margin;
      addHeader("Cooking Timeline");

      const sortedSchedule = [...schedule].sort((a, b) => {
        if (a.dayOffset !== b.dayOffset) return a.dayOffset - b.dayOffset;
        return a.startTimeOffsetMinutes - b.startTimeOffsetMinutes;
      });

      let currentDay = -999;

      sortedSchedule.forEach(item => {
        if (checkPageBreak(35)) addHeader("Cooking Timeline (Cont.)");

        // Day Header
        if (item.dayOffset !== currentDay) {
           yPos += 5;
           if (checkPageBreak(25)) addHeader("Cooking Timeline (Cont.)");
           currentDay = item.dayOffset;
           
           const dayLabel = item.dayOffset === 0 ? "Thanksgiving Day" : (item.dayOffset === -1 ? "Day Before" : `${Math.abs(item.dayOffset)} Days Before`);
           
           doc.setFillColor(254, 215, 170); // Autumn-200
           doc.rect(margin, yPos, pageWidth - (margin * 2), 10, 'F');
           doc.setTextColor(154, 52, 18); // Autumn-800
           doc.setFont("helvetica", "bold");
           doc.setFontSize(12);
           doc.text(dayLabel, margin + 5, yPos + 7);
           yPos += 18;
        }

        // Timeline Entry
        const dinnerDate = new Date(); 
        const [hours, mins] = settings.dinnerTime.split(':').map(Number);
        dinnerDate.setHours(hours, mins, 0, 0);
        const taskTime = new Date(dinnerDate.getTime() + item.startTimeOffsetMinutes * 60000);
        
        // 12-Hour Clock Format
        const timeStr = item.dayOffset === 0 
          ? format(taskTime, 'h:mm a') 
          : "Anytime";

        // Visual Line
        doc.setDrawColor(200, 200, 200);
        doc.setLineWidth(0.5);
        doc.line(margin + 28, yPos - 5, margin + 28, yPos + 25); // Vertical line
        doc.setFillColor(234, 88, 12);
        doc.circle(margin + 28, yPos, 1.5, 'F'); // Dot

        // Time
        doc.setTextColor(80, 80, 80);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.text(timeStr, margin, yPos + 1);

        // Task
        doc.setTextColor(40, 40, 40);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.text(item.taskName, margin + 35, yPos + 1);

        // Details
        doc.setTextColor(100, 100, 100);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        const applianceText = item.applianceLabel || item.appliance;
        const recipeTitle = recipes.find(r => r.id === item.recipeId)?.title || 'Prep';
        doc.text(`${recipeTitle} • ${applianceText}`, margin + 35, yPos + 6);

        if (item.notes) {
          doc.setFont("helvetica", "italic");
          doc.text(`Note: ${item.notes}`, margin + 35, yPos + 11);
          yPos += 5;
        }

        yPos += 15;
      });
    }

    // --- SHOPPING LIST SECTION ---
    if (shoppingList.length > 0) {
      doc.addPage();
      yPos = margin; // Reset
      addHeader("Shopping List");

      const grouped: Record<string, any[]> = {};
      shoppingList.forEach(item => {
        const section = item.section || 'Other';
        if (!grouped[section]) grouped[section] = [];
        grouped[section].push(item);
      });

      Object.keys(grouped).forEach(section => {
        if (checkPageBreak(grouped[section].length * 7 + 20)) addHeader("Shopping List");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(14);
        doc.setTextColor(234, 88, 12);
        doc.text(section.toUpperCase(), margin, yPos);
        doc.setLineWidth(0.3);
        doc.line(margin, yPos + 2, pageWidth - margin, yPos + 2);
        yPos += 10;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(40, 40, 40);

        grouped[section].forEach(item => {
           // Draw Checkbox
           doc.setDrawColor(150, 150, 150);
           doc.rect(margin + 2, yPos - 3, 4, 4);
           
           const text = `${item.amount} ${item.unit} ${item.name}`;
           doc.text(text, margin + 10, yPos);
           yPos += 7;
        });
        yPos += 8;
      });
    }

    // --- RECIPE BOOK SECTION (OPTIONAL) ---
    if (includeRecipesInPDF && recipes.length > 0) {
      doc.addPage();
      // Section Title
      doc.setFillColor(66, 32, 6); // Dark
      doc.rect(0, 0, pageWidth, pageHeight, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont("times", "bold");
      doc.setFontSize(36);
      doc.text("Recipe Book", pageWidth/2, pageHeight/2, { align: 'center'});
      
      recipes.forEach(recipe => {
        doc.addPage();
        yPos = margin;
        
        // Recipe Title
        doc.setTextColor(234, 88, 12); // Autumn
        doc.setFont("times", "bold");
        doc.setFontSize(24);
        // Split title if too long
        const titleLines = doc.splitTextToSize(recipe.title, pageWidth - (margin * 2));
        doc.text(titleLines, margin, yPos + 10);
        yPos += 10 + (titleLines.length * 10);

        // Metadata Bar
        doc.setFillColor(254, 215, 170);
        doc.rect(margin, yPos, pageWidth - (margin*2), 12, 'F');
        doc.setTextColor(66, 32, 6);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        
        const metaText = `Servings: ${recipe.servings}   |   Prep: ${recipe.prepTimeMinutes}m   |   Cook: ${recipe.cookTimeMinutes}m${recipe.ovenTempF ? `   |   Temp: ${recipe.ovenTempF}°F` : ''}`;
        doc.text(metaText, margin + 5, yPos + 8);
        yPos += 25;

        // Source
        if (recipe.source) {
           doc.setFontSize(9);
           doc.setTextColor(100, 100, 100);
           doc.text(`Source: ${recipe.source}`, margin, yPos - 5);
        }

        // Ingredients
        doc.setTextColor(234, 88, 12);
        doc.setFont("times", "bold");
        doc.setFontSize(14);
        doc.text("Ingredients", margin, yPos);
        yPos += 8;

        doc.setTextColor(40, 40, 40);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);

        recipe.ingredients.forEach(ing => {
          const ingText = `• ${ing.amount} ${ing.unit} ${ing.name}${ing.notes ? ` (${ing.notes})` : ''}`;
          const splitText = doc.splitTextToSize(ingText, pageWidth - (margin * 2)); 
          
          if (yPos + (splitText.length * 5) > pageHeight - margin) {
            doc.addPage();
            yPos = margin;
          }
          
          doc.text(splitText, margin, yPos);
          yPos += (splitText.length * 5) + 2;
        });

        yPos += 10;

        // Instructions
        if (yPos > pageHeight - 60) { doc.addPage(); yPos = margin; }

        doc.setTextColor(234, 88, 12);
        doc.setFont("times", "bold");
        doc.setFontSize(14);
        doc.text("Instructions", margin, yPos);
        yPos += 8;

        doc.setTextColor(40, 40, 40);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);

        // Combine prep and cook instructions
        const allInstructions = [...recipe.prepInstructions, ...recipe.cookInstructions];
        
        allInstructions.forEach((inst, idx) => {
          if (yPos > pageHeight - 20) { doc.addPage(); yPos = margin; }
          const prefix = `${idx + 1}. `;
          const instText = doc.splitTextToSize(inst, pageWidth - (margin * 2) - 10);
          doc.text(prefix, margin, yPos);
          doc.text(instText, margin + 8, yPos);
          yPos += (instText.length * 5) + 4;
        });
      });
    }

    doc.save("Thanksgiving_Dinner_Plan.pdf");
  };

  // --- Render ---

  return (
    <div className="min-h-screen bg-stone-50 pb-20 font-sans">
      
      {/* Header */}
      <header className="bg-white border-b border-stone-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 text-autumn-600">
            <ChefHat size={28} strokeWidth={2.5} />
            <h1 className="text-xl font-serif font-bold text-stone-900 tracking-tight hidden sm:block">Thanksgiving <span className="text-autumn-600">Dinner Plan</span></h1>
          </div>
          
          <div className="flex items-center gap-2">
            {/* Action Buttons */}
            <div className="flex items-center bg-stone-100 rounded-lg p-1 mr-2">
              <button 
                onClick={handleSavePlan}
                className="p-2 text-stone-600 hover:text-autumn-600 hover:bg-white rounded-md transition-all"
                title="Save Plan to Computer"
              >
                <Save size={18} />
              </button>
              <button 
                onClick={handleLoadClick}
                className="p-2 text-stone-600 hover:text-autumn-600 hover:bg-white rounded-md transition-all"
                title="Load Plan from Computer"
              >
                <FolderOpen size={18} />
              </button>
              {/* Hidden File Input */}
              <input 
                type="file"
                ref={fileInputRef}
                onChange={handleFileLoad}
                className="hidden"
                accept=".json"
              />
            </div>

            <div className="flex items-center mr-2 gap-2 bg-stone-50 px-2 py-1 rounded border border-stone-200">
               <input 
                 type="checkbox" 
                 id="pdfRecipes"
                 checked={includeRecipesInPDF} 
                 onChange={(e) => setIncludeRecipesInPDF(e.target.checked)}
                 className="rounded text-autumn-600 focus:ring-autumn-500"
               />
               <label htmlFor="pdfRecipes" className="text-xs font-medium text-stone-600 cursor-pointer select-none">Include Recipe Book</label>
            </div>

            <button 
              onClick={handleExportPDF}
              disabled={schedule.length === 0}
              className="flex items-center gap-2 bg-stone-800 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-stone-900 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Download size={18} />
              <span className="hidden sm:inline">Export PDF</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 relative">
        
        {/* Notification Toast */}
        {notification && (
          <div className="fixed top-20 right-4 z-50 bg-autumn-600 text-white px-6 py-3 rounded-lg shadow-lg flex items-center gap-3 animate-bounce-in">
            <CheckCircle2 size={20} />
            <span className="font-medium">{notification}</span>
          </div>
        )}

        {/* Turkey Weight Modal */}
        {showTurkeyModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-xl p-6 max-w-md w-full transform transition-all scale-100">
              <div className="flex items-center gap-3 text-autumn-600 mb-4">
                <Scale size={24} />
                <h3 className="text-xl font-bold font-serif">Turkey Detected!</h3>
              </div>
              <p className="text-stone-600 mb-4">
                It looks like you're adding a turkey recipe. To calculate the perfect cooking time, we need the weight of your bird.
              </p>
              <div className="mb-6">
                <label className="block text-sm font-medium text-stone-700 mb-1">Weight (lbs)</label>
                <input 
                  type="number" 
                  autoFocus
                  className="w-full p-3 border border-stone-300 rounded-lg focus:ring-2 focus:ring-autumn-500 focus:border-autumn-500 text-lg"
                  placeholder="e.g. 14"
                  value={turkeyWeight}
                  onChange={(e) => setTurkeyWeight(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-3">
                <button 
                  onClick={() => { setShowTurkeyModal(false); processAddRecipe(); }}
                  className="text-stone-500 hover:text-stone-700 px-4 py-2"
                >
                  Skip
                </button>
                <button 
                  onClick={handleConfirmTurkey}
                  disabled={!turkeyWeight}
                  className="bg-autumn-600 text-white px-6 py-2 rounded-lg hover:bg-autumn-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                >
                  Set Weight & Add
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Settings */}
        <ConfigPanel settings={settings} onUpdate={setSettings} />

        {/* Main Interaction Area */}
        <div className="bg-white rounded-xl shadow-sm border border-stone-200 overflow-hidden min-h-[600px] flex flex-col">
          
          {/* Tabs */}
          <div className="flex border-b border-stone-200">
            <button 
              onClick={() => setActiveTab('recipes')}
              className={`flex-1 py-4 text-sm font-medium flex items-center justify-center gap-2 transition-colors ${activeTab === 'recipes' ? 'text-autumn-600 border-b-2 border-autumn-600 bg-autumn-50/50' : 'text-stone-500 hover:text-stone-800'}`}
            >
              <ChefHat size={18} /> Recipes <span className="bg-stone-100 text-stone-600 text-xs px-2 py-0.5 rounded-full">{recipes.length}</span>
            </button>
            <button 
              onClick={() => setActiveTab('timeline')}
              className={`flex-1 py-4 text-sm font-medium flex items-center justify-center gap-2 transition-colors ${activeTab === 'timeline' ? 'text-autumn-600 border-b-2 border-autumn-600 bg-autumn-50/50' : 'text-stone-500 hover:text-stone-800'}`}
            >
              <Calendar size={18} /> Timeline
            </button>
            <button 
              onClick={() => setActiveTab('shopping')}
              className={`flex-1 py-4 text-sm font-medium flex items-center justify-center gap-2 transition-colors ${activeTab === 'shopping' ? 'text-autumn-600 border-b-2 border-autumn-600 bg-autumn-50/50' : 'text-stone-500 hover:text-stone-800'}`}
            >
              <ShoppingCart size={18} /> Shopping
            </button>
          </div>

          {/* Content */}
          <div className="p-6 flex-1 bg-stone-50/30 relative">
            
            {loading && (
              <div className="absolute inset-0 bg-white/80 z-40 flex flex-col items-center justify-center backdrop-blur-sm rounded-xl">
                <Loader2 className="animate-spin text-autumn-600 mb-4" size={48} />
                <p className="text-stone-600 font-medium">Consulting the AI Chef...</p>
              </div>
            )}

            {error && (
               <div className="bg-red-50 text-red-700 p-4 rounded-lg mb-6 border border-red-200 flex justify-between items-center">
                 <span>{error}</span>
                 <button onClick={() => setError(null)} className="text-sm underline">Dismiss</button>
               </div>
            )}

            {activeTab === 'recipes' && (
              <div className="space-y-8">
                
                {/* Add Recipe Input */}
                <div className="bg-white p-6 rounded-xl border border-autumn-100 shadow-sm">
                  <h3 className="text-lg font-bold text-stone-800 mb-4">Add New Recipe</h3>
                  
                  <div className="flex gap-4 mb-4">
                    <button 
                      onClick={() => setInputMode('url')}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${inputMode === 'url' ? 'bg-autumn-100 text-autumn-800' : 'text-stone-500 hover:bg-stone-100'}`}
                    >
                      <LinkIcon size={16} /> Web Link
                    </button>
                    <button 
                      onClick={() => setInputMode('text')}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${inputMode === 'text' ? 'bg-autumn-100 text-autumn-800' : 'text-stone-500 hover:bg-stone-100'}`}
                    >
                      <FileText size={16} /> Paste Text
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <div className="flex-1 relative">
                      <input 
                        type={inputMode === 'url' ? 'url' : 'text'}
                        placeholder={inputMode === 'url' ? "https://example.com/roast-turkey" : "Paste full recipe text here..."}
                        className="w-full p-3 pr-10 rounded-lg border border-stone-300 focus:ring-2 focus:ring-autumn-200 focus:border-autumn-400 outline-none transition-all"
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAddClick()}
                      />
                    </div>
                    <button 
                      onClick={handleAddClick}
                      disabled={!inputValue || loading}
                      className="bg-autumn-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-autumn-700 disabled:opacity-50 transition-colors flex items-center gap-2"
                    >
                      <Plus size={20} /> Add
                    </button>
                  </div>
                  <p className="text-xs text-stone-400 mt-2 ml-1">
                    {inputMode === 'url' 
                      ? "Paste a URL. AI will search for recipe details." 
                      : "Paste ingredients and instructions. AI will parse structure."}
                  </p>
                </div>

                {/* Recipe Grid */}
                {recipes.length > 0 ? (
                  <div>
                     <div className="flex justify-between items-center mb-4">
                        <h3 className="font-bold text-stone-700">Your Menu ({recipes.length})</h3>
                        <button 
                          onClick={handleGeneratePlan}
                          className="text-sm bg-stone-800 text-white px-4 py-2 rounded-lg hover:bg-stone-900 transition-all shadow-lg shadow-stone-200/50 flex items-center gap-2"
                        >
                          <Calendar size={16} />
                          Generate Dinner Plan
                        </button>
                     </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                       {recipes.map(recipe => (
                         <RecipeCard 
                           key={recipe.id} 
                           recipe={recipe} 
                           onDelete={handleDeleteRecipe}
                           onUpdate={handleUpdateRecipe}
                         />
                       ))}
                     </div>
                  </div>
                ) : (
                  <div className="text-center py-12 text-stone-400">
                    <ChefHat size={48} className="mx-auto mb-4 opacity-20" />
                    <p>No recipes added yet. Start planning your feast!</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'timeline' && (
              <TimelineView 
                schedule={schedule} 
                recipes={recipes} 
                settings={settings} 
                onUpdateItem={handleUpdateScheduleItem}
                onDeleteItem={handleDeleteScheduleItem}
              />
            )}

            {activeTab === 'shopping' && (
              <ShoppingListView items={shoppingList} />
            )}

          </div>
        </div>
      </main>
    </div>
  );
}

export default App;