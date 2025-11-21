import React from 'react';
import { AppSettings, ApplianceType } from '../types';
import { Calendar as CalendarIcon, Clock, Settings } from 'lucide-react';

interface ConfigPanelProps {
  settings: AppSettings;
  onUpdate: (s: AppSettings) => void;
}

export const ConfigPanel: React.FC<ConfigPanelProps> = ({ settings, onUpdate }) => {
  
  const handleApplianceChange = (type: ApplianceType, val: number) => {
    onUpdate({
      ...settings,
      appliances: {
        ...settings.appliances,
        [type]: Math.max(0, val)
      }
    });
  };

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const date = new Date(e.target.value);
    // Adjust for timezone offset to keep the day correct
    const userTimezoneOffset = date.getTimezoneOffset() * 60000;
    const adjustedDate = new Date(date.getTime() + userTimezoneOffset);
    onUpdate({ ...settings, thanksgivingDate: adjustedDate });
  };

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-stone-200 mb-8">
      <div className="flex items-center gap-2 mb-4 pb-2 border-b border-stone-100">
        <Settings className="text-autumn-600" size={20} />
        <h2 className="text-lg font-serif font-bold text-stone-800">Event Settings</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Date & Time */}
        <div className="space-y-4">
          <label className="block text-sm font-medium text-stone-600">Thanksgiving Date</label>
          <div className="flex items-center gap-2 bg-stone-50 border border-stone-200 rounded p-2">
            <CalendarIcon size={16} className="text-stone-400" />
            <input 
              type="date" 
              className="bg-transparent outline-none text-stone-800 w-full"
              value={settings.thanksgivingDate.toISOString().split('T')[0]}
              onChange={handleDateChange}
            />
          </div>

          <label className="block text-sm font-medium text-stone-600">Dinner Time</label>
          <div className="flex items-center gap-2 bg-stone-50 border border-stone-200 rounded p-2">
            <Clock size={16} className="text-stone-400" />
            <input 
              type="time" 
              className="bg-transparent outline-none text-stone-800 w-full"
              value={settings.dinnerTime}
              onChange={(e) => onUpdate({...settings, dinnerTime: e.target.value})}
            />
          </div>
          
          <div className="flex items-center gap-2 pt-2">
             <input 
                type="checkbox" 
                id="useDates"
                checked={settings.useCalendarDates}
                onChange={(e) => onUpdate({...settings, useCalendarDates: e.target.checked})}
                className="rounded text-autumn-600 focus:ring-autumn-500"
             />
             <label htmlFor="useDates" className="text-sm text-stone-600 select-none cursor-pointer">Show dates on timeline</label>
          </div>
        </div>

        {/* Appliances */}
        <div className="lg:col-span-2">
          <label className="block text-sm font-medium text-stone-600 mb-3">Available Cooking Space</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[
              ApplianceType.OVEN, 
              ApplianceType.STOVETOP, 
              ApplianceType.GRILL, 
              ApplianceType.SMOKER, 
              ApplianceType.SLOW_COOKER, 
              ApplianceType.AIR_FRYER,
              ApplianceType.MICROWAVE
            ].map((type) => (
              <div key={type} className="flex flex-col">
                <span className="text-xs text-stone-500 mb-1 uppercase tracking-wide">{type}</span>
                <input 
                  type="number" 
                  min="0"
                  className="border border-stone-200 rounded p-2 w-full focus:ring-2 focus:ring-autumn-200 focus:border-autumn-400 outline-none transition-all"
                  value={settings.appliances[type] || 0}
                  onChange={(e) => handleApplianceChange(type, parseInt(e.target.value))}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};