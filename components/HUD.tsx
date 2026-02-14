
import React from 'react';
import { WaveType } from '../types';

interface HUDProps {
  levelName: string;
  color: string;
  waveType: WaveType;
  progress: number;
  distance: number;
  isInfinite: boolean;
  autoclicker: boolean;
  autoclickerCPS: number;
  practiceMode: boolean;
  checkpointCount: number;
  showProgressBar: boolean;
  showProgressPercent: boolean;
  isMusicEnabled: boolean;
  currentSpeed?: number;
  botClicks?: number;
  botCPS?: number;
  botMaxCPS?: number;
  fps?: number;
  perfMode?: 'none' | 'basic' | 'full';
}

const HUD: React.FC<HUDProps> = ({ 
  levelName, color, waveType, progress, distance, 
  isInfinite, autoclicker, autoclickerCPS, practiceMode, checkpointCount,
  showProgressBar, showProgressPercent, isMusicEnabled,
  currentSpeed, botClicks, botCPS, botMaxCPS, fps, perfMode = 'full'
}) => {
  if (perfMode === 'none' && !showProgressBar && !showProgressPercent) return null;

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col p-6 z-10">
      {/* Top Section */}
      <div className="w-full flex justify-between items-start">
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1">
            <span className="text-xl font-bold uppercase tracking-widest" style={{ color }}>{levelName}</span>
            <div className="flex gap-2">
              <span className="px-3 py-0.5 rounded border border-white text-[10px] font-bold text-white uppercase">{waveType}</span>
              {currentSpeed !== undefined && (
                <span className="px-3 py-0.5 rounded border border-white/20 bg-white/5 text-[10px] font-black uppercase text-zinc-300">
                  {(currentSpeed / 100).toFixed(1)}X
                </span>
              )}
              {autoclicker && (
                <span className="px-3 py-0.5 rounded border border-emerald-500 bg-emerald-500/10 text-emerald-500 text-[10px] font-black uppercase">
                  AUTOPILOT: {autoclickerCPS}Hz
                </span>
              )}
              {practiceMode && (
                <span className="px-3 py-0.5 rounded border border-purple-500 bg-purple-500/10 text-purple-500 text-[10px] font-black uppercase">
                  PRACTICE: {checkpointCount}
                </span>
              )}
            </div>
          </div>
        </div>

        {!isInfinite && (showProgressBar || showProgressPercent) && (
          <div className="absolute top-8 left-1/2 -translate-x-1/2 flex items-center gap-4 bg-black/40 px-4 py-2 rounded-full border border-white/5">
            {showProgressBar && (
              <div className="w-40 h-1 bg-zinc-800 rounded-full overflow-hidden">
                <div className="h-full bg-white transition-all duration-300" style={{ width: `${progress}%` }} />
              </div>
            )}
            {showProgressPercent && (
              <span className="text-xs font-black text-white font-mono">{progress.toFixed(1)}%</span>
            )}
          </div>
        )}
      </div>

      {/* Bottom Right - Clicker & Performance Counter */}
      {perfMode !== 'none' && (
        <div className="absolute bottom-6 right-6 flex flex-col items-end gap-1 bg-black/40 backdrop-blur-md border border-white/10 p-3 rounded-xl min-w-[120px]">
          {perfMode === 'full' && (
             <div className="flex justify-between w-full gap-4">
                <span className="text-[9px] font-black text-zinc-500 uppercase">Clicks</span>
                <span className="text-[10px] font-black text-white font-mono">{botClicks || 0}</span>
             </div>
          )}
          <div className="flex justify-between w-full gap-4">
            <span className="text-[9px] font-black text-zinc-500 uppercase">CPS</span>
            <span className="text-[10px] font-black text-emerald-400 font-mono">{botCPS?.toFixed(1) || '0.0'}</span>
          </div>
          {perfMode === 'full' && (
             <div className="flex justify-between w-full gap-4">
                <span className="text-[9px] font-black text-zinc-500 uppercase">Max</span>
                <span className="text-[10px] font-black text-amber-500 font-mono">{botMaxCPS || 0}</span>
             </div>
          )}
          <div className="flex justify-between w-full gap-4 border-t border-white/5 pt-1 mt-1">
            <span className="text-[9px] font-black text-zinc-500 uppercase">FPS</span>
            <span className="text-[10px] font-black text-cyan-400 font-mono">{fps || 0}</span>
          </div>
        </div>
      )}

      {practiceMode && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-center opacity-40">
           <span className="text-[8px] font-black tracking-[0.4em] uppercase text-white">Press Z to set Checkpoint | Press X to Undo</span>
        </div>
      )}
    </div>
  );
};

export default HUD;
