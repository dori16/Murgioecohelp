import { LEVELS, type LevelDef } from '../data/index.ts';

export const VIEW_H = 404;
export const VIEW_W = 718;
const GROUND = VIEW_H - 54;
const STEP = 1000 / 60;

export const TIPS = [
  'Gli scontrini su carta termica vanno nel secco, mai nella carta.',
  'Cellulari, TV e lampadine LED sono RAEE: al CCR o con il ritiro GIAL.',
  'Mobili buoni? Centro del Riuso di Ortolini, lun–sab 15–17.',
  'Vernici, solventi e toner sono pericolosi: solo al CCR.',
  'Abiti e scarpe vanno negli appositi contenitori stradali.',
  'Bici e giochi integri trovano casa al Centro del Riuso.'
];

type Mode = 'start' | 'playing' | 'levelDone' | 'gameOver' | 'victory';

export interface GameSnapshot {
  mode: Mode;
  level: number;
  levelName: string;
  levels: number;
  score: number;
  lives: number;
  collected: number;
  totalTrash: number;
  tip: string | null;
  best: number;
}

interface Level extends Omit<LevelDef, 'qBlocks' | 'trash' | 'enemies'> {
  qBlocks: (LevelDef['qBlocks'][number] & { bounce: number })[];
  trash: (LevelDef['trash'][number] & { collected: boolean })[];
  enemies: (LevelDef['enemies'][number] & { y: number; w: number; h: number })[];
}

const BEST_KEY = 'murgio.trulli.best';

function cloneLevel(i: number): Level {
  const b = LEVELS[i];
  return {
    ...b,
    platforms: b.platforms.map((p) => ({ ...p })),
    qBlocks: b.qBlocks.map((q) => ({ ...q, hit: false, bounce: 0 })),
    trash: b.trash.map((t) => ({ ...t, collected: false })),
    enemies: b.enemies.map((e) => ({ ...e, alive: true, y: GROUND - 36, w: 36, h: 36 }))
  };
}

export class TrulliGame {
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private sprite = new Image();
  private spriteReady = false;
  keys = { left: false, right: false, jump: false };

