import React, { useState, useRef, useEffect } from 'react';
import { Recipe } from '../types';
import { Clock, Users, Flame, ChefHat, Pencil, Check } from 'lucide-react';

interface RecipeCardProps {
  recipe: Recipe;
  onDelete: (id: string) => void;
  onUpdate: (id: string, updates: Partial<Recipe>) => void;
}

export const RecipeCard: React.FC<RecipeCardProps> = ({ recipe, onDelete, onUpdate }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(recipe.title);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      // Auto-resize
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
    }
  }, [isEditing, editTitle]);

  const handleSave = () => {
    if (editTitle.trim() !== '') {
      onUpdate(recipe.id, { title: editTitle });
    } else {
      setEditTitle(recipe.title); // Revert if empty
    }
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault(); // Prevent newline
      handleSave();
    }
    if (e.key === 'Escape') {
      setEditTitle(recipe.title);
      setIsEditing(false);
    }
  };

  return (
    <div className="bg-white p-4 rounded-lg shadow-sm border border-stone-200 relative group hover:shadow-md transition-shadow h-full flex flex-col">
      <button 
        onClick={() => onDelete(recipe.id)}
        className="absolute top-2 right-2 text-stone-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity z-10"
      >
        &times;
      </button>
      
      <div className="mb-2 pr-6 flex-grow">
        {isEditing ? (
          <div className="flex items-start gap-2">
            <textarea
              ref={textareaRef}
              rows={1}
              className="w-full font-serif text-xl font-bold text-stone-800 border-b-2 border-autumn-400 outline-none resize-none overflow-hidden bg-transparent"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              onBlur={handleSave}
              onKeyDown={handleKeyDown}
            />
            <button 
              onMouseDown={(e) => e.preventDefault()} // Prevent blur before click
              onClick={handleSave}
              className="text-autumn-600 shrink-0 mt-1"
            >
              <Check size={18} />
            </button>
          </div>
        ) : (
          <div className="group/title flex items-start gap-2">
            <h3 className="font-serif text-xl font-bold text-stone-800 leading-tight break-words">{recipe.title}</h3>
            <button 
              onClick={() => setIsEditing(true)}
              className="opacity-0 group-hover/title:opacity-100 text-stone-400 hover:text-autumn-600 transition-opacity mt-1.5 shrink-0"
            >
              <Pencil size={14} />
            </button>
          </div>
        )}
      </div>
      
      <div className="flex flex-wrap gap-3 text-sm text-stone-600 mb-3 mt-auto">
        <div className="flex items-center gap-1">
          <Clock size={14} />
          <span>{recipe.prepTimeMinutes + recipe.cookTimeMinutes}m</span>
        </div>
        <div className="flex items-center gap-1">
          <Users size={14} />
          <span>{recipe.servings}</span>
        </div>
        {recipe.ovenTempF && (
          <div className="flex items-center gap-1">
            <Flame size={14} />
            <span>{recipe.ovenTempF}°F</span>
          </div>
        )}
      </div>

      {recipe.makeAheadTips && recipe.makeAheadTips !== "None" && (
        <div className="bg-autumn-50 p-2 rounded text-xs text-autumn-800 border border-autumn-100 mt-2 flex gap-2 items-start">
          <ChefHat size={14} className="mt-0.5 flex-shrink-0" />
          <p>{recipe.makeAheadTips}</p>
        </div>
      )}

      <div className="mt-3 pt-3 border-t border-stone-100 flex items-center gap-2">
        <input 
          type="checkbox" 
          id={`menu-item-${recipe.id}`}
          checked={recipe.isMenuItem !== false}
          onChange={(e) => onUpdate(recipe.id, { isMenuItem: e.target.checked })}
          className="rounded text-autumn-600 focus:ring-autumn-500 h-4 w-4 cursor-pointer"
        />
        <label htmlFor={`menu-item-${recipe.id}`} className="text-xs text-stone-500 cursor-pointer select-none">
           Include in Menu PDF
        </label>
      </div>
    </div>
  );
};