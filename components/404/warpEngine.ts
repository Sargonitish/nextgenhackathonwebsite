export const CONFIG = {
  TARGET_LY: 404,
  MAX_LIVES: 3,
  BASE_WARP_SPEED: 1.0,
  MAX_WARP_SPEED: 3.1,
  LY_PER_SECOND_BASE: 13.5,
  SHIP_SPEED: 540, // px/sec for keyboard
  SHIP_LERP: 16, // pointer/touch smoothing
  SHIP_RADIUS: 15,
  INVULN_DURATION: 1.35, // seconds after hit
  DEBRIS_POOL_SIZE: 90,
  COLLECTIBLE_POOL_SIZE: 20,
  PARTICLE_POOL_SIZE: 80,
  RAIN_POOL_SIZE: 40,
  STARS_MOBILE: 250,
  STARS_DESKTOP: 600,
  SPAWN_INTERVAL_BASE: 0.42, // seconds
  SPAWN_INTERVAL_MIN: 0.17,
  TOKEN_SPAWN_INTERVAL: 3.2,
  COFFEE_SPAWN_CHANCE: 0.16,
  EVENT_MIN_INTERVAL: 6.0,
  EVENT_MAX_INTERVAL: 10.0,
  MAX_ACTIVE_EVENTS: 2,
  MAX_DT: 0.05,
};

export type ChaosEventType =
  | 'LAG_SPIKE'
  | 'MERGE_CONFLICT'
  | 'CTRL_Z'
  | 'HOTFIX_PROD'
  | 'DARK_MODE_BUG'
  | 'STACK_OVERFLOW'
  | 'GRAVITY_EXE'
  | 'RAIN_404';

export interface ActiveChaosEvent {
  type: ChaosEventType;
  label: string;
  sublabel: string;
  remaining: number;
  duration: number;
}

interface Star {
  x: number;
  y: number;
  z: number;
  prevZ: number;
  isYellow: boolean;
}

interface Debris {
  active: boolean;
  x: number; // normalized offset from center (-1.2 .. 1.2)
  y: number;
  z: number; // 1.0 (far) -> 0.02 (near)
  label: string;
  halfW: number;
  halfH: number;
}

interface Collectible {
  active: boolean;
  x: number;
  y: number;
  z: number;
  kind: 'token' | 'coffee';
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  symbol: string;
}

interface RainDrop {
  x: number;
  y: number;
  speed: number;
}

interface SnapshotFrame {
  items: { idx: number; z: number }[];
}

const DEBRIS_LABELS = [
  'undefined',
  'NaN',
  'null',
  ';',
  '{}',
  '404',
  '500',
  'CORS',
  'merge conflict',
  'rm -rf',
  'TODO',
  '[BUG]',
  'segfault',
  'works on my machine',
  'npm ERR!',
  'missing ;',
];

const HIT_MESSAGES = [
  'TypeError: you is not a function',
  'ReferenceError: brakes is not defined',
  'Uncaught SyntaxError: Unexpected debris',
  '502 Bad Gateway: Hull integrity compromised',
  'FATAL: NullPointerException at shield.ts:42',
];

const EVENT_POOL: ChaosEventType[] = [
  'LAG_SPIKE',
  'MERGE_CONFLICT',
  'CTRL_Z',
  'HOTFIX_PROD',
  'DARK_MODE_BUG',
  'STACK_OVERFLOW',
  'GRAVITY_EXE',
  'RAIN_404',
];

export interface HudSnapshot {
  distanceLy: number;
  targetLy: number;
  warpSpeed: number;
  lives: number;
  hasShield: boolean;
  activeEvents: ActiveChaosEvent[];
  bannerText: string | null;
  bannerSubtext: string | null;
  hitMessage: string | null;
  damageFlash: number; // 0..1
  lagFrozen: boolean;
  gravityInverted: boolean;
  darkModeInverted: boolean;
  status: 'playing' | 'won' | 'lost';
}

export interface EngineCallbacks {
  onCollectToken?: () => void;
  onCollectShield?: () => void;
  onHit?: () => void;
  onEvent?: () => void;
  onGameOver?: (finalLy: number, won: boolean) => void;
}