  private mode: Mode = 'start';
  private idx = 0;
  private score = 0;
  private lives = 3;
  private cam = 0;
  private lvl: Level = cloneLevel(0);
  private p = this.freshPlayer();
  private particles: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];
  private texts: { x: number; y: number; text: string; color: string; life: number }[] = [];
  private tip: string | null = null;

  constructor(private canvas: HTMLCanvasElement, private onChange: (s: GameSnapshot) => void) {
    this.ctx = canvas.getContext('2d')!;
    this.sprite.onload = () => (this.spriteReady = true);
    this.sprite.src = '/img/murgio-sprite.png';
    this.resize();
    this.emit();
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = VIEW_W * dpr;
    this.canvas.height = VIEW_H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  get best(): number {
    return Number(localStorage.getItem(BEST_KEY) ?? 0);
  }

  snapshot(): GameSnapshot {
    return {
      mode: this.mode,
      level: this.idx + 1,
      levelName: this.lvl.name.replace(/^\d+:\s*/, ''),
      levels: LEVELS.length,
      score: this.score,
      lives: this.lives,
      collected: this.lvl.trash.filter((t) => t.collected).length,
      totalTrash: this.lvl.trash.length,
      tip: this.tip,
      best: this.best
    };
  }

  private emit() {
    this.onChange(this.snapshot());
  }

  /** Avvia/continua in base allo stato corrente. */
  primary() {
    if (this.mode === 'levelDone') this.load(this.idx + 1);
    else {
      this.score = 0;
      this.lives = 3;
      this.load(0);
    }
  }

  private freshPlayer() {
    return { x: 80, y: 260, w: 46, h: 52, vx: 0, vy: 0, onGround: false, facing: 1, invuln: 0 };
  }

  private load(i: number) {
    this.idx = i;
    this.lvl = cloneLevel(i);
    this.cam = 0;
    this.particles = [];
    this.texts = [];
    this.tip = null;
    this.p = this.freshPlayer();
    this.mode = 'playing';
    this.emit();
  }

  private saveBest() {
    if (this.score > this.best) localStorage.setItem(BEST_KEY, String(this.score));
  }

  private loop = (t: number) => {
    if (!this.last) this.last = t;
    this.acc += Math.min(t - this.last, 100);
    this.last = t;
    while (this.acc >= STEP) {
      this.update();
      this.acc -= STEP;
    }
    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  private burst(x: number, y: number, color: string, n = 8) {
    for (let i = 0; i < n; i++)
      this.particles.push({ x, y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.8) * 6, life: 26, color });
  }

  private float(x: number, y: number, text: string, color = '#fde047') {
    this.texts.push({ x, y, text, color, life: 42 });
  }

  private overPit(x: number, w: number) {
    const c = x + w / 2;
    return this.lvl.pits.some((pit) => c > pit.x + 8 && c < pit.x + pit.w - 8);
  }

  private update() {
    for (const pt of this.particles) {
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.25;
      pt.life--;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    for (const f of this.texts) {
      f.y -= 0.9;
      f.life--;
    }
    this.texts = this.texts.filter((f) => f.life > 0);
    if (this.mode !== 'playing') return;

    const { lvl, p, keys } = this;
    let dirty = false;

    if (keys.left) {
      p.vx = -4.6;
      p.facing = -1;
    } else if (keys.right) {
      p.vx = 4.6;
      p.facing = 1;
    } else {
      p.vx *= 0.78;
      if (Math.abs(p.vx) < 0.2) p.vx = 0;
    }
    if (keys.jump && p.onGround) {
      p.vy = -12.6;
      p.onGround = false;
      this.burst(p.x + p.w / 2, p.y + p.h, '#ffffff', 6);
    }
    p.vy = Math.min(p.vy + 0.56, 13);
    p.x = Math.max(12, Math.min(lvl.worldWidth - p.w - 12, p.x + p.vx));
    const prevY = p.y;
    p.y += p.vy;
    p.onGround = false;

    if (!this.overPit(p.x, p.w) && p.y + p.h >= GROUND && prevY + p.h <= GROUND + 18) {
      p.y = GROUND - p.h;
      p.vy = 0;
      p.onGround = true;
    }
    for (const pl of lvl.platforms) {
      const over = p.x + p.w - 8 > pl.x && p.x + 8 < pl.x + pl.w;
      if (over && p.vy >= 0 && prevY + p.h <= pl.y + 10 && p.y + p.h >= pl.y) {
        p.y = pl.y - p.h;
        p.vy = 0;
        p.onGround = true;
      }
    }
    for (const b of lvl.qBlocks) {
      if (b.bounce > 0) b.bounce--;
      const horiz = p.x + p.w - 6 > b.x && p.x + 6 < b.x + 38;
      if (horiz && p.vy < 0 && prevY >= b.y + 30 && p.y <= b.y + 38) {
        p.y = b.y + 38;
        p.vy = 2.5;
        b.bounce = 8;
        if (!b.hit) {
          b.hit = true;
          this.score += 100;
          this.burst(b.x + 19, b.y, '#facc15', 14);
          this.float(b.x + 10, b.y - 10, '+100 eco-bonus');
          this.tip = TIPS[b.tipIdx % TIPS.length];
          dirty = true;
        }
      }
      if (horiz && p.vy >= 0 && prevY + p.h <= b.y + 10 && p.y + p.h >= b.y) {
        p.y = b.y - p.h;
        p.vy = 0;
        p.onGround = true;
      }
    }
    if (p.y > VIEW_H + 30) return this.hurt();
    if (p.invuln > 0) p.invuln--;

    for (const t of lvl.trash) {
      if (t.collected) continue;
      if (Math.hypot(p.x + p.w / 2 - (t.x + 14), p.y + p.h / 2 - (t.y + 14)) < 36) {
        t.collected = true;
        this.score += 25;
        this.burst(t.x + 14, t.y + 14, '#34c759');
        this.float(t.x, t.y - 8, '+25', '#86efac');
        dirty = true;
      }
    }
    for (const en of lvl.enemies) {
      if (!en.alive) continue;
      en.x += en.vx;
      if (en.x <= en.minX || en.x >= en.maxX) en.vx *= -1;
      const ox = p.x + p.w - 8 > en.x && p.x + 8 < en.x + en.w;
      const oy = p.y + p.h > en.y + 4 && p.y < en.y + en.h;
      if (ox && oy) {
        if (p.vy > 0 && prevY + p.h <= en.y + 18) {
          en.alive = false;
          p.vy = -9.5;
          this.score += 50;
          this.burst(en.x + 18, en.y + 18, '#9ca3af', 12);
          this.float(en.x, en.y - 10, '+50 sacco rimosso', '#ffffff');
          dirty = true;
        } else if (p.invuln <= 0) {
          return this.hurt();
        }
      }
    }
    this.cam = Math.max(0, Math.min(lvl.worldWidth - VIEW_W, p.x - VIEW_W * 0.35));

    if (p.x + p.w >= lvl.flagX) {
      this.score += 150;
      this.saveBest();
      this.mode = this.idx < LEVELS.length - 1 ? 'levelDone' : 'victory';
      this.keys = { left: false, right: false, jump: false };
      dirty = true;
    }
    if (dirty) this.emit();
  }

  private hurt() {
    this.lives--;
    if (this.lives <= 0) {
      this.mode = 'gameOver';
      this.saveBest();
    } else {
      Object.assign(this.p, { x: Math.max(60, this.p.x - 160), y: 140, vx: 0, vy: 0, invuln: 75 });
    }
    this.emit();
  }

  private draw() {
    const { ctx, lvl, cam } = this;
    const W = VIEW_W;
    const H = VIEW_H;
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, lvl.skyTop);
    sky.addColorStop(1, lvl.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(253,224,71,0.85)';
    ctx.beginPath();
    ctx.arc(W - 90, 62, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 8; i++) {
      const span = W + 300;
      const cx = (((i * 460 - cam * 0.35) % span) + span) % span - 120;
      const cy = 48 + (i % 3) * 28;
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.arc(cx + 22, cy - 6, 24, 0, Math.PI * 2);
      ctx.arc(cx + 44, cy, 18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(22,101,52,0.9)';
    for (let i = 0; i < 12; i++) {
      const hx = i * 420 - cam * 0.5;
      ctx.beginPath();
      ctx.arc(hx + 180, GROUND + 25, 220, Math.PI, 0);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(-cam, 0);
    lvl.trulliX.forEach((x) => drawTrullo(ctx, x));
    ctx.fillStyle = lvl.earthColor;
    ctx.fillRect(0, GROUND, lvl.worldWidth, 54);
    ctx.fillStyle = lvl.groundColor;
    ctx.fillRect(0, GROUND, lvl.worldWidth, 12);
    for (const pit of lvl.pits) {
      ctx.fillStyle = lvl.skyBottom;
      ctx.fillRect(pit.x, GROUND, pit.w, 54);
    }
    for (const pl of lvl.platforms) {
      const stone = pl.type === 'stone';
      ctx.fillStyle = stone ? '#d6d3cb' : '#92400e';
      ctx.beginPath();
      ctx.roundRect(pl.x, pl.y, pl.w, pl.h, 6);
      ctx.fill();
      ctx.strokeStyle = stone ? '#8b8678' : '#451a03';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (stone) {
        ctx.strokeStyle = 'rgba(0,0,0,0.12)';
        ctx.lineWidth = 1;
        for (let x = pl.x + 18; x < pl.x + pl.w - 6; x += 22) {
          ctx.beginPath();
          ctx.moveTo(x, pl.y + 3);
          ctx.lineTo(x - 4, pl.y + pl.h - 3);
          ctx.stroke();
        }
      }
    }
    ctx.textAlign = 'center';
    for (const b of lvl.qBlocks) {
      const by = b.y - b.bounce;
      ctx.fillStyle = b.hit ? '#9ca3af' : '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(b.x, by, 38, 38, 8);
      ctx.fill();
      ctx.strokeStyle = b.hit ? '#4b5563' : '#78350f';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '700 22px ui-rounded, -apple-system, sans-serif';
      ctx.fillText(b.hit ? '✓' : '?', b.x + 19, by + 27);
    }
    ctx.font = '26px sans-serif';
    const bob = Math.sin(performance.now() / 220) * 4;
    for (const t of lvl.trash) if (!t.collected) ctx.fillText(t.emoji, t.x + 14, t.y + 22 + bob);
    for (const en of lvl.enemies) {
      if (!en.alive) continue;
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(en.x + 18, en.y + 22, 16, 0, Math.PI * 2);
      ctx.moveTo(en.x + 10, en.y + 8);
      ctx.lineTo(en.x + 18, en.y + 1);
      ctx.lineTo(en.x + 26, en.y + 8);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(en.x + 11, en.y + 18, 5, 4);
      ctx.fillRect(en.x + 20, en.y + 18, 5, 4);
    }
    const fx = lvl.flagX;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(fx, GROUND - 170, 6, 170);
    ctx.fillStyle = '#0b2545';
    ctx.fillRect(fx + 6, GROUND - 166, 68, 42);
    ctx.fillStyle = '#34c759';
    ctx.fillRect(fx + 6, GROUND - 134, 68, 10);
    ctx.fillStyle = '#fde047';
    ctx.font = '700 11px -apple-system, sans-serif';
    ctx.fillText('CAN', fx + 40, GROUND - 146);
    ctx.fillText('ARRIVO', fx + 40, GROUND - 136);

    const p = this.p;
    if (!(p.invuln > 0 && Math.floor(p.invuln / 4) % 2 === 0)) {
      ctx.save();
      ctx.translate(p.facing === -1 ? p.x + p.w : p.x, p.y);
      ctx.scale(p.facing, 1);
      if (this.spriteReady) ctx.drawImage(this.sprite, -4, -6, p.w + 8, p.h + 8);
      else {
        ctx.fillStyle = '#0b2545';
        ctx.fillRect(0, 0, p.w, p.h);
      }
      ctx.restore();
    }
    for (const pt of this.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, 5, 5);
    }
    ctx.font = '700 13px ui-rounded, -apple-system, sans-serif';
    for (const f of this.texts) {
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }
}

function drawTrullo(ctx: CanvasRenderingContext2D, x: number) {
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(x, GROUND - 62, 68, 62);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, GROUND - 62, 68, 62);
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.arc(x + 34, GROUND - 24, 11, Math.PI, 0);
  ctx.lineTo(x + 45, GROUND);
  ctx.lineTo(x + 23, GROUND);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(x - 6, GROUND - 62);
  ctx.lineTo(x + 34, GROUND - 116);
  ctx.lineTo(x + 74, GROUND - 62);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x + 34, GROUND - 120, 5, 0, Math.PI * 2);
  ctx.fill();
}
