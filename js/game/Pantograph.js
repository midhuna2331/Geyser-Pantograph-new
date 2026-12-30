import { clamp } from '../utils/math.js';
import { getBlueprintForLevel, pointToSegmentDistance } from './Blueprints.js';

/**
 * Accurate 4-bar parallelogram pantograph rig.
 *
 * Kinematics (exact homothety centered at anchor O with scale factor k):
 *   Q = O + k * (P - O)
 *
 * Outer two-link drive arm O -> A -> Q is solved with the Law of Cosines.
 * Inner similar linkage O -> B -> P uses:
 *   B = O + (A - O) / k
 *   BP = (Q - A) / k  (strictly parallel to AQ, length L2 / k)
 *   OB = (A - O) / k  (strictly parallel to OA, length L1 / k)
 *
 * Guarantees the giant wall stylus Q reproduces every miniature blueprint
 * movement P scaled by exact factor k.
 */
export class PantographRig {
  constructor({ width, height, onNodeValidated, onBlueprintComplete, onHazardHit } = {}) {
    this.width = width;
    this.height = height;
    this.onNodeValidated = onNodeValidated || (() => {});
    this.onBlueprintComplete = onBlueprintComplete || (() => {});
    this.onHazardHit = onHazardHit || (() => {});

    // Fixed steam-pivot anchor on the left-lower basin wall
    this.anchor = { x: 118, y: 406 };

    // Miniature blueprint tablet bounds (input space)
    this.blueprint = {
      x: 150,
      y: 342,
      w: 162,
      h: 118,
    };

    // Giant ancient wall engraving tablet (output space)
    this.wall = {
      x: 360,
      y: 58,
      w: 540,
      h: 390,
    };

    this.scale = 3.0; // Adjustable scaling factor (2.0x – 4.0x)
    this.autoTrace = true;
    this.autoTime = 0;
    this.isDrawing = false;
    this.isHovered = false;
    this.manualSpeed = 128; // px/s on miniature blueprint via keyboard
    this.precisionFactor = 0.42; // Shift precision modifier

    // Input tracing stylus position (starts at center of blueprint)
    this.stylusP = {
      x: this.blueprint.x + this.blueprint.w * 0.5,
      y: this.blueprint.y + this.blueprint.h * 0.5,
    };

    // Recorded strokes on both blueprint (miniature) and giant wall
    this.miniStrokes = [];
    this.wallStrokes = [];
    this.currentMiniStroke = null;
    this.currentWallStroke = null;

    // Current solved joint positions
    this.joints = this.solveLinkage(this.stylusP.x, this.stylusP.y);
    this.steamTimer = 0;
    this.sparks = [];
    this.jointSpin = 0;

    // Blueprint tracing & validation state
    this.blueprintData = getBlueprintForLevel(1);
    this.validatedNodes = new Set();
    this.accuracySamples = 0;
    this.accuracySum = 0;
    this.accuracy = 100;
    this.completed = false;
    this.completionBannerTimer = 0;
    this.offPathWarning = false;

    // Active eruption pressure cycles (enabled on levels >= 2)
    this.hazardsEnabled = false;
    this.hazardLevel = 1;
    this.hazardCooldown = 0;
    this.bladeAngle = 0;
    this.bladeSpeed = 0;
    this.eruptions = [
      { u: 0.34, baseU: 0.34, driftAmp: 0, driftSpeed: 0, halfWidth: 0.065, timer: 0, period: 5.4, state: 'idle' },
      { u: 0.68, baseU: 0.68, driftAmp: 0, driftSpeed: 0, halfWidth: 0.065, timer: 2.7, period: 5.4, state: 'idle' },
    ];
  }

