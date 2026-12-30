import { randomRange } from '../utils/math.js';

/**
 * Layered fantasy geothermal geyser basin renderer:
 * - Atmospheric dusk sky with warm geothermal underglow
 * - Distant volcanic peaks & ancient carved walls with glowing runes
 * - Brass/obsidian magical machinery (gears, conduit pipes, runic pylons)
 * - Volcanic rocks with molten cracks
 * - Glowing steam vents with rising animated plumes
 * - Periodic arcane lightning arcs between spires
 */
export class Environment {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.time = 0;
    this.gearAngle = 0;

    // Periodic lightning state
    this.lightningEnabled = true;
    this.lightningTimer = randomRange(2.5, 5.0);
    this.lightningFlash = 0;
    this.activeBolt = null;

    this.steamVents = [
      { x: 130, y: height - 22, power: 1.0, hue: 'teal' },
      { x: 340, y: height - 18, power: 0.85, hue: 'amber' },
      { x: 640, y: height - 20, power: 0.95, hue: 'teal' },
      { x: 840, y: height - 24, power: 1.05, hue: 'amber' },
    ];

    this.steamParticles = [];
    for (let i = 0; i < 48; i++) {
      const vent = this.steamVents[i % this.steamVents.length];
      this.steamParticles.push(this.createSteamPuff(vent, true));
    }

    this.embers = Array.from({ length: 34 }, () => ({
      x: randomRange(0, width),
      y: randomRange(0, height),
      vy: randomRange(-18, -46),
      vx: randomRange(-10, 10),
      r: randomRange(1, 2.6),
      alpha: randomRange(0.25, 0.8),
      color: Math.random() > 0.35 ? '#fb923c' : '#2dd4bf',
    }));

