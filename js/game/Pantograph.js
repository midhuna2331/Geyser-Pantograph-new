import { clamp } from '../utils/math.js';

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
  constructor({ width, height }) {
    this.width = width;
    this.height = height;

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
    this.renderStrokes(ctx, this.miniStrokes, '#fbbf24', 2, 10, this.blueprint);
    this.renderStrokes(ctx, this.wallStrokes, '#2dd4bf', 3.6, 16, this.wall);
    this.renderArmsAndJoints(ctx);
  }

  renderBlueprintTablet(ctx) {
    const bp = this.blueprint;
    ctx.save();

    // Recessed brass-framed blueprint slab
    ctx.fillStyle = 'rgba(10, 22, 38, 0.86)';
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.5;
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

    // Label with live scale factor
    ctx.fillStyle = 'rgba(45, 212, 191, 0.88)';
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      `GIANT BASIN WALL  ·  SCALE ${this.scale.toFixed(1)}×`,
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

    // Miniature amber tracing stylus P
    ctx.save();
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(P.x, P.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#fef3c7';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#f59e0b';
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
    ctx.restore();
  }
}