  setHazardsEnabled(enabled, level = 1) {
    this.hazardsEnabled = Boolean(enabled);
    this.hazardLevel = Math.max(1, Number(level) || 1);
    this.bladeSpeed = this.hazardLevel >= 4 ? 1.85 : this.hazardLevel === 3 ? 1.15 : 0;
    const period = this.hazardLevel >= 4 ? 3.6 : this.hazardLevel === 3 ? 4.3 : 5.4;
    const driftAmp = this.hazardLevel >= 4 ? 0.14 : this.hazardLevel === 3 ? 0.09 : 0;
    const driftSpeed = this.hazardLevel >= 4 ? 1.15 : this.hazardLevel === 3 ? 0.72 : 0;

    this.eruptions.forEach((e, idx) => {
      e.period = period;
      e.timer = idx * (period * 0.5);
      e.driftAmp = driftAmp;
      e.driftSpeed = driftSpeed;
      e.u = e.baseU;
      if (!this.hazardsEnabled) e.state = 'idle';
    });
  }

  setBlueprint(level) {
    this.blueprintData = getBlueprintForLevel(level);
    this.resetProgress();
  }

  resetProgress() {
    this.validatedNodes.clear();
    this.accuracySamples = 0;
    this.accuracySum = 0;
    this.accuracy = 100;
    this.completed = false;
    this.completionBannerTimer = 0;
    this.offPathWarning = false;
    this.clearDrawings();
  }

  getMiniNodes() {
    const bp = this.blueprint;
    const pad = 12;
    return this.blueprintData.nodes.map((n) => ({
      x: bp.x + pad + n.u * (bp.w - pad * 2),
      y: bp.y + pad + n.v * (bp.h - pad * 2),
    }));
  }

  projectToWall(pt) {
    const O = this.anchor;
    const k = this.scale;
    return {
      x: O.x + k * (pt.x - O.x),
      y: O.y + k * (pt.y - O.y),
    };
  }

  validateTracing(px, py) {
    const nodes = this.getMiniNodes();
    const hitRadius = 15;

    // Validate nodes when stylus passes over them
    for (let i = 0; i < nodes.length; i++) {
      if (this.validatedNodes.has(i)) continue;
      if (Math.hypot(px - nodes[i].x, py - nodes[i].y) <= hitRadius) {
        this.validatedNodes.add(i);
        this.onNodeValidated(i, this.validatedNodes.size, nodes.length);
      }
    }

    // Real-time accuracy against nearest target edge
    let minEdgeDist = Infinity;
    for (const [aIdx, bIdx] of this.blueprintData.edges) {
      const a = nodes[aIdx];
      const b = nodes[bIdx];
      if (!a || !b) continue;
      const d = pointToSegmentDistance(px, py, a.x, a.y, b.x, b.y);
      if (d < minEdgeDist) minEdgeDist = d;
    }

    if (Number.isFinite(minEdgeDist)) {
      this.offPathWarning = minEdgeDist > 26;
      const sampleScore = clamp(1 - minEdgeDist / 26, 0, 1) * 100;
      this.accuracySamples += 1;
      this.accuracySum += sampleScore;
      this.accuracy = Math.round(this.accuracySum / this.accuracySamples);
    }

    // Completion recognition when all nodes are validated
    if (!this.completed && nodes.length > 0 && this.validatedNodes.size === nodes.length) {
      this.completed = true;
      this.completionBannerTimer = 2.6;
      this.onBlueprintComplete(this.blueprintData, this.accuracy);
    }
  }

  setScale(nextScale) {
    this.scale = clamp(Number(nextScale) || 3.0, 2.0, 4.0);
    this.joints = this.solveLinkage(this.stylusP.x, this.stylusP.y);
  }

  setAutoTrace(enabled) {
    this.autoTrace = Boolean(enabled);
    if (this.autoTrace) {
      this.endStroke();
    }
  }

  resetStylus() {
    const bp = this.blueprint;
    this.stylusP.x = bp.x + bp.w * 0.5;
    this.stylusP.y = bp.y + bp.h * 0.5;
    this.joints = this.solveLinkage(this.stylusP.x, this.stylusP.y);
    this.endStroke();
  }

