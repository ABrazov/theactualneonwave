
import React, { useEffect, useRef } from 'react';
import { LevelConfig, WaveType, Player, Obstacle, ObstacleType, GameMode } from '../types';
import { CANVAS_WIDTH, CANVAS_HEIGHT, WAVE_ANGLES, COLORS, SPEED_MAP } from '../constants';
import { mulberry32, generateId } from '../utils';
import { 
  playJumpSound, 
  playPortalSound, 
  playCrashSound, 
  playModeSound, 
  playCheckpointSound,
  startMusic,
  stopMusic
} from '../audio';

const PHYSICS = {
  GRAVITY: 2600,
  TERMINAL_VELOCITY: 1200,
  UFO_JUMP: 590, 
  SHIP_THRUST: 4800,
  ORB_JUMP_FORCE: 900
};

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number; color: string; size: number;
}

interface GameEngineProps {
  level: LevelConfig; seed: number; waveType: WaveType;
  autoclicker: boolean; autoclickerCPS: number;
  practiceMode: boolean; perfMode: 'none' | 'basic' | 'full';
  isMusicEnabled: boolean;
  onGameOver: (win: boolean, distance: number, totalLen: number) => void;
  onUpdateProgress: (distance: number, totalLen: number, currentSpeed?: number, botStats?: { clicks: number, cps: number, maxCps: number, fps: number }) => void;
  onCheckpointChange: (count: number) => void;
}