    this.rocks = [
      { x: 40, y: height - 48, w: 120, h: 64, crack: true },
      { x: 210, y: height - 34, w: 86, h: 46, crack: false },
      { x: 440, y: height - 28, w: 108, h: 40, crack: true },
      { x: 700, y: height - 38, w: 96, h: 50, crack: true },
      { x: 825, y: height - 56, w: 140, h: 72, crack: true },
    ];
  }

  createSteamPuff(vent, scatter = false) {
    return {
      x: vent.x + randomRange(-16, 16),
      y: scatter ? vent.y - randomRange(0, 260) : vent.y,
      vx: randomRange(-14, 14),
      vy: randomRange(-42, -78) * vent.power,
      radius: randomRange(12, 26),
      grow: randomRange(14, 24),
      life: scatter ? randomRange(0.2, 0.9) : 1,
      decay: randomRange(0.28, 0.48),
      hue: vent.hue,
      vent,
    };
  }

  generateLightningBolt(x1, y1, x2, y2, segments = 9) {
    const points = [{ x: x1, y: y1 }];
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const jitter = (1 - Math.abs(t - 0.5) * 1.6) * 28;
      points.push({
        x: x1 + (x2 - x1) * t + randomRange(-jitter, jitter),
        y: y1 + (y2 - y1) * t + randomRange(-jitter * 0.5, jitter * 0.5),
      });
    }
    points.push({ x: x2, y: y2 });
    return points;
  }

  update(dt) {
    this.time += dt;
    this.gearAngle += dt * 0.35;

    // Update rising steam puffs
    for (let i = 0; i < this.steamParticles.length; i++) {
      const p = this.steamParticles[i];
      p.x += p.vx * dt + Math.sin(this.time * 1.6 + i) * 6 * dt;
      p.y += p.vy * dt;
      p.radius += p.grow * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0) {
        this.steamParticles[i] = this.createSteamPuff(p.vent, false);
      }
    }

    // Update floating embers & arcane motes
    for (const e of this.embers) {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.y < -8) {
        e.y = this.height + 8;
        e.x = randomRange(0, this.width);
      }
      if (e.x < -8) e.x = this.width + 8;
      if (e.x > this.width + 8) e.x = -8;
    }

    // Periodic arcane lightning between the two brass spires
    if (this.lightningEnabled) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = randomRange(3.2, 6.2);
        this.lightningFlash = 0.24;
        this.activeBolt = {
          points: this.generateLightningBolt(195, 132, 765, 132, 11),
          life: 0.22,
        };
      }
    } else {
      this.activeBolt = null;
      this.lightningFlash = 0;
    }

    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 1.3);
    }

    if (this.activeBolt) {
      this.activeBolt.life -= dt;
      if (this.activeBolt.life <= 0) {
        this.activeBolt = null;
      }
    }
  }

  render(ctx, width, height) {
    this.renderSky(ctx, width, height);
    this.renderMountainRidges(ctx, width, height);
    this.renderAncientWalls(ctx, width, height);
    this.renderMagicalMachinery(ctx, width, height);
    this.renderSteamVents(ctx);
    this.renderVolcanicRocks(ctx);
    this.renderEmbers(ctx);
    this.renderLightning(ctx, width, height);
  }

  renderSky(ctx, width, height) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#0a0f1e');
    sky.addColorStop(0.52, '#142038');
    sky.addColorStop(0.84, '#24273e');
    sky.addColorStop(1, '#3b2422');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Warm geothermal horizon glow
    const glow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.96,
      40,
      width * 0.5,
      height * 0.92,
      width * 0.62
    );
    glow.addColorStop(0, 'rgba(249, 115, 22, 0.30)');
    glow.addColorStop(0.5, 'rgba(45, 212, 191, 0.08)');
    glow.addColorStop(1, 'rgba(10, 15, 30, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  renderMountainRidges(ctx, width, height) {
    // Far ridge
    ctx.fillStyle = '#11192c';
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(0, 290);
    ctx.lineTo(130, 210);
    ctx.lineTo(270, 255);
    ctx.lineTo(420, 170);
    ctx.lineTo(560, 240);
    ctx.lineTo(710, 185);
    ctx.lineTo(860, 250);
    ctx.lineTo(width, 215);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Closer volcanic ridge
    ctx.fillStyle = '#161e30';
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(0, 340);
    ctx.lineTo(160, 290);
    ctx.lineTo(310, 335);
    ctx.lineTo(490, 270);
    ctx.lineTo(660, 325);
    ctx.lineTo(820, 275);
    ctx.lineTo(width, 320);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }

  renderAncientWalls(ctx, width, height) {
    const runeAlpha = 0.45 + Math.sin(this.time * 2.2) * 0.2;

    // Left ancient basalt pillar & arch fragment
    ctx.fillStyle = '#1e2436';
    ctx.fillRect(28, 175, 58, height - 175);
    ctx.fillRect(18, 165, 78, 18);
    ctx.fillStyle = '#293147';
    ctx.fillRect(36, 185, 16, height - 195);

    // Right ancient basalt pillar
    ctx.fillStyle = '#1e2436';
    ctx.fillRect(width - 86, 175, 58, height - 175);
    ctx.fillRect(width - 96, 165, 78, 18);
    ctx.fillStyle = '#293147';
    ctx.fillRect(width - 52, 185, 16, height - 195);

    // Glowing carved runes along pillars
    ctx.save();
    ctx.strokeStyle = `rgba(45, 212, 191, ${runeAlpha})`;
    ctx.lineWidth = 2;
    ctx.shadowColor = '#2dd4bf';
    ctx.shadowBlur = 10;

    for (let y = 215; y < height - 70; y += 54) {
      // Left pillar rune diamond
      ctx.beginPath();
      ctx.moveTo(57, y - 10);
      ctx.lineTo(65, y);
      ctx.lineTo(57, y + 10);
      ctx.lineTo(49, y);
      ctx.closePath();
      ctx.stroke();

      // Right pillar rune diamond
      ctx.beginPath();
      ctx.moveTo(width - 57, y - 10);
      ctx.lineTo(width - 49, y);
      ctx.lineTo(width - 57, y + 10);
      ctx.lineTo(width - 65, y);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();

    // Distant central aqueduct / ruin arch
    ctx.strokeStyle = 'rgba(30, 38, 56, 0.9)';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(width / 2, height - 110, 295, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  }

  renderGear(ctx, cx, cy, outerR, teeth, angle, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.25;
      const a2 = a0 + step * 0.5;
      const a3 = a0 + step * 0.75;
      const innerR = outerR - 8;
      if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner hub
    ctx.beginPath();
    ctx.arc(0, 0, outerR * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.stroke();
    ctx.restore();
  }

  renderMagicalMachinery(ctx, width, height) {
    // Rotating brass gears behind the arena
    this.renderGear(ctx, 195, 290, 52, 12, this.gearAngle, '#4a3520');
    this.renderGear(ctx, 258, 336, 34, 8, -this.gearAngle * 1.4, '#3d2c1d');
    this.renderGear(ctx, width - 195, 290, 52, 12, -this.gearAngle, '#4a3520');
    this.renderGear(ctx, width - 258, 336, 34, 8, this.gearAngle * 1.4, '#3d2c1d');

    // Brass Tesla-like pylons (lightning anchors)
    const pylons = [195, width - 195];
    for (const px of pylons) {
      ctx.fillStyle = '#3b2b1e';
      ctx.fillRect(px - 8, 148, 16, 130);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(px - 14, 148, 28, 8);
      ctx.fillRect(px - 11, 178, 22, 6);

      // Glowing arcane crystal tip
      const pulse = 0.75 + Math.sin(this.time * 4) * 0.25;
      ctx.save();
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(px, 132, 9 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = '#e0f2fe';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Horizontal conduit pipe along the basin floor
    ctx.fillStyle = '#29211d';
    ctx.fillRect(0, height - 18, width, 18);
    ctx.fillStyle = 'rgba(249, 115, 22, 0.35)';
    ctx.fillRect(0, height - 13, width, 3);
  }

  renderSteamVents(ctx) {
    // Rising translucent steam plumes
    for (const p of this.steamParticles) {
      const alpha = Math.max(0, p.life * 0.16);
      const grad = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.radius);
      if (p.hue === 'teal') {
        grad.addColorStop(0, `rgba(94, 234, 212, ${alpha})`);
        grad.addColorStop(1, 'rgba(45, 212, 191, 0)');
      } else {
        grad.addColorStop(0, `rgba(251, 191, 36, ${alpha * 0.9})`);
        grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Vent nozzles
    for (const v of this.steamVents) {
      ctx.fillStyle = '#1b1d28';
      ctx.beginPath();
      ctx.moveTo(v.x - 24, v.y + 18);
      ctx.lineTo(v.x - 14, v.y - 4);
      ctx.lineTo(v.x + 14, v.y - 4);
      ctx.lineTo(v.x + 24, v.y + 18);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.fillStyle = v.hue === 'teal' ? '#2dd4bf' : '#fb923c';
      ctx.shadowColor = v.hue === 'teal' ? '#2dd4bf' : '#f97316';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.ellipse(v.x, v.y - 2, 12, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderVolcanicRocks(ctx) {
    for (const r of this.rocks) {
      ctx.fillStyle = '#181a24';
      ctx.beginPath();
      ctx.moveTo(r.x, r.y + r.h);
      ctx.lineTo(r.x + r.w * 0.14, r.y + r.h * 0.25);
      ctx.lineTo(r.x + r.w * 0.48, r.y);
      ctx.lineTo(r.x + r.w * 0.84, r.y + r.h * 0.2);
      ctx.lineTo(r.x + r.w, r.y + r.h);
      ctx.closePath();
      ctx.fill();

      // Glowing magma crack
      if (r.crack) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(r.x + r.w * 0.48, r.y + 6);
        ctx.lineTo(r.x + r.w * 0.42, r.y + r.h * 0.52);
        ctx.lineTo(r.x + r.w * 0.56, r.y + r.h * 0.86);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  renderEmbers(ctx) {
    for (const e of this.embers) {
      ctx.save();
      ctx.globalAlpha = e.alpha;
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderLightning(ctx, width, height) {
    if (this.lightningFlash > 0) {
      ctx.fillStyle = `rgba(186, 230, 253, ${this.lightningFlash})`;
      ctx.fillRect(0, 0, width, height);
    }

    if (!this.activeBolt) return;
    const { points, life } = this.activeBolt;
    const alpha = Math.min(1, life / 0.22);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer cyan glow
    ctx.strokeStyle = `rgba(56, 189, 248, ${alpha * 0.7})`;
    ctx.lineWidth = 7;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();

    // Inner bright core
    ctx.strokeStyle = `rgba(240, 249, 255, ${alpha})`;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }
}