  moveByKeyboard(dt, moveVec, precision = false) {
    if (!moveVec || (moveVec.x === 0 && moveVec.y === 0)) return false;
    this.autoTrace = false;
    const speed = this.manualSpeed * (precision ? this.precisionFactor : 1);
    const nx = this.stylusP.x + moveVec.x * speed * dt;
    const ny = this.stylusP.y + moveVec.y * speed * dt;
    this.isDrawing = true;
    this.moveStylus(nx, ny, false);
    return true;
  }

  clearDrawings() {
    this.miniStrokes.length = 0;
    this.wallStrokes.length = 0;
    this.currentMiniStroke = null;
    this.currentWallStroke = null;
  }

  isInsideBlueprint(x, y) {
    const bp = this.blueprint;
    return x >= bp.x && x <= bp.x + bp.w && y >= bp.y && y <= bp.y + bp.h;
  }

  startStroke(x, y) {
    this.autoTrace = false;
    this.isDrawing = true;
    this.moveStylus(x, y, true);
  }

  moveStylus(x, y, startNew = false) {
    const bp = this.blueprint;
    this.stylusP.x = clamp(x, bp.x + 6, bp.x + bp.w - 6);
    this.stylusP.y = clamp(y, bp.y + 6, bp.y + bp.h - 6);
    this.joints = this.solveLinkage(this.stylusP.x, this.stylusP.y);

    if (this.isDrawing || this.autoTrace) {
      this.validateTracing(this.stylusP.x, this.stylusP.y);

      if (startNew || !this.currentMiniStroke) {
        this.currentMiniStroke = [];
        this.currentWallStroke = [];
        this.miniStrokes.push(this.currentMiniStroke);
        this.wallStrokes.push(this.currentWallStroke);
      }

      const last = this.currentMiniStroke[this.currentMiniStroke.length - 1];
      if (!last || Math.hypot(this.stylusP.x - last.x, this.stylusP.y - last.y) > 2.2) {
        this.currentMiniStroke.push({ x: this.stylusP.x, y: this.stylusP.y });
        this.currentWallStroke.push({ x: this.joints.Q.x, y: this.joints.Q.y });

        // Emit subtle arcane engraving sparks at giant stylus Q
        if (this.sparks.length < 40) {
          const angle = Math.random() * Math.PI * 2;
          const spd = 28 + Math.random() * 68;
          this.sparks.push({
            x: this.joints.Q.x,
            y: this.joints.Q.y,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            life: 0.45 + Math.random() * 0.25,
            color: this.offPathWarning ? '#fb7185' : '#5eead4',
          });
        }

        // Keep stroke history bounded for smooth 60fps
        if (this.currentMiniStroke.length > 260) {
          this.currentMiniStroke.shift();
          this.currentWallStroke.shift();
        }
        if (this.miniStrokes.length > 10) {
          this.miniStrokes.shift();
          this.wallStrokes.shift();
        }
      }
    }
  }

  endStroke() {
    this.isDrawing = false;
    this.currentMiniStroke = null;
    this.currentWallStroke = null;
  }

