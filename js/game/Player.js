import { clamp } from '../utils/math.js';

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.radius = 15;
    this.speed = 310;
    this.dashSpeed = 760;
    this.dashDuration = 0.14;
    this.dashCooldown = 1.1;
    this.dashTimer = 0;
    this.cooldownTimer = 0;
    this.angle = -Math.PI / 2;
    this.trail = [];
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.dashTimer = 0;
    this.cooldownTimer = 0;
    this.angle = -Math.PI / 2;
    this.trail.length = 0;
  }

  tryDash(moveX, moveY) {
    if (this.cooldownTimer > 0) return false;
    const dx = moveX || Math.cos(this.angle);
    const dy = moveY || Math.sin(this.angle);
    const len = Math.hypot(dx, dy) || 1;
    this.vx = (dx / len) * this.dashSpeed;
    this.vy = (dy / len) * this.dashSpeed;
    this.dashTimer = this.dashDuration;
    this.cooldownTimer = this.dashCooldown;
    return true;
  }

  update(dt, move, bounds) {
    if (this.cooldownTimer > 0) {
      this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
    }

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
    } else {
      const targetVx = move.x * this.speed;
      const targetVy = move.y * this.speed;
      const blend = 1 - Math.exp(-14 * dt);
      this.vx += (targetVx - this.vx) * blend;
      this.vy += (targetVy - this.vy) * blend;
    }

    this.x = clamp(this.x + this.vx * dt, this.radius + 8, bounds.width - this.radius - 8);
    this.y = clamp(this.y + this.vy * dt, this.radius + 8, bounds.height - this.radius - 8);

    if (Math.hypot(this.vx, this.vy) > 18) {
      this.angle = Math.atan2(this.vy, this.vx);
    }

    this.trail.unshift({ x: this.x, y: this.y, dashing: this.dashTimer > 0 });
    if (this.trail.length > 14) {
      this.trail.pop();
    }
  }

  render(ctx) {
    // Motion trail
    for (let i = 0; i < this.trail.length; i++) {
      const p = this.trail[i];
      const alpha = (1 - i / this.trail.length) * (p.dashing ? 0.5 : 0.22);
      const r = this.radius * (1 - i / (this.trail.length * 1.4));
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2, r), 0, Math.PI * 2);
      ctx.fillStyle = p.dashing
        ? `rgba(52, 211, 153, ${alpha})`
        : `rgba(56, 189, 248, ${alpha})`;
      ctx.fill();
    }

    // Core ship glow
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    ctx.shadowColor = this.dashTimer > 0 ? '#34d399' : '#38bdf8';
    ctx.shadowBlur = this.dashTimer > 0 ? 22 : 14;

    ctx.beginPath();
    ctx.moveTo(this.radius + 5, 0);
    ctx.lineTo(-this.radius + 1, -this.radius * 0.78);
    ctx.lineTo(-this.radius * 0.45, 0);
    ctx.lineTo(-this.radius + 1, this.radius * 0.78);
    ctx.closePath();

    ctx.fillStyle = this.dashTimer > 0 ? '#6ee7b7' : '#e0f2fe';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = this.dashTimer > 0 ? '#34d399' : '#38bdf8';
    ctx.stroke();

    ctx.restore();

    // Dash cooldown ring when recharging
    if (this.cooldownTimer > 0) {
      const progress = 1 - this.cooldownTimer / this.dashCooldown;
      ctx.beginPath();
      ctx.arc(
        this.x,
        this.y,
        this.radius + 8,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * progress
      );
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}
