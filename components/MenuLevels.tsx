
import React from 'react';
import { FOLDERS } from '../constants';
import { LevelConfig } from '../types';

interface MenuLevelsProps {
  storySpeed: number;
  setStorySpeed: (v: number) => void;
  onBack: () => void;
  onStartLevel: (l: LevelConfig) => void;
}

const MenuLevels: React.FC<MenuLevelsProps> = ({ storySpeed, setStorySpeed, onBack, onStartLevel }) => {
  const allLevels: { folderName: string; color: string; levels: LevelConfig[] }[] = FOLDERS.map((folder, folderIdx) => {
    const isTravelSector = folder.name === "THE_VOID_TRAVEL";
    const levelCount = isTravelSector ? 9 : 50;

    const levels: LevelConfig[] = Array.from({ length: levelCount }).map((_, i) => {
      const globalId = folderIdx * 100 + i; 
      
      if (isTravelSector) {
        const travelData = [
          { name: "ETERNAL VOYAGE", time: "18:00", mode: 'WAVE', len: 648000, color: "#ffffff" },
          { name: "GALACTIC CARRIER", time: "15:00", mode: 'SHIP', len: 540000, color: "#aa00ff" },
          { name: "ORBITAL JUMPER", time: "12:00", mode: 'UFO', len: 432000, color: "#ffaa00" },
          { name: "NEBULA DRIFTER", time: "25:00", mode: 'WAVE', len: 900000, color: "#00ffaa" },
          { name: "VOID RUNNER", time: "30:00", mode: 'SHIP', len: 1080000, color: "#ff0055" },
          { name: "PULSAR CLIMB", time: "20:00", mode: 'UFO', len: 720000, color: "#00ccff" },
          { name: "HORIZON ZERO", time: "35:00", mode: 'WAVE', len: 1260000, color: "#ffffff" },
          { name: "STELLAR WINDS", time: "40:00", mode: 'SHIP', len: 1440000, color: "#ffaa00" },
          { name: "DEEP SPACE NINE", time: "10:00", mode: 'UFO', len: 360000, color: "#ff0000" }
        ];
        
        const data = travelData[i] || travelData[0];
        return {
          id: 500 + i, 
          name: `${data.name} (${data.time})`, 
          speed: 600, 
          gap: 200 - (i * 5), 
          obsFreq: 500,
          length: data.len, 
          color: data.color, 
          features: ['spikes', 'portals'], 
          startingMode: data.mode as any
        };
      }

      // Difficulty scales more smoothly across 50 levels
      const difficultyScale = Math.max(0, folderIdx * 3.5 + (i * 0.8) - 4);
      const baseSpeed = 480 + (difficultyScale * 12);
      const baseGap = Math.max(72, 260 - (difficultyScale * 2.2));
      const baseFreq = Math.max(160, 520 - (difficultyScale * 2.8));

      // Dynamic feature unlocking
      let features: string[] = [];
      if (i > 5 || folderIdx > 0) features.push('spikes');
      if (i > 15 || folderIdx > 1) features.push('portals');
      if (i > 30 || folderIdx > 2) features.push('monsters');

      return {
        id: globalId,
        name: `${folder.mode} L-${i + 1}`,
        speed: baseSpeed,
        gap: baseGap,
        obsFreq: baseFreq,
        length: 15000 + (globalId * 800),
        color: folder.color,
        features: features,
        startingMode: folder.mode
      };
    });
    return { folderName: folder.name, color: folder.color, levels };
  });

  return (
    <div className="absolute inset-0 flex flex-col items-center bg-black/95 z-20 p-8 overflow-hidden">
      <div className="flex justify-between items-center w-full max-w-6xl mb-8">
        <h2 className="text-4xl font-black text-cyan-400 uppercase italic tracking-tighter">Global Protocols</h2>
        <div className="flex items-center gap-6 bg-white/5 px-6 py-2 rounded-xl border border-white/10">
          <label className="text-zinc-500 text-[10px] font-black uppercase tracking-widest">Time Speed</label>
          <input type="range" min="10" max="500" value={storySpeed} onChange={(e) => setStorySpeed(parseInt(e.target.value))} className="w-32 accent-white h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer" />
          <span className="text-white font-mono font-bold">{(storySpeed / 100).toFixed(2)}x</span>
        </div>
        <button onClick={onBack} className="px-6 py-2 border border-zinc-700 text-zinc-500 hover:text-white transition-all rounded-lg uppercase text-[10px] font-black">Exit</button>
      </div>

      <div className="w-full max-w-6xl overflow-y-auto flex-1 pr-4 custom-scroll space-y-16 pb-20">
        {allLevels.map((section, sIdx) => (
          <div key={sIdx} className="space-y-6">
            <h3 className="text-sm font-black tracking-[0.3em] uppercase flex items-center gap-4" style={{ color: section.color }}>
              <div className="h-[2px] flex-1 bg-current opacity-20" />
              {section.folderName}
              <div className="h-[2px] flex-1 bg-current opacity-20" />
            </h3>
            <div className={`grid gap-3 ${section.folderName === "THE_VOID_TRAVEL" ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-5' : 'grid-cols-5 md:grid-cols-10'}`}>
              {section.levels.map((l, idx) => (
                <button 
                  key={l.id} 
                  onClick={() => onStartLevel(l)} 
                  className={`relative bg-zinc-900 border border-zinc-800 rounded-lg flex flex-col items-center justify-center hover:border-white transition-all hover:scale-105 group overflow-hidden ${l.id >= 500 ? 'h-24 border-white/30' : 'aspect-square'}`}
                >
                  <span className="z-10 font-black text-center uppercase tracking-tighter text-xs" style={{ color: l.color }}>
                    {l.id >= 500 ? l.name : idx + 1}
                  </span>
                  {l.id >= 500 && <span className="text-[7px] text-zinc-500 font-bold mt-1 uppercase tracking-widest">Endurance Protocol</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <style>{`.custom-scroll::-webkit-scrollbar { width: 4px; } .custom-scroll::-webkit-scrollbar-thumb { background: #333; border-radius: 10px; }`}</style>
    </div>
  );
};

export default MenuLevels;