const GameEngine: React.FC<GameEngineProps> = ({ 
  level, seed, waveType, autoclicker, autoclickerCPS, practiceMode, perfMode, isMusicEnabled, onGameOver, onUpdateProgress, onCheckpointChange
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const frameTimes = useRef<number[]>([]);
  
  const gameStateRef = useRef({
    playing: true, distance: 0, bgHue: 240,
    obstacles: [] as Obstacle[], particles: [] as Particle[],
    stars: Array.from({ length: 60 }, () => ({ x: Math.random() * CANVAS_WIDTH, y: Math.random() * CANVAS_HEIGHT, s: Math.random() * 2 })),
    shake: 0, rand: mulberry32(level.id + seed),
    checkpoints: [] as any[], flashEffect: 0,
    lastGeneratedWorldX: 0,
    lastFloorY: CANVAS_HEIGHT / 2 + 100,
    nextJumpAllowed: 0,
    lastBotDecisionTime: 0,
    totalClicks: 0, clickTimes: [] as number[],
    maxCps: 0,
    currentFps: 0
  });

  const playerRef = useRef<Player>({
    x: 180, y: CANVAS_HEIGHT / 2,
    vy: 0, size: 15, angle: 0,
    isHolding: false, gravityInverted: false, speedMultiplier: 1.0,
    isMini: false, mode: level.startingMode || 'WAVE', trail: []
  });

  const keysRef = useRef<Set<string>>(new Set());

  const spawnParticles = (x: number, y: number, color: string, count: number, speed: number = 200) => {
    const state = gameStateRef.current;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const s = Math.random() * speed;
      state.particles.push({
        x, y, vx: Math.cos(ang) * s, vy: Math.sin(ang) * s,
        life: 1, maxLife: 0.4 + Math.random() * 0.4,
        color, size: 1 + Math.random() * 3
      });
    }
  };

  const generateSegment = () => {
    const state = gameStateRef.current;
    const { obsFreq, features } = level;
    
    const nextWorldX = state.lastGeneratedWorldX + obsFreq;
    state.lastGeneratedWorldX = nextWorldX;

    const gap = level.gap;
    const prevY = state.lastFloorY;
    const change = (100 + state.rand() * 400) * (state.rand() > 0.5 ? 1 : -1);
    const margin = 120;
    let newGapTop = Math.max(margin, Math.min(CANVAS_HEIGHT - margin - gap, prevY - gap + change));
    
    state.obstacles.push({ id: generateId(), type: ObstacleType.WALL, worldX: nextWorldX, y: 0, w: 90, h: newGapTop, x: 0 });
    state.obstacles.push({ id: generateId(), type: ObstacleType.WALL, worldX: nextWorldX, y: newGapTop + gap, w: 90, h: CANVAS_HEIGHT, x: 0 });

    if (features.includes('spikes') && state.rand() < 0.5) {
      const onTop = state.rand() > 0.5;
      state.obstacles.push({ id: generateId(), type: ObstacleType.SPIKE, worldX: nextWorldX + 25, y: onTop ? newGapTop : newGapTop + gap, w: 40, h: 42, x: 0, data: { dir: onTop ? 'down' : 'up' } });
    }

    if (features.includes('portals') && state.rand() < 0.3) {
      const pTypes = [ObstacleType.PORTAL_GRAVITY, ObstacleType.PORTAL_SHIP, ObstacleType.PORTAL_UFO, ObstacleType.PORTAL_WAVE, ObstacleType.PORTAL_SIZE_MINI];
      const pType = pTypes[Math.floor(state.rand() * pTypes.length)];
      state.obstacles.push({ id: generateId(), type: pType as ObstacleType, worldX: nextWorldX + obsFreq/2.5, y: newGapTop - 20, w: 55, h: gap + 40, x: 0 });
    }
    
    state.lastFloorY = newGapTop + gap;

    if (state.obstacles.length > 200) state.obstacles = state.obstacles.filter(o => o.worldX > state.distance - 2000);
  };

  const handleAction = (isAuto = false) => {
    const p = playerRef.current;
    const state = gameStateRef.current;
    if (!state.playing) return;

    const activeOrb = state.obstacles.find(o => 
      o.type === ObstacleType.ORB_JUMP && 
      Math.hypot(p.x - (o.worldX - state.distance + p.x + o.w/2), p.y - (o.y + o.h/2)) < 70
    );

    if (activeOrb) {
      p.vy = p.gravityInverted ? PHYSICS.ORB_JUMP_FORCE : -PHYSICS.ORB_JUMP_FORCE;
      playJumpSound();
      spawnParticles(p.x, p.y, '#ffff00', 12, 250);
      state.totalClicks++;
      state.clickTimes.push(performance.now());
      return;
    }
    
    if (p.mode === 'UFO') {
      const now = performance.now();
      const minInterval = 1000 / autoclickerCPS;
      if (isAuto && now < state.nextJumpAllowed) return;

      p.vy = p.gravityInverted ? PHYSICS.UFO_JUMP : -PHYSICS.UFO_JUMP;
      
      playJumpSound();
      spawnParticles(p.x, p.y, '#fff', 8, 150);
      state.totalClicks++;
      state.clickTimes.push(now);
      if (isAuto) state.nextJumpAllowed = now + minInterval; 
    }
  };

  const checkCollisionAt = (y: number, worldX: number, p: Player, state: any, pSize: number) => {
    if (y < 0 || y > CANVAS_HEIGHT) return true;
    for (const o of state.obstacles) {
      const sx = o.worldX - worldX + p.x;
      if (sx > p.x + 500 || sx + o.w < p.x - 50) continue;
      
      if (o.type === ObstacleType.WALL) {
        if (p.x + pSize > sx && p.x - pSize < sx + o.w && y + pSize > o.y && y - pSize < o.y + o.h) return true;
      } else if (o.type === ObstacleType.SPIKE) {
        const cx = sx + o.w/2;
        const cy = o.data.dir === 'up' ? o.y - 8 : o.y + 8;
        if (Math.hypot(p.x - cx, y - cy) < pSize + 10) return true;
      }
    }
    return false;
  };

  const updateBotLogic = (currentSpeed: number, dt: number) => {
    const p = playerRef.current;
    const state = gameStateRef.current;
    const pSize = p.isMini ? 9 : 14;
    const simDt = 0.008; 
    const steps = 450;
    
    // El bot solo reacciona según su CPS configurado para simular 'velocidad'
    const now = performance.now();
    const decisionInterval = 1000 / autoclickerCPS;
    if (now - state.lastBotDecisionTime < decisionInterval) return;
    state.lastBotDecisionTime = now;

    const simulate = (isHolding: boolean, isJump: boolean = false) => {
      let sY = p.y;
      let sVy = isJump ? (p.gravityInverted ? PHYSICS.UFO_JUMP : -PHYSICS.UFO_JUMP) : p.vy;
      let sDist = state.distance;
      const angleRad = WAVE_ANGLES[waveType as keyof typeof WAVE_ANGLES] * (Math.PI / 180);

      let minSafety = steps;
      for (let i = 0; i < steps; i++) {
        sDist += currentSpeed * simDt;
        if (p.mode === 'WAVE') {
          const up = p.gravityInverted ? !isHolding : isHolding;
          sY += (up ? -1 : 1) * currentSpeed * Math.tan(angleRad) * simDt;
        } else {
          const g = PHYSICS.GRAVITY * (p.gravityInverted ? -1 : 1);
          const t = (p.mode === 'SHIP' ? PHYSICS.SHIP_THRUST : 0) * (p.gravityInverted ? -1 : 1);
          sVy += g * simDt;
          if (isHolding && p.mode === 'SHIP') sVy -= t * simDt;
          sVy = Math.max(-PHYSICS.TERMINAL_VELOCITY, Math.min(PHYSICS.TERMINAL_VELOCITY, sVy));
          let nextY = sY + sVy * simDt;
          if (checkCollisionAt(nextY, sDist, p, state, pSize)) sVy = 0; else sY = nextY;
        }
        if (checkCollisionAt(sY, sDist, p, state, pSize + 12)) { minSafety = i; break; }
      }
      return { safety: minSafety };
    };

    if (p.mode === 'WAVE' || p.mode === 'SHIP') {
      const resH = simulate(true); const resNH = simulate(false);
      p.isHolding = resH.safety > resNH.safety;
    } else {
      const activeOrb = state.obstacles.find(o => o.type === ObstacleType.ORB_JUMP && Math.hypot(p.x - (o.worldX - state.distance + p.x + o.w/2), p.y - (o.y + o.h/2)) < 75);
      if (activeOrb) handleAction(true);
      else {
        const resNoJump = simulate(false);
        const resJump = simulate(false, true);
        if (resNoJump.safety < 100 && resJump.safety > resNoJump.safety + 5) handleAction(true);
      }
    }
  };

  const update = (dt: number) => {
    const state = gameStateRef.current;
    const p = playerRef.current;
    if (!state.playing) return;

    if (state.flashEffect > 0) state.flashEffect -= dt * 2;
    state.bgHue = (state.bgHue + dt * 10) % 360;

    const currentSpeed = level.speed * p.speedMultiplier;
    if (autoclicker) updateBotLogic(currentSpeed, dt);

    const isActive = keysRef.current.has('Space') || keysRef.current.has('ArrowUp') || keysRef.current.has('KeyW') || p.isHolding;

    if (p.mode === 'WAVE') {
      const angle = WAVE_ANGLES[waveType as keyof typeof WAVE_ANGLES];
      const moveUp = p.gravityInverted ? !isActive : isActive;
      p.y += (moveUp ? -1 : 1) * currentSpeed * Math.tan(angle * Math.PI / 180) * dt;
      p.angle = (moveUp ? -angle : angle) * Math.PI / 180;
    } else {
      const g = PHYSICS.GRAVITY * (p.gravityInverted ? -1 : 1);
      const t = (p.mode === 'SHIP' ? PHYSICS.SHIP_THRUST : 0) * (p.gravityInverted ? -1 : 1);
      p.vy += g * dt;
      if (isActive && p.mode === 'SHIP') p.vy -= t * dt;
      if (isActive && p.mode === 'UFO') handleAction();

      p.vy = Math.max(-PHYSICS.TERMINAL_VELOCITY, Math.min(PHYSICS.TERMINAL_VELOCITY, p.vy));
      let nextY = p.y + p.vy * dt;
      const pSize = p.isMini ? 9 : 14;

      if (checkCollisionAt(nextY, state.distance, p, state, pSize)) {
          p.vy = 0;
      } else {
          p.y = nextY;
          p.angle = (p.vy / PHYSICS.TERMINAL_VELOCITY) * (Math.PI / 4);
      }
    }

    state.distance += currentSpeed * dt;
    p.trail.push({ x: p.x, y: p.y, distance: state.distance, mode: p.mode, inverted: p.gravityInverted });
    if (p.trail.length > 120) p.trail.shift();

    if (state.lastGeneratedWorldX < state.distance + CANVAS_WIDTH + 800) generateSegment();

    if (checkCollisions(p, state) || p.y < -50 || p.y > CANVAS_HEIGHT + 50) {
      if (practiceMode && state.checkpoints.length > 0) {
         state.playing = false; setTimeout(() => restoreCheckpoint(), 120);
      } else {
        state.playing = false; state.shake = 35;
        spawnParticles(p.x, p.y, '#fff', 30, 450);
        playCrashSound(); stopMusic();
        onGameOver(false, state.distance, level.length);
      }
    }

    const now = performance.now();
    state.clickTimes = state.clickTimes.filter(t => now - t < 1000);
    const currentCPS = state.clickTimes.length;
    if (currentCPS > state.maxCps) state.maxCps = currentCPS;

    onUpdateProgress(state.distance, level.length, currentSpeed, { 
      clicks: state.totalClicks, cps: currentCPS, maxCps: state.maxCps, fps: state.currentFps
    });
    
    if (state.distance >= level.length) {
      state.playing = false; stopMusic();
      onGameOver(true, state.distance, level.length);
    }
  };

  const checkCollisions = (p: Player, state: any) => {
    const pSize = p.isMini ? 9 : 14;
    for (const o of state.obstacles) {
      const sx = o.worldX - state.distance + p.x;
      if (sx > p.x + 150 || sx + o.w < p.x - 50) continue;

      if (o.type === ObstacleType.WALL) {
        if (p.x + pSize > sx && p.x - pSize < sx + o.w && p.y + pSize > o.y && p.y - pSize < o.y + o.h) return true;
      } else if (o.type === ObstacleType.SPIKE) {
        const cx = sx + o.w/2;
        const cy = o.data.dir === 'up' ? o.y - 8 : o.y + 8;
        if (Math.hypot(p.x - cx, p.y - cy) < pSize + 8) return true;
      } else if (o.type === ObstacleType.PAD_GRAVITY) {
        if (p.x + pSize > sx && p.x - pSize < sx + o.w && p.y + pSize > o.y && p.y - pSize < o.y + o.h) {
          p.gravityInverted = !p.gravityInverted;
          p.vy = p.gravityInverted ? 350 : -350; 
          playPortalSound(); state.flashEffect = 0.2;
        }
      } else if (o.type.startsWith('PORTAL_')) {
        if (p.x + pSize > sx && p.x - pSize < sx + o.w && p.y + pSize > o.y && p.y - pSize < o.y + o.h) {
          handlePortal(o, p, state);
        }
      }
    }
    return false;
  };

  const handlePortal = (o: Obstacle, p: Player, state: any) => {
    if (o.data?.triggered) return;
    let activated = false;
    if (o.type === ObstacleType.PORTAL_GRAVITY) { p.gravityInverted = !p.gravityInverted; activated = true; }
    else if (o.type === ObstacleType.PORTAL_UFO && p.mode !== 'UFO') { p.mode = 'UFO'; activated = true; playModeSound(); }
    else if (o.type === ObstacleType.PORTAL_SHIP && p.mode !== 'SHIP') { p.mode = 'SHIP'; activated = true; playModeSound(); }
    else if (o.type === ObstacleType.PORTAL_WAVE && p.mode !== 'WAVE') { p.mode = 'WAVE'; activated = true; playModeSound(); }
    else if (o.type === ObstacleType.PORTAL_SIZE_MINI && !p.isMini) { p.isMini = true; activated = true; }
    else if (o.type === ObstacleType.PORTAL_SIZE_LARGE && p.isMini) { p.isMini = false; activated = true; }
    const speedVal = SPEED_MAP[o.type];
    if (speedVal) { p.speedMultiplier = speedVal; activated = true; }
    if (activated) { o.data = { triggered: true }; playPortalSound(); state.flashEffect = 0.4; }
  };

  const restoreCheckpoint = () => {
    const s = gameStateRef.current; const p = playerRef.current;
    const cp = s.checkpoints[s.checkpoints.length - 1];
    if (cp) {
      s.distance = cp.distance; p.y = cp.y; p.vy = cp.vy;
      p.gravityInverted = cp.gravityInverted; p.speedMultiplier = cp.speedMultiplier;
      p.isMini = cp.isMini; p.mode = cp.mode;
      s.playing = true; p.trail = [];
      if (isMusicEnabled) startMusic(true);
    }
  };

  const drawObstacle = (ctx: CanvasRenderingContext2D, o: Obstacle, sx: number) => {
    if (o.type === ObstacleType.ORB_JUMP) {
      ctx.save(); ctx.beginPath(); ctx.arc(sx + o.w/2, o.y + o.h/2, o.w/2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 0, 0.4)'; ctx.strokeStyle = '#ffff00'; ctx.lineWidth = 3;
      ctx.shadowBlur = 15; ctx.shadowColor = '#ffff00'; ctx.fill(); ctx.stroke(); ctx.restore();
    } else if (o.type === ObstacleType.PAD_GRAVITY) {
      ctx.save(); ctx.fillStyle = '#ffff00'; ctx.shadowBlur = 10; ctx.shadowColor = '#ffff00';
      ctx.fillRect(sx, o.y, o.w, o.h); ctx.restore();
    } else if (o.type.startsWith('PORTAL_')) drawPortal(ctx, o, sx);
  };

  const drawPortal = (ctx: CanvasRenderingContext2D, o: Obstacle, sx: number) => {
    ctx.save();
    let color = '#fff'; let icon = '';
    switch(o.type) {
      case ObstacleType.PORTAL_GRAVITY: color = COLORS.portal_gravity; break;
      case ObstacleType.PORTAL_SHIP: color = COLORS.portal_ship; break;
      case ObstacleType.PORTAL_UFO: color = COLORS.portal_ufo; break;
      case ObstacleType.PORTAL_WAVE: color = COLORS.portal_wave; break;
      case ObstacleType.PORTAL_SIZE_MINI: color = COLORS.portal_size_mini; break;
      case ObstacleType.PORTAL_SIZE_LARGE: color = COLORS.portal_size_large; break;
      case ObstacleType.PORTAL_SPEED_YELLOW: color = COLORS.portal_speed_yellow; break;
      case ObstacleType.PORTAL_SPEED_BLUE: color = COLORS.portal_speed_blue; icon = '>>'; break;
      case ObstacleType.PORTAL_SPEED_GREEN: color = COLORS.portal_speed_green; icon = '>>>'; break;
      case ObstacleType.PORTAL_SPEED_PINK: color = COLORS.portal_speed_pink; icon = '>>>>'; break;
      case ObstacleType.PORTAL_SPEED_RED: color = COLORS.portal_speed_red; icon = '>>>>>'; break;
    }
    ctx.shadowBlur = 15; ctx.shadowColor = color; ctx.strokeStyle = color; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(sx + o.w/2, o.y + o.h/2, o.w/2, o.h/2, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = color + '22'; ctx.fill(); ctx.fillStyle = color; ctx.font = '900 14px Orbitron'; ctx.textAlign = 'center';
    if (icon) ctx.fillText(icon, sx + o.w/2, o.y + o.h/2 + 5);
    else ctx.fillText(o.type.replace('PORTAL_', '').substring(0, 1), sx + o.w/2, o.y + o.h/2 + 5);
    ctx.restore();
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    const state = gameStateRef.current;
    const p = playerRef.current;
    ctx.fillStyle = `hsl(${state.bgHue || 240}, 25%, 3%)`; ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.save();
    if (state.shake > 0) { ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake); state.shake *= 0.92; }
    ctx.strokeStyle = '#0a1428'; ctx.lineWidth = 1;
    const gridOffset = (state.distance * 0.4) % 100;
    for (let x = -gridOffset; x < CANVAS_WIDTH; x += 100) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, CANVAS_HEIGHT); ctx.stroke(); }
    for (let y = 0; y < CANVAS_HEIGHT; y += 100) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CANVAS_WIDTH, y); ctx.stroke(); }
    if (p.trail.length > 1) {
      ctx.beginPath(); ctx.moveTo(p.trail[0].distance - state.distance + p.x, p.trail[0].y);
      p.trail.forEach(t => ctx.lineTo(t.distance - state.distance + p.x, t.y));
      ctx.strokeStyle = level.color; ctx.lineWidth = p.isMini ? 4 : 8; ctx.lineCap = 'round';
      ctx.shadowBlur = 10; ctx.shadowColor = level.color; ctx.stroke();
    }
    state.obstacles.forEach(o => {
      const sx = o.worldX - state.distance + p.x;
      if (sx < -200 || sx > CANVAS_WIDTH + 200) return;
      if (o.type === ObstacleType.WALL) {
        ctx.fillStyle = level.color;
        ctx.shadowBlur = 15; ctx.shadowColor = level.color;
        ctx.fillRect(sx, o.y, o.w, o.h);
        ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2; ctx.strokeRect(sx + 4, o.y + 4, o.w - 8, o.h - 8);
        ctx.shadowBlur = 0;
      } else if (o.type === ObstacleType.SPIKE) {
        ctx.fillStyle = COLORS.spike; ctx.beginPath();
        if (o.data.dir === 'up') { ctx.moveTo(sx, o.y); ctx.lineTo(sx + o.w/2, o.y - o.h); ctx.lineTo(sx + o.w, o.y); }
        else { ctx.moveTo(sx, o.y); ctx.lineTo(sx + o.w/2, o.y + o.h); ctx.lineTo(sx + o.w, o.y); }
        ctx.fill();
      } else drawObstacle(ctx, o, sx);
    });
    state.particles.forEach(part => { ctx.globalAlpha = part.life; ctx.fillStyle = part.color; ctx.fillRect(part.x, part.y, part.size, part.size); });
    ctx.globalAlpha = 1;
    if (state.playing) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
      if (p.isMini) ctx.scale(0.7, 0.7);
      ctx.fillStyle = '#ffffff'; ctx.shadowBlur = 20; ctx.shadowColor = '#fff';
      if (p.mode === 'WAVE') { ctx.beginPath(); ctx.moveTo(-15, -15); ctx.lineTo(15, 0); ctx.lineTo(-15, 15); ctx.fill(); }
      else if (p.mode === 'SHIP') { ctx.fillRect(-18, -10, 36, 20); ctx.strokeRect(-14, -6, 28, 12); }
      else if (p.mode === 'UFO') { ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#000'; ctx.stroke(); }
      ctx.restore();
    }
    if (state.flashEffect > 0) { ctx.fillStyle = `rgba(255, 255, 255, ${state.flashEffect * 0.4})`; ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT); }
    ctx.restore();
  };

  const loop = (time: number) => {
    const dt = Math.min(0.032, (time - lastTimeRef.current) / 1000);
    lastTimeRef.current = time;
    frameTimes.current.push(time);
    while(frameTimes.current.length > 0 && frameTimes.current[0] <= time - 1000) frameTimes.current.shift();
    gameStateRef.current.currentFps = frameTimes.current.length;
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) { update(dt); draw(ctx); }
    requestRef.current = requestAnimationFrame(loop);
  };

  useEffect(() => {
    gameStateRef.current.obstacles = [];
    for (let i = 0; i < 20; i++) generateSegment();
    if (isMusicEnabled) startMusic(practiceMode);
    lastTimeRef.current = performance.now();
    requestRef.current = requestAnimationFrame(loop);
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current.add(e.code);
      if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) handleAction();
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
    return () => { stopMusic(); cancelAnimationFrame(requestRef.current); window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); };
  }, [level, isMusicEnabled]);

  return (
    <canvas ref={canvasRef} width={CANVAS_WIDTH} height={CANVAS_HEIGHT} className="block w-full h-full cursor-none"
      onMouseDown={() => { playerRef.current.isHolding = true; handleAction(); }}
      onMouseUp={() => { playerRef.current.isHolding = false; }} />
  );
};

export default GameEngine;
