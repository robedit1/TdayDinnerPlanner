import React, { useState } from 'react';
import { ScheduleItem, Recipe, AppSettings, ApplianceType } from '../types';
import { format, addMinutes, parse, subDays, differenceInMinutes } from 'date-fns';
import { Clock, Calendar, Pencil, Save, X, Trash2, RotateCcw } from 'lucide-react';

interface TimelineViewProps {
  schedule: ScheduleItem[];
  recipes: Recipe[];
  settings: AppSettings;
  onUpdateItem: (id: string, updates: Partial<ScheduleItem>) => void;
  onDeleteItem: (id: string) => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({ 
  schedule, 
  recipes, 
  settings, 
  onUpdateItem,
  onDeleteItem 
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<ScheduleItem>>({});

  if (schedule.length === 0) return <div className="text-stone-500 italic">No schedule generated yet.</div>;

  // Sort schedule: Day offset (ascending), then Start Time (ascending)
  const sortedSchedule = [...schedule].sort((a, b) => {
    if (a.dayOffset !== b.dayOffset) return a.dayOffset - b.dayOffset;
    return a.startTimeOffsetMinutes - b.startTimeOffsetMinutes;
  });

  // Group by day
  const days = Array.from(new Set(sortedSchedule.map(i => i.dayOffset))).sort((a, b) => a - b);

  // --- Helpers ---

  const getDayLabel = (offset: number) => {
    if (settings.useCalendarDates) {
      const date = subDays(settings.thanksgivingDate, Math.abs(offset));
      return format(date, 'EEEE, MMM do');
    }
    if (offset === 0) return 'Thanksgiving Day';
    if (offset === -1) return 'Day Before';
    return `${Math.abs(offset)} Days Before`;
  };

  const getTaskTime = (offsetMinutes: number) => {
    const dinnerDate = parse(settings.dinnerTime, 'HH:mm', new Date());
    const taskDate = addMinutes(dinnerDate, offsetMinutes);
    return format(taskDate, 'HH:mm');
  };

  const getDisplayTime = (offsetMinutes: number) => {
    const dinnerDate = parse(settings.dinnerTime, 'HH:mm', new Date());
    const taskDate = addMinutes(dinnerDate, offsetMinutes);
    return format(taskDate, 'h:mm a');
  };

  const getRecipeName = (id: string) => recipes.find(r => r.id === id)?.title || 'Unknown Recipe';

  // --- Handlers ---

  const startEditing = (item: ScheduleItem) => {
    setEditingId(item.id);
    setEditForm(item);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditForm({});
  };

  const saveEditing = (id: string) => {
    onUpdateItem(id, editForm);
    setEditingId(null);
    setEditForm({});
  };

  const handleTimeChange = (newTime: string) => {
    // Calculate new offset based on dinner time
    const dinnerDate = parse(settings.dinnerTime, 'HH:mm', new Date());
    const newDate = parse(newTime, 'HH:mm', new Date());
    
    // We need to handle the date part roughly to get the right diff
    // Since only time matters for the offset calculation relative to the same day base:
    const diff = differenceInMinutes(newDate, dinnerDate);
    setEditForm(prev => ({ ...prev, startTimeOffsetMinutes: diff }));
  };

  return (
    <div className="space-y-8">
      {days.map(dayOffset => (
        <div key={dayOffset} className="border-l-2 border-autumn-200 pl-6 relative">
           <div className="absolute -left-[9px] top-0 bg-autumn-500 text-white rounded-full p-1">
             <Calendar size={14} />
           </div>
          <h3 className="text-xl font-serif font-bold text-autumn-900 mb-4">{getDayLabel(dayOffset)}</h3>
          
          <div className="space-y-4">
            {sortedSchedule.filter(i => i.dayOffset === dayOffset).map(item => (
              <div key={item.id} className={`bg-white rounded-lg shadow-sm border ${editingId === item.id ? 'border-autumn-400 ring-2 ring-autumn-100' : 'border-stone-100'} transition-all relative group`}>
                
                {editingId === item.id ? (
                  // --- EDIT MODE ---
                  <div className="p-4 space-y-4">
                    <div className="flex flex-col sm:flex-row gap-4">
                      <div className="flex-1 space-y-1">
                        <label className="text-xs font-medium text-stone-500">Task Name</label>
                        <input 
                          type="text" 
                          className="w-full border border-stone-300 rounded px-2 py-1 text-sm font-bold text-stone-800"
                          value={editForm.taskName || ''}
                          onChange={e => setEditForm({...editForm, taskName: e.target.value})}
                        />
                      </div>
                      <div className="space-y-1">
                         <label className="text-xs font-medium text-stone-500">Day</label>
                         <select 
                            className="w-full border border-stone-300 rounded px-2 py-1 text-sm"
                            value={editForm.dayOffset}
                            onChange={e => setEditForm({...editForm, dayOffset: parseInt(e.target.value)})}
                         >
                           <option value={0}>Thanksgiving Day</option>
                           <option value={-1}>Day Before (Wed)</option>
                           <option value={-2}>2 Days Before (Tue)</option>
                           <option value={-3}>3 Days Before (Mon)</option>
                           <option value={-4}>4 Days Before (Sun)</option>
                           <option value={-5}>5 Days Before (Sat)</option>
                           <option value={-6}>6 Days Before (Fri)</option>
                           <option value={-7}>7 Days Before (Thu)</option>
                         </select>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-stone-500">Start Time</label>
                        <input 
                          type="time" 
                          className="border border-stone-300 rounded px-2 py-1 text-sm"
                          value={getTaskTime(editForm.startTimeOffsetMinutes || 0)}
                          onChange={e => handleTimeChange(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-stone-500">Duration (min)</label>
                        <input 
                          type="number" 
                          className="w-20 border border-stone-300 rounded px-2 py-1 text-sm"
                          value={editForm.durationMinutes}
                          onChange={e => setEditForm({...editForm, durationMinutes: parseInt(e.target.value)})}
                        />
                      </div>
                      <div className="flex-1 space-y-1">
                         <label className="text-xs font-medium text-stone-500">Appliance</label>
                         <select 
                            className="w-full border border-stone-300 rounded px-2 py-1 text-sm"
                            value={editForm.appliance}
                            onChange={e => setEditForm({...editForm, appliance: e.target.value as ApplianceType})}
                         >
                           {Object.values(ApplianceType).map(t => (
                             <option key={t} value={t}>{t}</option>
                           ))}
                         </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-medium text-stone-500">Notes</label>
                      <input 
                        type="text" 
                        className="w-full border border-stone-300 rounded px-2 py-1 text-sm text-stone-600"
                        placeholder="Add a note..."
                        value={editForm.notes || ''}
                        onChange={e => setEditForm({...editForm, notes: e.target.value})}
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
                      <button 
                        onClick={cancelEditing}
                        className="flex items-center gap-1 px-3 py-1 text-stone-500 hover:bg-stone-100 rounded text-sm"
                      >
                        <X size={14} /> Cancel
                      </button>
                      <button 
                        onClick={() => saveEditing(item.id)}
                        className="flex items-center gap-1 px-3 py-1 bg-autumn-600 text-white hover:bg-autumn-700 rounded text-sm"
                      >
                        <Save size={14} /> Save Changes
                      </button>
                    </div>
                  </div>
                ) : (
                  // --- VIEW MODE ---
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                     {/* Action Buttons (Visible on Hover) */}
                    <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => startEditing(item)}
                        className="p-1.5 text-stone-400 hover:text-autumn-600 hover:bg-autumn-50 rounded transition-colors"
                        title="Edit Task"
                      >
                        <Pencil size={14} />
                      </button>
                      <button 
                        onClick={() => onDeleteItem(item.id)}
                        className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                        title="Delete Task"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div className="min-w-[100px] text-autumn-600 font-mono font-medium flex items-center gap-2">
                      <Clock size={16} />
                      {dayOffset === 0 ? getDisplayTime(item.startTimeOffsetMinutes) : 'Anytime'}
                    </div>

                    <div className="flex-1 pr-12">
                      <h4 className="font-bold text-stone-800">{item.taskName}</h4>
                      <p className="text-sm text-stone-500">{getRecipeName(item.recipeId)} • <span className="font-medium text-stone-600">{item.applianceLabel || item.appliance}</span></p>
                      {item.notes && <p className="text-xs text-stone-400 mt-1 italic">{item.notes}</p>}
                    </div>

                    <div className="text-sm font-medium text-stone-400 whitespace-nowrap bg-stone-50 px-2 py-1 rounded">
                      {item.durationMinutes} min
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