export class WarpEngine {
  width = 1280;
  height = 720;
  targetLy = CONFIG.TARGET_LY;

  shipX = 640;
  shipY = 560;
  pointerTargetX: number | null = null;
  pointerTargetY: number | null = null;
  keys = { left: false, right: false, up: false, down: false };

  distanceLy = 0;
  warpSpeed = CONFIG.BASE_WARP_SPEED;
  lives = CONFIG.MAX_LIVES;
  hasShield = false;
  invulnTimer = 0;
  shakeTimer = 0;
  damageFlash = 0;
  status: 'playing' | 'won' | 'lost' = 'playing';

  spawnTimer = 0;
  tokenTimer = 1.4;
  nextEventTimer = 6.5;
  bannerTimer = 0;
  bannerText: string | null = null;
  bannerSubtext: string | null = null;
  hitMsgTimer = 0;
  hitMessage: string | null = null;

  stars: Star[] = [];
  debrisPool: Debris[] = [];
  collectiblePool: Collectible[] = [];
  particlePool: Particle[] = [];
  rainPool: RainDrop[] = [];
  activeEvents: ActiveChaosEvent[] = [];
  historyBuffer: SnapshotFrame[] = [];
  historySampleTimer = 0;

  callbacks: EngineCallbacks;
  motionEnabled = true;

  constructor(callbacks: EngineCallbacks = {}, targetLy = CONFIG.TARGET_LY) {
    this.callbacks = callbacks;
    this.targetLy = targetLy;
    this.initPools();
  }

  private initPools() {
    this.debrisPool = Array.from({ length: CONFIG.DEBRIS_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 1,
      label: '404',
      halfW: 36,
      halfH: 14,
    }));