  /**
   * Exact 2-link Law-of-Cosines IK + similar parallelogram linkage solver.
   */
  solveLinkage(px, py) {
    const O = this.anchor;
    const k = this.scale;

    // Exact homothetic output point on the giant wall
    const Q = {
      x: O.x + k * (px - O.x),
      y: O.y + k * (py - O.y),
    };

    const dx = Q.x - O.x;
    const dy = Q.y - O.y;
    const rawDist = Math.hypot(dx, dy) || 1;

    // Outer brass arm lengths chosen to span the giant wall cleanly at 2x–4x
    const L1 = 440;
    const L2 = 430;
    const maxReach = L1 + L2 - 6;
    const minReach = Math.abs(L1 - L2) + 8;
    const d = clamp(rawDist, minReach, maxReach);

    const baseAngle = Math.atan2(dy, dx);
    const cosTheta = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const elbowOffset = Math.acos(cosTheta);

    // Upper elbow bend so arms arch dramatically above the basin
    const shoulderAngle = baseAngle - elbowOffset;
    const A = {
      x: O.x + Math.cos(shoulderAngle) * L1,
      y: O.y + Math.sin(shoulderAngle) * L1,
    };

    // Inner similar pivot B on OA (exact 1/k ratio)
    const B = {
      x: O.x + (A.x - O.x) / k,
      y: O.y + (A.y - O.y) / k,
    };

    // Parallel guide pivot C completes the upper parallelogram brace
    const C = {
      x: O.x + (Q.x - A.x) / k,
      y: O.y + (Q.y - A.y) / k,
    };

    return { O, A, B, C, P: { x: px, y: py }, Q, d: rawDist };
  }

  update(dt) {
    this.jointSpin += dt * 1.4;
    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);

    if (this.completionBannerTimer > 0) {
      this.completionBannerTimer = Math.max(0, this.completionBannerTimer - dt);
    }

    if (this.hazardCooldown > 0) {
      this.hazardCooldown = Math.max(0, this.hazardCooldown - dt);
    }

    if (this.hazardsEnabled) {
      const bp = this.blueprint;
      const stylusU = (this.stylusP.x - bp.x) / bp.w;

      for (const e of this.eruptions) {
        e.timer = (e.timer + dt) % e.period;
        if (e.driftAmp > 0) {
          e.u = clamp(
            e.baseU + Math.sin(e.timer * e.driftSpeed * 1.4) * e.driftAmp,
            0.12,
            0.88
          );
        }
        const warnAt = e.period * 0.42;
        const eruptAt = e.period * 0.65;
        if (e.timer < warnAt) e.state = 'idle';
        else if (e.timer < eruptAt) e.state = 'warning';
        else e.state = 'erupting';

        if (
          e.state === 'erupting' &&
          this.hazardCooldown <= 0 &&
          (this.isDrawing || this.autoTrace) &&
          Math.abs(stylusU - e.u) <= e.halfWidth
        ) {
          this.hazardCooldown = 1.1;
          this.onHazardHit();
        }
      }

      // Rotating mechanical brass obstacle (Levels 3 & 4)
      if (this.bladeSpeed > 0) {
        this.bladeAngle += this.bladeSpeed * dt;
        const cx = bp.x + bp.w * 0.5;
        const cy = bp.y + bp.h * 0.5;
        const halfLen = Math.min(bp.w, bp.h) * 0.34;
        const ax = cx + Math.cos(this.bladeAngle) * halfLen;
        const ay = cy + Math.sin(this.bladeAngle) * halfLen;
        const bx = cx - Math.cos(this.bladeAngle) * halfLen;
        const by = cy - Math.sin(this.bladeAngle) * halfLen;

        if (
          this.hazardCooldown <= 0 &&
          (this.isDrawing || this.autoTrace) &&
          pointToSegmentDistance(this.stylusP.x, this.stylusP.y, ax, ay, bx, by) <= 7
        ) {
          this.hazardCooldown = 1.1;
          this.onHazardHit();
        }
      }
    }

