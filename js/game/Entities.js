import { randomRange } from '../utils/math.js';

export class Shard {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 10;
    this.phase = Math.random() * Math.PI * 2;
  }

  update(dt) {
    this.phase += dt * 4.2;
  }

  render(ctx) {
    const pulse = 1 + Math.sin(this.phase) * 0.14;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.phase * 0.45);
    ctx.scale(pulse, pulse);

    ctx.shadowColor = '#34d399';
    ctx.shadowBlur = 16;

    ctx.beginPath();
    ctx.moveTo(0, -this.radius);
    ctx.lineTo(this.radius * 0.78, 0);
    ctx.lineTo(0, this.radius);
    ctx.lineTo(-this.radius * 0.78, 0);
    ctx.closePath();

    ctx.fillStyle = '#6ee7b7';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#ecfdf5';
    ctx.stroke();

    ctx.restore();
  }
}

export class Drone {
  constructor(x, y, vx, vy, radius = 14) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.radius = radius;
    this.spin = Math.random() * Math.PI * 2;
  }

  update(dt, bounds) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.spin += dt * 2.5;

    if (this.x - this.radius < 6) {
      this.x = this.radius + 6;
      this.vx = Math.abs(this.vx);
    } else if (this.x + this.radius > bounds.width - 6) {
      this.x = bounds.width - this.radius - 6;
      this.vx = -Math.abs(this.vx);
    }

    if (this.y - this.radius < 6) {
      this.y = this.radius + 6;
      this.vy = Math.abs(this.vy);
    } else if (this.y + this.radius > bounds.height - 6) {
      this.y = bounds.height - this.radius - 6;
      this.vy = -Math.abs(this.vy);
    }
  }

  render(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.spin);

    ctx.shadowColor = '#fb7185';
    ctx.shadowBlur = 14;

    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(251, 113, 133, 0.22)';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#fb7185';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, this.radius * 0.38, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe4e6';
    ctx.fill();

    ctx.restore();
  }
}

export class Particle {
  constructor(x, y, color) {
    const angle = randomRange(0, Math.PI * 2);
    const speed = randomRange(60, 220);
    this.x = x;
    this.y = y;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.radius = randomRange(2, 4.5);
    this.life = 1;
    this.decay = randomRange(1.8, 3.2);
    this.color = color;
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vx *= 0.96;
    this.vy *= 0.96;
    this.life -= this.decay * dt;
  }

  render(ctx) {
    if (this.life <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.life);
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