    this.collectiblePool = Array.from({ length: CONFIG.COLLECTIBLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 1,
      kind: 'token',
    }));

    this.particlePool = Array.from({ length: CONFIG.PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.6,
      color: '#FFD23F',
      symbol: '',
    }));

    this.rainPool = Array.from({ length: CONFIG.RAIN_POOL_SIZE }, () => ({
      x: Math.random() * 1400,
      y: Math.random() * 900,
      speed: 260 + Math.random() * 240,
    }));
  }

  resize(width: number, height: number) {
    this.width = Math.max(320, width);
    this.height = Math.max(400, height);
    const desiredStars = this.width < 768 ? CONFIG.STARS_MOBILE : CONFIG.STARS_DESKTOP;
    if (this.stars.length !== desiredStars) {
      this.stars = Array.from({ length: desiredStars }, () => ({
        x: (Math.random() - 0.5) * 2.4,
        y: (Math.random() - 0.5) * 2.4,
        z: Math.random(),
        prevZ: 1,
        isYellow: Math.random() < 0.22,
      }));
    }
    this.shipX = Math.min(Math.max(24, this.shipX), this.width - 24);
    this.shipY = Math.min(Math.max(80, this.shipY), this.height - 32);
  }

  reset(debugEvent?: ChaosEventType | null) {
    this.distanceLy = 0;
    this.warpSpeed = CONFIG.BASE_WARP_SPEED;
    this.lives = CONFIG.MAX_LIVES;
    this.hasShield = false;
    this.invulnTimer = 0;
    this.shakeTimer = 0;
    this.damageFlash = 0;
    this.status = 'playing';
    this.spawnTimer = 0.2;
    this.tokenTimer = 1.2;
    this.nextEventTimer = 6.5;
    this.bannerTimer = 0;
    this.bannerText = null;
    this.bannerSubtext = null;
    this.hitMsgTimer = 0;
    this.hitMessage = null;
    this.activeEvents = [];
    this.historyBuffer = [];
    this.shipX = this.width * 0.5;
    this.shipY = this.height * 0.78;
    this.pointerTargetX = null;
    this.pointerTargetY = null;

    for (const d of this.debrisPool) d.active = false;
    for (const c of this.collectiblePool) c.active = false;
    for (const p of this.particlePool) p.active = false;

    if (debugEvent && EVENT_POOL.includes(debugEvent)) {
      this.triggerEvent(debugEvent);
    }
  }

  private hasEvent(type: ChaosEventType): boolean {
    return this.activeEvents.some((e) => e.type === type);
  }

  triggerEvent(forcedType?: ChaosEventType) {
    if (this.activeEvents.length >= CONFIG.MAX_ACTIVE_EVENTS && !forcedType) return;

    const available = EVENT_POOL.filter((t) => !this.hasEvent(t));
    const type =
      forcedType ||
      available[Math.floor(Math.random() * available.length)] ||
      'HOTFIX_PROD';

    this.callbacks.onEvent?.();

    switch (type) {
      case 'LAG_SPIKE':
        this.activeEvents.push({
          type,
          label: 'LAG SPIKE',
          sublabel: 'Main thread blocked... 600ms',
          remaining: 0.6,
          duration: 0.6,
        });
        this.announce('LAG SPIKE', 'Main thread frozen...');
        break;
      case 'MERGE_CONFLICT':
        this.activeEvents.push({
          type,
          label: 'MERGE CONFLICT',
          sublabel: '<<<<<<< HEAD (controls inverted)',
          remaining: 4.0,
          duration: 4.0,
        });
        this.announce('<<<<<<< HEAD', 'MERGE CONFLICT: Controls inverted!');
        break;
      case 'CTRL_Z': {
        // Rewind debris back by ~2 seconds of history if available
        const frame = this.historyBuffer[0];
        if (frame) {
          for (const snap of frame.items) {
            const d = this.debrisPool[snap.idx];
            if (d && d.active) {
              d.z = Math.min(0.98, snap.z);
            }
          }
        }
        this.activeEvents.push({
          type,
          label: 'CTRL+Z',
          sublabel: 'Reverting last 2s of debris...',
          remaining: 1.2,
          duration: 1.2,
        });
        this.announce('CTRL+Z', 'Rewinding debris timeline!');
        break;
      }
      case 'HOTFIX_PROD':
        this.activeEvents.push({
          type,
          label: 'HOTFIX IN PROD',
          sublabel: '2x Warp Velocity!',
          remaining: 3.0,
          duration: 3.0,
        });
        this.announce('HOTFIX IN PROD', '2x Speed! Hold on!');
        break;
      case 'DARK_MODE_BUG':
        this.activeEvents.push({
          type,
          label: 'DARK MODE BUG',
          sublabel: 'CSS palette inverted!',
          remaining: 2.0,
          duration: 2.0,
        });
        this.announce('DARK MODE BUG', 'Palette inverted!');
        break;
      case 'STACK_OVERFLOW':
        this.spawnStackOverflowWall();
        this.activeEvents.push({
          type,
          label: 'STACK OVERFLOW',
          sublabel: 'Find the single gap in the wall!',
          remaining: 2.2,
          duration: 2.2,
        });
        this.announce('STACK OVERFLOW', 'Debris wall incoming — find the gap!');
        break;
      case 'GRAVITY_EXE':
        this.activeEvents.push({
          type,
          label: 'GRAVITY.EXE STOPPED',
          sublabel: 'Viewport inverted 180°',
          remaining: 3.0,
          duration: 3.0,
        });
        this.announce('GRAVITY.EXE STOPPED', 'Orientation flipped 180°!');
        break;
      case 'RAIN_404':
        this.activeEvents.push({
          type,
          label: '404 RAIN',
          sublabel: 'Harmless telemetry noise',
          remaining: 4.5,
          duration: 4.5,
        });
        this.announce('404 RAIN', 'Telemetry interference detected');
        break;
    }
  }

  private announce(title: string, sub: string) {
    this.bannerText = title;
    this.bannerSubtext = sub;
    this.bannerTimer = 1.35;
  }

  private spawnStackOverflowWall() {
    const gapIndex = Math.floor(Math.random() * 6);
    const cols = 6;
    for (let i = 0; i < cols; i++) {
      if (i === gapIndex) continue;
      const nx = -0.85 + (i / (cols - 1)) * 1.7;
      const ny = (Math.random() - 0.5) * 0.2 + 0.35;
      this.spawnDebrisAt(nx, ny, 0.98, '404');
    }
  }

  private spawnDebrisAt(nx: number, ny: number, z = 1.0, forcedLabel?: string) {
    const slot = this.debrisPool.find((d) => !d.active);
    if (!slot) return;
    const label =
      forcedLabel || DEBRIS_LABELS[Math.floor(Math.random() * DEBRIS_LABELS.length)];
    slot.active = true;
    slot.x = nx;
    slot.y = ny;
    slot.z = z;
    slot.label = label;
    slot.halfW = Math.max(24, label.length * 4.8 + 12);
    slot.halfH = 14;
  }

  private spawnCollectible() {
    const slot = this.collectiblePool.find((c) => !c.active);
    if (!slot) return;
    slot.active = true;
    slot.x = (Math.random() - 0.5) * 1.5;
    slot.y = (Math.random() - 0.5) * 1.2;
    slot.z = 1.0;
    slot.kind = Math.random() < CONFIG.COFFEE_SPAWN_CHANCE ? 'coffee' : 'token';
  }

  private spawnParticles(x: number, y: number, color: string, count = 12, symbol = '') {
    let spawned = 0;
    for (const p of this.particlePool) {
      if (p.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 220;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = 0.55 + Math.random() * 0.25;
      p.maxLife = p.life;
      p.color = color;
      p.symbol = symbol;
      spawned++;
      if (spawned >= count) break;
    }
  }

  update(rawDt: number) {
    if (this.status !== 'playing') return;
    const dt = Math.min(CONFIG.MAX_DT, Math.max(0.001, rawDt));

    // Update active event timers
    const lagActive = this.hasEvent('LAG_SPIKE');
    for (let i = this.activeEvents.length - 1; i >= 0; i--) {
      this.activeEvents[i].remaining -= dt;
      if (this.activeEvents[i].remaining <= 0) {
        const ended = this.activeEvents[i].type;
        this.activeEvents.splice(i, 1);
        if (ended === 'LAG_SPIKE') {
          // Jump debris forward slightly after lag spike
          for (const d of this.debrisPool) {
            if (d.active) d.z -= 0.14;
          }
        }
      }
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) {
        this.bannerText = null;
        this.bannerSubtext = null;
      }
    }
    if (this.hitMsgTimer > 0) {
      this.hitMsgTimer = Math.max(0, this.hitMsgTimer - dt);
      if (this.hitMsgTimer === 0) this.hitMessage = null;
    }
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);

    if (lagActive) {
      return; // Freeze simulation during LAG SPIKE
    }

    // Difficulty curve
    const progress = Math.min(1, this.distanceLy / this.targetLy);
    const hotfixMultiplier = this.hasEvent('HOTFIX_PROD') ? 2.0 : 1.0;
    this.warpSpeed =
      (CONFIG.BASE_WARP_SPEED + progress * (CONFIG.MAX_WARP_SPEED - CONFIG.BASE_WARP_SPEED)) *
      hotfixMultiplier;

    // Advance distance
    this.distanceLy = Math.min(
      this.targetLy,
      this.distanceLy + CONFIG.LY_PER_SECOND_BASE * this.warpSpeed * dt
    );

    if (this.distanceLy >= this.targetLy) {
      this.status = 'won';
      this.spawnParticles(this.shipX, this.shipY, '#FFD23F', 30, '</>');
      this.callbacks.onGameOver?.(this.targetLy, true);
      return;
    }

    // Ship movement (inverted during MERGE_CONFLICT)
    const invert = this.hasEvent('MERGE_CONFLICT') ? -1 : 1;
    let dx = 0;
    let dy = 0;
    if (this.keys.left) dx -= 1;
    if (this.keys.right) dx += 1;
    if (this.keys.up) dy -= 1;
    if (this.keys.down) dy += 1;

    if (dx !== 0 || dy !== 0) {
      this.pointerTargetX = null;
      this.pointerTargetY = null;
      const len = Math.hypot(dx, dy) || 1;
      this.shipX += (dx / len) * invert * CONFIG.SHIP_SPEED * dt;
      this.shipY += (dy / len) * invert * CONFIG.SHIP_SPEED * dt;
    } else if (this.pointerTargetX !== null && this.pointerTargetY !== null) {
      const tx =
        invert === 1 ? this.pointerTargetX : this.width - this.pointerTargetX;
      const ty =
        invert === 1 ? this.pointerTargetY : this.height - this.pointerTargetY;
      this.shipX += (tx - this.shipX) * Math.min(1, CONFIG.SHIP_LERP * dt);
      this.shipY += (ty - this.shipY) * Math.min(1, CONFIG.SHIP_LERP * dt);
    }

    this.shipX = Math.min(Math.max(24, this.shipX), this.width - 24);
    this.shipY = Math.min(Math.max(76, this.shipY), this.height - 28);

    // Stars
    const starDz = 0.55 * this.warpSpeed * dt;
    for (const s of this.stars) {
      s.prevZ = s.z;
      s.z -= starDz;
      if (s.z <= 0.02) {
        s.x = (Math.random() - 0.5) * 2.4;
        s.y = (Math.random() - 0.5) * 2.4;
        s.z = 1.0;
        s.prevZ = 1.0;
      }
    }

    // Spawn debris
    const spawnInterval = Math.max(
      CONFIG.SPAWN_INTERVAL_MIN,
      CONFIG.SPAWN_INTERVAL_BASE - progress * 0.22
    );
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = spawnInterval;
      this.spawnDebrisAt((Math.random() - 0.5) * 1.85, (Math.random() - 0.5) * 1.45, 1.0);
    }

    // Spawn collectibles
    this.tokenTimer -= dt;
    if (this.tokenTimer <= 0) {
      this.tokenTimer = CONFIG.TOKEN_SPAWN_INTERVAL;
      this.spawnCollectible();
    }

    // Trigger random chaos events
    this.nextEventTimer -= dt;
    if (this.nextEventTimer <= 0) {
      const minGap = Math.max(4.0, CONFIG.EVENT_MIN_INTERVAL - progress * 1.8);
      const maxGap = Math.max(6.2, CONFIG.EVENT_MAX_INTERVAL - progress * 2.5);
      this.nextEventTimer = minGap + Math.random() * (maxGap - minGap);
      this.triggerEvent();
    }

    // Sample debris history every 0.2s for CTRL+Z rewind
    this.historySampleTimer += dt;
    if (this.historySampleTimer >= 0.2) {
      this.historySampleTimer = 0;
      const items: { idx: number; z: number }[] = [];
      for (let i = 0; i < this.debrisPool.length; i++) {
        if (this.debrisPool[i].active) {
          items.push({ idx: i, z: this.debrisPool[i].z });
        }
      }
      this.historyBuffer.push({ items });
      if (this.historyBuffer.length > 10) {
        this.historyBuffer.shift();
      }
    }

    const cx = this.width * 0.5;
    const cy = this.height * 0.44;
    const fov = Math.min(this.width, this.height) * 0.68;
    const moveZ = 0.52 * this.warpSpeed * dt;

    // Update & collide debris
    for (const d of this.debrisPool) {
      if (!d.active) continue;
      d.z -= moveZ;
      if (d.z <= 0.04) {
        d.active = false;
        continue;
      }

      if (d.z < 0.24 && d.z > 0.07) {
        const scale = 1 / d.z;
        const sx = cx + d.x * fov * (scale * 0.22);
        const sy = cy + d.y * fov * (scale * 0.22);
        const chipScale = Math.min(1.4, Math.max(0.45, (1 - d.z) * 1.35));
        const hw = d.halfW * chipScale;
        const hh = d.halfH * chipScale;

        if (
          Math.abs(this.shipX - sx) < hw + CONFIG.SHIP_RADIUS * 0.7 &&
          Math.abs(this.shipY - sy) < hh + CONFIG.SHIP_RADIUS * 0.7
        ) {
          d.active = false;
          this.handleHit(sx, sy);
        }
      }
    }

    // Update & collide collectibles
    for (const c of this.collectiblePool) {
      if (!c.active) continue;
      c.z -= moveZ * 0.92;
      if (c.z <= 0.04) {
        c.active = false;
        continue;
      }
      if (c.z < 0.28 && c.z > 0.06) {
        const scale = 1 / c.z;
        const sx = cx + c.x * fov * (scale * 0.22);
        const sy = cy + c.y * fov * (scale * 0.22);
        if (Math.hypot(this.shipX - sx, this.shipY - sy) < 32) {
          c.active = false;
          if (c.kind === 'token') {
            this.distanceLy = Math.min(this.targetLy, this.distanceLy + 10);
            this.spawnParticles(sx, sy, '#FFD23F', 14, '</>');
            this.callbacks.onCollectToken?.();
          } else {
            this.hasShield = true;
            this.spawnParticles(sx, sy, '#F2EFE6', 14, '+');
            this.callbacks.onCollectShield?.();
          }
        }
      }
    }

    // Particles
    for (const p of this.particlePool) {
      if (!p.active) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }

    // 404 Rain
    if (this.hasEvent('RAIN_404')) {
      for (const r of this.rainPool) {
        r.x -= r.speed * 0.35 * dt;
        r.y += r.speed * dt;
        if (r.y > this.height + 20) {
          r.y = -20;
          r.x = Math.random() * (this.width + 200);
        }
      }
    }
  }

  private handleHit(sx: number, sy: number) {
    if (this.invulnTimer > 0) return;

    if (this.hasShield) {
      this.hasShield = false;
      this.invulnTimer = 0.8;
      this.shakeTimer = 0.2;
      this.spawnParticles(sx, sy, '#F2EFE6', 16);
      this.hitMessage = 'Coffee shield absorbed the bug!';
      this.hitMsgTimer = 1.6;
      this.callbacks.onCollectShield?.();
      return;
    }

    this.lives -= 1;
    this.invulnTimer = CONFIG.INVULN_DURATION;
    this.shakeTimer = 0.32;
    this.damageFlash = 1.0;
    this.hitMessage = HIT_MESSAGES[Math.floor(Math.random() * HIT_MESSAGES.length)];
    this.hitMsgTimer = 1.8;
    this.spawnParticles(this.shipX, this.shipY, '#FF4D4D', 18);
    this.callbacks.onHit?.();

    if (this.lives <= 0) {
      this.lives = 0;
      this.status = 'lost';
      this.callbacks.onGameOver?.(Math.floor(this.distanceLy), false);
    }
  }

  render(ctx: CanvasRenderingContext2D) {
    const invertedColors = this.hasEvent('DARK_MODE_BUG');
    const bg = invertedColors ? '#F2EFE6' : '#0B1F3A';
    const fg = invertedColors ? '#0B1F3A' : '#F2EFE6';
    const accent = invertedColors ? '#0B1F3A' : '#FFD23F';

    ctx.save();
    if (this.shakeTimer > 0 && this.motionEnabled) {
      const mag = 7 * (this.shakeTimer / 0.32);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle 48px Blueprint grid
    ctx.strokeStyle = invertedColors ? 'rgba(11,31,58,0.08)' : 'rgba(242,239,230,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < this.width; x += 48) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
    }
    for (let y = 0; y < this.height; y += 48) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
    }
    ctx.stroke();

    const cx = this.width * 0.5;
    const cy = this.height * 0.44;
    const fov = Math.min(this.width, this.height) * 0.68;

    // 1. Starfield warp streaks
    for (const s of this.stars) {
      const k1 = 1 / Math.max(0.03, s.z);
      const k0 = 1 / Math.max(0.03, s.prevZ);
      const x1 = cx + s.x * fov * (k1 * 0.22);
      const y1 = cy + s.y * fov * (k1 * 0.22);
      const x0 = cx + s.x * fov * (k0 * 0.22);
      const y0 = cy + s.y * fov * (k0 * 0.22);

      if (x1 < -20 || x1 > this.width + 20 || y1 < -20 || y1 > this.height + 20) continue;

      ctx.strokeStyle = s.isYellow ? accent : fg;
      ctx.globalAlpha = Math.min(0.95, 1.1 - s.z);
      ctx.lineWidth = s.z < 0.3 ? 2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 2. 404 Rain (harmless visual noise)
    if (this.hasEvent('RAIN_404')) {
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.32;
      for (const r of this.rainPool) {
        ctx.fillText('404', r.x, r.y);
      }
      ctx.globalAlpha = 1;
    }

    // 3. Collectibles
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const c of this.collectiblePool) {
      if (!c.active) continue;
      const scale = 1 / c.z;
      const sx = cx + c.x * fov * (scale * 0.22);
      const sy = cy + c.y * fov * (scale * 0.22);
      const boxScale = Math.min(1.4, Math.max(0.45, (1 - c.z) * 1.35));

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(boxScale, boxScale);
      if (c.kind === 'token') {
        ctx.fillStyle = '#FFD23F';
        ctx.fillRect(-24, -13, 48, 26);
        ctx.strokeStyle = '#0B1F3A';
        ctx.lineWidth = 2;
        ctx.strokeRect(-24, -13, 48, 26);
        ctx.fillStyle = '#0B1F3A';
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.fillText('</>', 0, 1);
      } else {
        ctx.fillStyle = '#F2EFE6';
        ctx.fillRect(-32, -13, 64, 26);
        ctx.strokeStyle = '#FFD23F';
        ctx.lineWidth = 2;
        ctx.strokeRect(-32, -13, 64, 26);
        ctx.fillStyle = '#0B1F3A';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillText('COFFEE', 0, 1);
      }
      ctx.restore();
    }

    // 4. Debris chips
    for (const d of this.debrisPool) {
      if (!d.active) continue;
      const scale = 1 / d.z;
      const sx = cx + d.x * fov * (scale * 0.22);
      const sy = cy + d.y * fov * (scale * 0.22);
      const chipScale = Math.min(1.4, Math.max(0.42, (1 - d.z) * 1.35));
      const isDanger = d.z < 0.26;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(chipScale, chipScale);
      ctx.fillStyle = bg;
      ctx.fillRect(-d.halfW, -d.halfH, d.halfW * 2, d.halfH * 2);
      ctx.strokeStyle = isDanger ? '#FF4D4D' : fg;
      ctx.lineWidth = isDanger ? 2 : 1.2;
      ctx.strokeRect(-d.halfW, -d.halfH, d.halfW * 2, d.halfH * 2);
      ctx.fillStyle = isDanger ? '#FF4D4D' : fg;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText(d.label, 0, 1);
      ctx.restore();
    }

    // 5. Particles
    for (const p of this.particlePool) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      if (p.symbol) {
        ctx.fillStyle = p.color;
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.fillText(p.symbol, p.x, p.y);
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
    }
    ctx.globalAlpha = 1;

    // 6. Player Ship (sharp Blueprint fighter)
    const blinkHide = this.invulnTimer > 0 && Math.floor(this.invulnTimer * 14) % 2 === 0;
    if (!blinkHide) {
      ctx.save();
      ctx.translate(this.shipX, this.shipY);

      if (this.hasShield) {
        ctx.strokeStyle = '#F2EFE6';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Hard offset shadow
      ctx.fillStyle = invertedColors ? 'rgba(11,31,58,0.35)' : 'rgba(255,210,63,0.28)';
      ctx.beginPath();
      ctx.moveTo(4, -14);
      ctx.lineTo(20, 18);
      ctx.lineTo(4, 12);
      ctx.lineTo(-12, 18);
      ctx.closePath();
      ctx.fill();

      // Main yellow hull
      ctx.fillStyle = '#FFD23F';
      ctx.strokeStyle = '#0B1F3A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(16, 14);
      ctx.lineTo(0, 8);
      ctx.lineTo(-16, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  getHud(): HudSnapshot {
    return {
      distanceLy: Math.floor(this.distanceLy),
      targetLy: this.targetLy,
      warpSpeed: Number(this.warpSpeed.toFixed(1)),
      lives: this.lives,
      hasShield: this.hasShield,
      activeEvents: [...this.activeEvents],
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      hitMessage: this.hitMessage,
      damageFlash: this.damageFlash,
      lagFrozen: this.hasEvent('LAG_SPIKE'),
      gravityInverted: this.hasEvent('GRAVITY_EXE'),
      darkModeInverted: this.hasEvent('DARK_MODE_BUG'),
      status: this.status,
    };
  }
}