    if (this.autoTrace) {
      this.autoTime += dt * 0.95;
      const bp = this.blueprint;
      const cx = bp.x + bp.w * 0.5;
      const cy = bp.y + bp.h * 0.5;
      const rx = bp.w * 0.34;
      const ry = bp.h * 0.34;

      // Lissajous rune figure-8 pattern on the miniature blueprint
      const tx = cx + Math.sin(this.autoTime) * rx;
      const ty = cy + Math.sin(this.autoTime * 2) * ry * 0.78;
      this.moveStylus(tx, ty, false);
    } else {
      this.joints = this.solveLinkage(this.stylusP.x, this.stylusP.y);
    }
  }

  render(ctx) {
    this.renderGiantWall(ctx);
    this.renderBlueprintTablet(ctx);
    this.renderEruptions(ctx);
    this.renderBlueprintTargets(ctx);
    this.renderStrokes(ctx, this.miniStrokes, '#fbbf24', 2, 10, this.blueprint);
    this.renderStrokes(ctx, this.wallStrokes, '#2dd4bf', 3.6, 16, this.wall);
    this.renderArmsAndJoints(ctx);
    this.renderCompletionBanner(ctx);
  }

  renderEruptions(ctx) {
    if (!this.hazardsEnabled) return;
    const bp = this.blueprint;
    const w = this.wall;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.012);

    for (const e of this.eruptions) {
      if (e.state === 'idle') continue;
      const isErupting = e.state === 'erupting';
      const fill = isErupting
        ? `rgba(249, 115, 22, ${0.28 + pulse * 0.14})`
        : `rgba(251, 191, 36, ${0.09 + pulse * 0.09})`;
      const stroke = isErupting
        ? 'rgba(251, 113, 133, 0.92)'
        : `rgba(251, 191, 36, ${0.48 + pulse * 0.35})`;

      // Miniature blueprint pressure band
      const bx = bp.x + (e.u - e.halfWidth) * bp.w;
      const bw = e.halfWidth * 2 * bp.w;
      ctx.save();
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = isErupting ? 1.8 : 1.2;
      if (!isErupting) ctx.setLineDash([4, 4]);
      ctx.fillRect(bx, bp.y + 2, bw, bp.h - 4);
      ctx.strokeRect(bx, bp.y + 2, bw, bp.h - 4);

      // Enlarged giant wall pressure band
      const wx = w.x + (e.u - e.halfWidth) * w.w;
      const ww = e.halfWidth * 2 * w.w;
      ctx.fillRect(wx, w.y + 2, ww, w.h - 4);
      ctx.strokeRect(wx, w.y + 2, ww, w.h - 4);
      ctx.setLineDash([]);

      if (isErupting) {
        // Animated rising steam barrier bands inside the erupting jet
        const offset = (performance.now() * 0.18) % 44;
        ctx.fillStyle = 'rgba(255, 237, 213, 0.24)';
        for (let y = w.y + w.h - offset; y > w.y + 8; y -= 44) {
          ctx.fillRect(wx + 6, y, ww - 12, 10);
        }
        // Glowing geyser nozzle base
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.ellipse(wx + ww * 0.5, w.y + w.h - 4, ww * 0.45, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Clear warning label
        ctx.fillStyle = `rgba(254, 243, 199, ${0.65 + pulse * 0.35})`;
        ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('▲ WARN', wx + ww * 0.5, w.y + 20);
      }
      ctx.restore();
    }

    // Rotating mechanical brass obstacle bar (Levels 3 & 4)
    if (this.bladeSpeed > 0) {
      const mcx = bp.x + bp.w * 0.5;
      const mcy = bp.y + bp.h * 0.5;
      const mHalf = Math.min(bp.w, bp.h) * 0.34;
      const cos = Math.cos(this.bladeAngle);
      const sin = Math.sin(this.bladeAngle);

      ctx.save();
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(mcx - cos * mHalf, mcy - sin * mHalf);
      ctx.lineTo(mcx + cos * mHalf, mcy + sin * mHalf);
      ctx.stroke();

      // Enlarged giant-wall rotating bar
      const wcx = w.x + w.w * 0.5;
      const wcy = w.y + w.h * 0.5;
      const wHalf = Math.min(w.w, w.h) * 0.34;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(wcx - cos * wHalf, wcy - sin * wHalf);
      ctx.lineTo(wcx + cos * wHalf, wcy + sin * wHalf);
      ctx.stroke();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(mcx, mcy, 4.5, 0, Math.PI * 2);
      ctx.arc(wcx, wcy, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderBlueprintTargets(ctx) {
    const miniNodes = this.getMiniNodes();
    const wallNodes = miniNodes.map((pt) => this.projectToWall(pt));
    const edges = this.blueprintData.edges;

    // 1. Miniature blueprint target edges & nodes
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const [a, b] of edges) {
      if (!miniNodes[a] || !miniNodes[b]) continue;
      ctx.moveTo(miniNodes[a].x, miniNodes[a].y);
      ctx.lineTo(miniNodes[b].x, miniNodes[b].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    miniNodes.forEach((pt, idx) => {
      const done = this.validatedNodes.has(idx);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, done ? 5.5 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = done ? '#34d399' : '#f59e0b';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = done ? '#ecfdf5' : '#fef3c7';
      ctx.stroke();
    });
    ctx.restore();

    // 2. Enlarged giant-wall target edges & nodes (clipped to wall)
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.wall.x, this.wall.y, this.wall.w, this.wall.h);
    ctx.clip();

    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.28)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (const [a, b] of edges) {
      if (!wallNodes[a] || !wallNodes[b]) continue;
      ctx.moveTo(wallNodes[a].x, wallNodes[a].y);
      ctx.lineTo(wallNodes[b].x, wallNodes[b].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    wallNodes.forEach((pt, idx) => {
      const done = this.validatedNodes.has(idx);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, done ? 11 : 8, 0, Math.PI * 2);
      ctx.fillStyle = done ? 'rgba(52, 211, 153, 0.32)' : 'rgba(251, 191, 36, 0.16)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = done ? '#34d399' : 'rgba(251, 191, 36, 0.72)';
      ctx.stroke();
    });
    ctx.restore();
  }

  renderCompletionBanner(ctx) {
    if (this.completionBannerTimer <= 0) return;
    const alpha = Math.min(1, this.completionBannerTimer / 0.6);
    const w = this.wall;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(6, 78, 59, 0.88)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(w.x + w.w * 0.5 - 150, w.y + 18, 300, 46, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ecfdf5';
    ctx.font = '800 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      `BLUEPRINT COMPLETE · ${this.accuracy}% ACC`,
      w.x + w.w * 0.5,
      w.y + 46
    );
    ctx.restore();
  }

  renderBlueprintTablet(ctx) {
    const bp = this.blueprint;
    ctx.save();

    // Recessed brass-framed blueprint slab (glows brighter on hover/drag)
    ctx.fillStyle = 'rgba(10, 22, 38, 0.88)';
    ctx.strokeStyle = this.isDrawing
      ? '#2dd4bf'
      : this.isHovered
        ? '#fbbf24'
        : '#d97706';
    ctx.lineWidth = this.isDrawing || this.isHovered ? 3 : 2.5;
    ctx.beginPath();
    ctx.roundRect(bp.x, bp.y, bp.w, bp.h, 8);
    ctx.fill();
    ctx.stroke();

    // Blueprint cyan drafting grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = bp.x + 18; gx < bp.x + bp.w; gx += 18) {
      ctx.moveTo(gx, bp.y + 4);
      ctx.lineTo(gx, bp.y + bp.h - 4);
    }
    for (let gy = bp.y + 18; gy < bp.y + bp.h; gy += 18) {
      ctx.moveTo(bp.x + 4, gy);
      ctx.lineTo(bp.x + bp.w - 4, gy);
    }
    ctx.stroke();

    // Label
    ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('MINIATURE BLUEPRINT (1x)', bp.x + 8, bp.y - 7);
    ctx.restore();
  }

  renderGiantWall(ctx) {
    const w = this.wall;
    ctx.save();

    // Carved ancient basalt wall panel
    ctx.fillStyle = 'rgba(17, 23, 38, 0.78)';
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(w.x, w.y, w.w, w.h, 10);
    ctx.fill();
    ctx.stroke();

    // Subtle stone masonry lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = w.y + 48; y < w.y + w.h; y += 48) {
      ctx.moveTo(w.x + 8, y);
      ctx.lineTo(w.x + w.w - 8, y);
    }
    ctx.stroke();

    // Label with live scale factor, blueprint name, node count & accuracy
    const doneCount = this.validatedNodes.size;
    const totalCount = this.blueprintData.nodes.length;
    ctx.fillStyle = 'rgba(45, 212, 191, 0.92)';
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      `${this.blueprintData.name.toUpperCase()}  ·  SCALE ${this.scale.toFixed(1)}×  ·  NODES ${doneCount}/${totalCount}  ·  ACC ${this.accuracy}%`,
      w.x + 12,
      w.y - 9
    );
    ctx.restore();
  }

  renderStrokes(ctx, strokes, color, lineWidth, blur, clipRect) {
    if (!strokes.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
    ctx.clip();

    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;

    for (const stroke of strokes) {
      if (stroke.length < 2) continue;
      ctx.beginPath();
      stroke.forEach((pt, idx) =>
        idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  renderBar(ctx, p1, p2, thickness, baseColor, veinColor) {
    ctx.save();
    ctx.lineCap = 'round';

    // Dark obsidian shadow backing
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = thickness + 4;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Antique brass mechanical beam
    ctx.strokeStyle = baseColor;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Glowing steam/arcane conduit vein along the arm
    ctx.strokeStyle = veinColor;
    ctx.lineWidth = Math.max(1.5, thickness * 0.24);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
  }

  renderJoint(ctx, pt, radius, coreColor) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#1e2436';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#f59e0b';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = coreColor;
    ctx.fill();
    ctx.restore();
  }

  renderArmsAndJoints(ctx) {
    const { O, A, B, C, P, Q } = this.joints;

    // Outer primary drive arms (O -> A -> Q)
    this.renderBar(ctx, O, A, 11, '#854d0e', 'rgba(251, 191, 36, 0.55)');
    this.renderBar(ctx, A, Q, 10, '#92400e', 'rgba(45, 212, 191, 0.6)');

    // Inner similar parallelogram arms (B -> P and O -> C -> P)
    this.renderBar(ctx, B, P, 7, '#a16207', 'rgba(251, 191, 36, 0.65)');
    this.renderBar(ctx, O, C, 6, '#713f12', 'rgba(251, 146, 60, 0.45)');
    this.renderBar(ctx, C, P, 6, '#a16207', 'rgba(251, 191, 36, 0.55)');

    // Subtle homothety guide line connecting O -> P -> Q
    ctx.save();
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(O.x, O.y);
    ctx.lineTo(Q.x, Q.y);
    ctx.stroke();
    ctx.restore();

    // Pivot joints
    this.renderJoint(ctx, O, 13, '#fb923c'); // Fixed steam anchor
    this.renderJoint(ctx, A, 10, '#38bdf8'); // Main elbow pivot
    this.renderJoint(ctx, B, 7.5, '#fbbf24'); // Inner scale pivot
    this.renderJoint(ctx, C, 6.5, '#fbbf24'); // Parallel guide pivot

    // Miniature tracing stylus P (shifts coral-red when off-path)
    ctx.save();
    const stylusColor = this.offPathWarning ? '#fb7185' : '#f59e0b';
    ctx.shadowColor = stylusColor;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(P.x, P.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = this.offPathWarning ? '#ffe4e6' : '#fef3c7';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stylusColor;
    ctx.stroke();
    ctx.restore();

    // Giant teal engraving stylus Q
    ctx.save();
    ctx.shadowColor = '#2dd4bf';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(Q.x, Q.y, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#ccfbf1';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#2dd4bf';
    ctx.stroke();

    // Glowing engraving sparks
    for (const s of this.sparks) {
      ctx.globalAlpha = Math.max(0, Math.min(1, s.life * 2));
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
