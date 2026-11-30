import { useEffect, useRef } from "react";
import { sharedAudio } from "../utils/audio";

function createSeededRng(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rand(min, max, rng = Math.random) {
  return min + rng() * (max - min);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function distPointToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 0.0001) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  return Math.hypot(px - cx, py - cy);
}

export default function GameCanvas({
  gameState,
  activeMatch,
  lastOutcome,
  modalOpen,
  celebrationTrigger,
  onHudUpdate,
  onDuelProgress,
  onTitleOrbSlice,
  onRoundFinish
}) {
  const canvasRef = useRef(null);
  const propsRef = useRef({
    gameState,
    activeMatch,
    lastOutcome,
    modalOpen,
    onHudUpdate,
    onDuelProgress,
    onTitleOrbSlice,
    onRoundFinish
  });
  propsRef.current = {
    gameState,
    activeMatch,
    lastOutcome,
    modalOpen,
    onHudUpdate,
    onDuelProgress,
    onTitleOrbSlice,
    onRoundFinish
  };

  const simRef = useRef({
    W: 420,
    H: 746,
    DPR: 1,
    time: 0,
    lastFrame: 0,
    matchIdLoaded: null,
    matchRng: Math.random,
    roundEnded: false,
    score: 0,
    mistakes: 0,
    hitSkull: false,
    wave: 1,
    roundRemaining: 45,
    spawnTimer: 0.45,
    slowMoTimer: 0,
    comboCount: 0,
    comboTimer: 0,
    runStartPerfMs: 0,
    lastSlicePerfMs: -9999,
    telemetrySlices: [],
    shakeTime: 0,
    shakeMag: 0,
    impactTimer: 0,
    impactPoint: { x: 0, y: 0 },
    lossReason: "",
    stars: [],
    bgMeteors: [],
    entities: [],
    particles: [],
    shards: [],
    popups: [],
    fireEmbers: [],
    titleCometSliced: false,
    titleTransition: 0,
    pointer: { active: false, x: 0, y: 0, prevX: 0, prevY: 0, trail: [] }
  });

  // Reset simulation whenever activeMatch changes or returning to title
  useEffect(() => {
    const sim = simRef.current;
    if (gameState === "title") {
      sim.titleCometSliced = false;
      sim.titleTransition = 0;
      sim.matchIdLoaded = null;
      sim.entities = [];
      sim.particles = [];
      sim.shards = [];
      sim.popups = [];
      sim.fireEmbers = [];
      sim.bgMeteors = [];
      return;
    }

    if (activeMatch && sim.matchIdLoaded !== activeMatch.matchId) {
      sim.matchIdLoaded = activeMatch.matchId;
      sim.matchRng = activeMatch.seed ? createSeededRng(activeMatch.seed) : Math.random;
      sim.roundEnded = false;
      sim.score = 0;
      sim.mistakes = 0;
      sim.hitSkull = false;
      sim.wave = 1;
      sim.roundRemaining = activeMatch.durationSeconds || 45;
      sim.spawnTimer = 0.45;
      sim.slowMoTimer = 0;
      sim.comboCount = 0;
      sim.comboTimer = 0;
      sim.telemetrySlices = [];
      sim.lastSlicePerfMs = -9999;
      sim.entities = [];
      sim.particles = [];
      sim.shards = [];
      sim.popups = [];
      sim.fireEmbers = [];
      sim.shakeTime = 0;
      sim.impactTimer = 0;
      sim.lossReason = "";
    }
  }, [gameState, activeMatch]);

  // Mark exact start timestamp when countdown transitions to playing
  useEffect(() => {
    if (gameState === "playing") {
      simRef.current.runStartPerfMs = performance.now();
    }
  }, [gameState]);

  // Trigger celebratory sparks on win
  useEffect(() => {
    if (!celebrationTrigger) return;
    const sim = simRef.current;
    for (let i = 0; i < 44; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 260;
      sim.particles.push({
        x: sim.W * 0.5,
        y: sim.H * 0.32,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 2.5 + Math.random() * 4.5,
        life: 0.7 + Math.random() * 0.6,
        maxLife: 1.3,
        color: i % 3 === 0 ? "#fde047" : i % 3 === 1 ? "#38bdf8" : "#34d399"
      });
    }
  }, [celebrationTrigger]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const sim = simRef.current;

    // Initialize stars once
    if (sim.stars.length === 0) {
      for (let i = 0; i < 42; i++) {
        sim.stars.push({
          x: Math.random(),
          y: Math.random() * 0.88,
          size: 1.1 + Math.random() * 1.7,
          cross: Math.random() < 0.32,
          phase: Math.random() * Math.PI * 2,
          speed: 1.2 + Math.random() * 2.0
        });
      }
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      sim.W = Math.max(300, rect.width);
      sim.H = Math.max(480, rect.height);
      sim.DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(sim.W * sim.DPR);
      canvas.height = Math.round(sim.H * sim.DPR);
      ctx.setTransform(sim.DPR, 0, 0, sim.DPR, 0, 0);
    }

    resize();
    window.addEventListener("resize", resize);
    const ro = window.ResizeObserver ? new window.ResizeObserver(resize) : null;
    if (ro) ro.observe(canvas);

    function getPlanetGeometry() {
      const radius = sim.W * 0.74;
      const cx = sim.W * 0.5;
      const cy = sim.H + radius - sim.W * 0.19;
      return { cx, cy, radius };
    }

    function getTitleOrbGeometry() {
      return { cx: sim.W * 0.5, cy: sim.H * 0.49, r: sim.W * 0.355 };
    }

    function addPopup(x, y, text, color = "#ffffff") {
      sim.popups.push({
        x: clamp(x, 60, sim.W - 60),
        y: clamp(y, 82, sim.H - 145),
        text,
        color,
        life: 0.75,
        maxLife: 0.75
      });
    }

    function spawnSliceExplosion(ent, cutAngle) {
      const isStar = ent.type === "star";
      const mainColor = isStar ? "#fde047" : "#bae6fd";
      const glowColor = isStar ? "#38bdf8" : "#f59e0b";
      const perp = cutAngle + Math.PI * 0.5;

      for (let side = -1; side <= 1; side += 2) {
        const speed = 110 + Math.random() * 80;
        sim.shards.push({
          x: ent.x + Math.cos(perp) * side * 6,
          y: ent.y + Math.sin(perp) * side * 6,
          vx: ent.vx * 0.35 + Math.cos(perp) * side * speed,
          vy: ent.vy * 0.25 + Math.sin(perp) * side * speed - 45,
          r: ent.r * 0.72,
          rot: cutAngle + (side > 0 ? 0 : Math.PI),
          rotSpeed: side * (4 + Math.random() * 4),
          life: 0.55,
          maxLife: 0.55,
          color: isStar ? "#fef08a" : "#7dd3fc"
        });
      }

      for (let i = 0; i < 18; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 230;
        sim.particles.push({
          x: ent.x,
          y: ent.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2 + Math.random() * 3.5,
          life: 0.28 + Math.random() * 0.3,
          maxLife: 0.58,
          color: i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? mainColor : glowColor
        });
      }
    }

    function createEntity(type, x, y, targetX, speed, opts = {}) {
      const dx = targetX - x;
      const dy = sim.H * 0.85 - y;
      const len = Math.hypot(dx, dy) || 1;
      const rng = sim.matchRng;
      return {
        type,
        x,
        y,
        vx: (dx / len) * speed,
        vy: (dy / len) * speed,
        r: type === "skull" ? sim.W * 0.066 : type === "star" ? sim.W * 0.052 : rand(sim.W * 0.048, sim.W * 0.06, rng),
        rot: rand(0, Math.PI * 2, rng),
        rotSpeed: rand(-2.8, 2.8, rng),
        craterSeed: rand(0, 100, rng),
        weaveAmp: opts.weaveAmp || 0,
        weaveFreq: opts.weaveFreq || 0,
        diveBoost: Boolean(opts.diveBoost),
        boosted: false,
        sliced: false
      };
    }

    function spawnWaveEntities() {
      const { activeMatch: curMatch } = propsRef.current;
      const duration = curMatch?.durationSeconds || 45;
      const elapsed = duration - sim.roundRemaining;
      const progress = clamp(elapsed / duration, 0, 1);
      const diffScale = Number(curMatch?.difficulty?.speedScale || 1.0);
      const skullBoost = Number(curMatch?.difficulty?.skullChanceBoost || 0);
      const rng = sim.matchRng;

      sim.wave = Math.min(5, 1 + Math.floor(progress * 5));
      const speedScale = (1.0 + progress * 0.88) * diffScale;

      const patterns = ["standard"];
      if (sim.wave >= 2) patterns.push("crossfire", "sine_weave");
      if (sim.wave >= 3) patterns.push("dive_boost", "skull_escort");
      if (sim.wave >= 4) patterns.push("meteor_storm");

      const pattern = patterns[Math.floor(rng() * patterns.length)];

      if (pattern === "crossfire") {
        const speed = rand(215, 265, rng) * speedScale;
        sim.entities.push(createEntity("comet", sim.W * 0.14, -40, sim.W * 0.8, speed));
        sim.entities.push(createEntity("comet", sim.W * 0.86, -72, sim.W * 0.2, speed));
        if (rng() < 0.55 + skullBoost) {
          sim.entities.push(createEntity("skull", sim.W * 0.5, -55, sim.W * 0.5, speed * 1.02));
        }
        return;
      }

      if (pattern === "sine_weave") {
        const count = sim.wave >= 4 ? 3 : 2;
        for (let i = 0; i < count; i++) {
          const isSkull = i === count - 1 && rng() < 0.45 + skullBoost;
          const x = rand(sim.W * 0.22, sim.W * 0.78, rng);
          sim.entities.push(
            createEntity(isSkull ? "skull" : "comet", x, -45 - i * 60, x, rand(195, 250, rng) * speedScale, {
              weaveAmp: rand(65, 115, rng),
              weaveFreq: rand(4.2, 6.2, rng)
            })
          );
        }
        return;
      }

      if (pattern === "dive_boost") {
        const x1 = rand(sim.W * 0.18, sim.W * 0.82, rng);
        const x2 = clamp(x1 + (x1 > sim.W * 0.5 ? -sim.W * 0.34 : sim.W * 0.34), sim.W * 0.15, sim.W * 0.85);
        sim.entities.push(createEntity("comet", x1, -40, rand(sim.W * 0.2, sim.W * 0.8, rng), 165 * speedScale, { diveBoost: true }));
        sim.entities.push(createEntity("comet", x2, -85, rand(sim.W * 0.2, sim.W * 0.8, rng), 180 * speedScale, { diveBoost: true }));
        return;
      }

      if (pattern === "skull_escort") {
        const cx = rand(sim.W * 0.26, sim.W * 0.74, rng);
        const speed = rand(210, 255, rng) * speedScale;
        sim.entities.push(createEntity("comet", cx, -50, cx + rand(-30, 30, rng), speed));
        sim.entities.push(createEntity("skull", cx - sim.W * 0.15, -62, cx - sim.W * 0.14, speed * 1.03));
        sim.entities.push(createEntity("skull", cx + sim.W * 0.15, -62, cx + sim.W * 0.14, speed * 1.03));
        return;
      }

      if (pattern === "meteor_storm") {
        const lanes = [0.16, 0.38, 0.62, 0.84].sort(() => rng() - 0.5);
        for (let i = 0; i < 3; i++) {
          const x = sim.W * lanes[i];
          sim.entities.push(
            createEntity("comet", x, -40 - i * 44, clamp(x + rand(-60, 60, rng), sim.W * 0.15, sim.W * 0.85), rand(225, 285, rng) * speedScale)
          );
        }
        if (rng() < 0.7) {
          sim.entities.push(
            createEntity("skull", sim.W * lanes[3], -70, sim.W * 0.5, rand(220, 270, rng) * speedScale, {
              weaveAmp: 55,
              weaveFreq: 5.0
            })
          );
        }
        return;
      }

      const count = sim.wave >= 3 ? 2 : rng() < 0.45 ? 2 : 1;
      const usedX = [];
      for (let i = 0; i < count; i++) {
        let type = "comet";
        const skullChance = clamp(0.18 + sim.wave * 0.04 + skullBoost, 0.18, 0.42);
        if (i > 0 || rng() < 0.45) {
          if (rng() < skullChance) type = "skull";
        }
        if (type === "comet" && sim.wave >= 2 && rng() < 0.07) {
          type = "star";
        }

        let x = rand(sim.W * 0.14, sim.W * 0.86, rng);
        for (let tries = 0; tries < 5; tries++) {
          if (usedX.every((ux) => Math.abs(ux - x) > sim.W * 0.17)) break;
          x = rand(sim.W * 0.14, sim.W * 0.86, rng);
        }
        usedX.push(x);

        const targetX = clamp(x + rand(-sim.W * 0.24, sim.W * 0.24, rng), sim.W * 0.14, sim.W * 0.86);
        const speed = rand(185, 245, rng) * speedScale;
        sim.entities.push(createEntity(type, x, -42 - i * 48, targetX, speed));
      }
    }

    function emitHud() {
      propsRef.current.onHudUpdate({
        score: sim.score,
        mistakes: sim.mistakes,
        roundRemaining: sim.roundRemaining
      });
    }

    function triggerLoss(x, y, isSkull, reasonText) {
      if (sim.roundEnded) return;
      sim.roundEnded = true;
      sim.impactPoint = { x, y };
      sim.lossReason = reasonText;
      sim.impactTimer = 0.85;
      sim.shakeTime = 0.55;
      sim.shakeMag = isSkull ? 14 : 18;
      sharedAudio.playExplosion(isSkull);

      const burstColor = isSkull ? "#ff7c2b" : "#ffd27d";
      for (let i = 0; i < 40; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 300;
        sim.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (isSkull ? 0 : 80),
          r: 2.5 + Math.random() * 5.5,
          life: 0.4 + Math.random() * 0.5,
          maxLife: 0.9,
          color: i % 2 === 0 ? "#ffffff" : burstColor
        });
      }

      propsRef.current.onHudUpdate({
        score: sim.score,
        mistakes: sim.mistakes,
        roundRemaining: sim.roundRemaining,
        enteringImpact: true,
        hitSkull: Boolean(isSkull)
      });
    }

    function triggerTitleStart(cutAngle) {
      if (sim.titleCometSliced) return;
      sim.titleCometSliced = true;
      sim.titleTransition = 0.36;
      sharedAudio.playStartBurst();
      const orb = getTitleOrbGeometry();
      spawnSliceExplosion(
        { type: "comet", x: orb.cx, y: orb.cy, vx: 0, vy: 0, r: sim.W * 0.095 },
        cutAngle
      );
    }

    function checkSliceSegment(ax, ay, bx, by) {
      const segLen = Math.hypot(bx - ax, by - ay);
      if (segLen < 2) return;
      if (segLen > 14) {
        sharedAudio.playWhoosh(clamp(segLen / 55, 0.2, 1));
      }

      const curState = propsRef.current.gameState;
      if (curState === "title" && !sim.titleCometSliced) {
        const orb = getTitleOrbGeometry();
        if (distPointToSegment(orb.cx, orb.cy, ax, ay, bx, by) <= orb.r * 0.55) {
          triggerTitleStart(Math.atan2(by - ay, bx - ax));
        }
        return;
      }

      if (curState !== "playing" || sim.roundEnded) return;
      const cutAngle = Math.atan2(by - ay, bx - ax);

      for (let i = sim.entities.length - 1; i >= 0; i--) {
        const ent = sim.entities[i];
        if (ent.sliced) continue;
        const hitRadius = ent.type === "skull" ? ent.r * 0.85 : ent.r * 1.18;
        if (distPointToSegment(ent.x, ent.y, ax, ay, bx, by) <= hitRadius) {
          ent.sliced = true;
          if (ent.type === "skull") {
            sim.hitSkull = true;
            triggerLoss(ent.x, ent.y, true, "You hit a Void Plasma Mine!");
            return;
          }

          sim.entities.splice(i, 1);
          const nowPerf = performance.now();
          const tMs = Math.max(0, Math.round(nowPerf - sim.runStartPerfMs));
          const withinCombo = nowPerf - sim.lastSlicePerfMs <= 340;
          sim.comboCount = withinCombo ? Math.min(4, sim.comboCount + 1) : 1;
          sim.comboTimer = 0.34;
          sim.lastSlicePerfMs = nowPerf;

          if (ent.type === "star") {
            const pts = 5;
            sim.score += pts;
            sim.slowMoTimer = 2.6;
            sim.telemetrySlices.push({ tMs, type: "star", combo: 1, highIntercept: false });
            sharedAudio.playStarBonus();
            spawnSliceExplosion(ent, cutAngle);
            addPopup(ent.x, ent.y, `+${pts} SLOW-MO!`, "#8cf6ff");
          } else {
            const highIntercept = ent.y < sim.H * 0.45;
            const pts = sim.comboCount + (highIntercept ? 1 : 0);
            sim.score += pts;
            sim.telemetrySlices.push({ tMs, type: "comet", combo: sim.comboCount, highIntercept });
            sharedAudio.playSlice(sim.comboCount);
            spawnSliceExplosion(ent, cutAngle);

            if (sim.comboCount >= 2) {
              addPopup(ent.x, ent.y, `+${pts} COMBO x${sim.comboCount}!`, "#ffd670");
            } else if (highIntercept) {
              addPopup(ent.x, ent.y, `+${pts} HIGH CUT!`, "#b8f1ff");
            } else {
              addPopup(ent.x, ent.y, "+1", "#ffffff");
            }
          }

          emitHud();
          if (propsRef.current.activeMatch?.mode === "duel_arena") {
            propsRef.current.onDuelProgress({ score: sim.score, mistakes: sim.mistakes });
          }
        }
      }
    }

    function getCanvasCoords(evt) {
      const rect = canvas.getBoundingClientRect();
      return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
    }

    function pushTrailPoint(x, y) {
      sim.pointer.trail.push({ x, y, t: performance.now() });
      if (sim.pointer.trail.length > 22) sim.pointer.trail.shift();
    }

    function onPointerDown(e) {
      if (propsRef.current.modalOpen) return;
      canvas.setPointerCapture(e.pointerId);
      sharedAudio.ensureContext();
      const pos = getCanvasCoords(e);
      sim.pointer.active = true;
      sim.pointer.x = pos.x;
      sim.pointer.y = pos.y;
      sim.pointer.prevX = pos.x;
      sim.pointer.prevY = pos.y;
      sim.pointer.trail = [];
      pushTrailPoint(pos.x, pos.y);
    }

    function onPointerMove(e) {
      if (!sim.pointer.active) return;
      const pos = getCanvasCoords(e);
      sim.pointer.prevX = sim.pointer.x;
      sim.pointer.prevY = sim.pointer.y;
      sim.pointer.x = pos.x;
      sim.pointer.y = pos.y;
      pushTrailPoint(pos.x, pos.y);
      checkSliceSegment(sim.pointer.prevX, sim.pointer.prevY, sim.pointer.x, sim.pointer.y);
    }

    function onPointerUp(e) {
      if (!sim.pointer.active) return;
      if (propsRef.current.gameState === "title" && !sim.titleCometSliced && sim.pointer.trail.length <= 3) {
        const orb = getTitleOrbGeometry();
        if (Math.hypot(sim.pointer.x - orb.cx, sim.pointer.y - orb.cy) <= orb.r * 0.95) {
          triggerTitleStart(-Math.PI * 0.25);
        }
      }
      sim.pointer.active = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch (_) {}
    }

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);

    function drawStarCross(x, y, size, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#e0f2fe";
      ctx.beginPath();
      ctx.moveTo(x, y - size * 1.9);
      ctx.quadraticCurveTo(x, y, x + size * 1.9, y);
      ctx.quadraticCurveTo(x, y, x, y + size * 1.9);
      ctx.quadraticCurveTo(x, y, x - size * 1.9, y);
      ctx.quadraticCurveTo(x, y, x, y - size * 1.9);
      ctx.fill();
      ctx.restore();
    }

    function drawStars(tintAlpha = 1) {
      for (const s of sim.stars) {
        const twinkle = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(sim.time * s.speed + s.phase));
        const sx = s.x * sim.W;
        const sy = s.y * sim.H;
        if (s.cross) {
          drawStarCross(sx, sy, s.size, twinkle * tintAlpha);
        } else {
          ctx.fillStyle = `rgba(224, 242, 254, ${(twinkle * 0.75 * tintAlpha).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, s.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function drawComet(x, y, r, vx, vy, rot, tailScale = 1, danger = 0, boosted = false) {
      const speed = Math.hypot(vx, vy) || 1;
      const angle = Math.atan2(-vy / speed, -vx / speed);
      const tailLen = r * 5.4 * tailScale * (boosted ? 1.35 : 1);

      ctx.save();
      ctx.translate(x, y);

      if (danger > 0) {
        ctx.save();
        ctx.strokeStyle = `rgba(245, 158, 11, ${(0.72 * danger).toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r * (1.42 + 0.14 * Math.sin(sim.time * 18)), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.rotate(angle);
      const outerGrad = ctx.createLinearGradient(0, 0, tailLen, 0);
      outerGrad.addColorStop(0, boosted ? "rgba(251, 191, 36, 0.96)" : "rgba(56, 189, 248, 0.92)");
      outerGrad.addColorStop(0.38, "rgba(37, 99, 235, 0.65)");
      outerGrad.addColorStop(0.74, "rgba(245, 158, 11, 0.34)");
      outerGrad.addColorStop(1, "rgba(14, 165, 233, 0)");

      ctx.fillStyle = outerGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.12, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(tailLen, 0);
      ctx.closePath();
      ctx.fill();

      const innerGrad = ctx.createLinearGradient(0, 0, tailLen * 0.58, 0);
      innerGrad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
      innerGrad.addColorStop(0.45, "rgba(125, 211, 252, 0.65)");
      innerGrad.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = innerGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(tailLen * 0.58, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.rotate(rot);
      const sides = 7;
      const bodyGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r * 1.15);
      bodyGrad.addColorStop(0, "#e0f2fe");
      bodyGrad.addColorStop(0.5, "#38bdf8");
      bodyGrad.addColorStop(1, "#1e3a8a");

      ctx.shadowColor = boosted ? "rgba(251, 191, 36, 0.95)" : "rgba(56, 189, 248, 0.85)";
      ctx.shadowBlur = 14;
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const rad = r * (i % 2 === 0 ? 1.08 : 0.86);
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = "rgba(253, 224, 71, 0.75)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, -r * 0.15);
      ctx.lineTo(0, r * 0.1);
      ctx.lineTo(r * 0.42, -r * 0.25);
      ctx.moveTo(0, r * 0.1);
      ctx.lineTo(-r * 0.1, r * 0.52);
      ctx.stroke();

      ctx.restore();
    }

    function drawHazardMine(ent) {
      const { x, y, r, rot } = ent;
      ctx.save();
      ctx.translate(x, y);

      const pulse = 1.28 + 0.14 * Math.sin(sim.time * 10 + ent.craterSeed);
      ctx.strokeStyle = "rgba(239, 68, 68, 0.55)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(rot * 1.1);
      ctx.shadowColor = "rgba(239, 68, 68, 0.85)";
      ctx.shadowBlur = 16;

      const spikeGrad = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.4);
      spikeGrad.addColorStop(0, "#fb923c");
      spikeGrad.addColorStop(0.65, "#dc2626");
      spikeGrad.addColorStop(1, "#7f1d1d");
      ctx.fillStyle = spikeGrad;

      ctx.beginPath();
      const spikes = 16;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        const rad = i % 2 === 0 ? r * 1.38 : r * 0.78;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = "#180912";
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const px = Math.cos(a) * r * 0.7;
        const py = Math.sin(a) * r * 0.7;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      const coreGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 0.42);
      coreGrad.addColorStop(0, "#fef08a");
      coreGrad.addColorStop(0.5, "#ef4444");
      coreGrad.addColorStop(1, "#7f1d1d");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#180912";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, -r * 0.22);
      ctx.lineTo(r * 0.22, r * 0.22);
      ctx.moveTo(r * 0.22, -r * 0.22);
      ctx.lineTo(-r * 0.22, r * 0.22);
      ctx.stroke();

      ctx.restore();
    }

    function drawStarCrystal(ent) {
      const { x, y, r, rot } = ent;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);

      ctx.strokeStyle = "rgba(253, 224, 71, 0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
      ctx.stroke();

      ctx.shadowColor = "rgba(251, 191, 36, 0.9)";
      ctx.shadowBlur = 18;
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.5, "#fde047");
      grad.addColorStop(1, "#0ea5e9");

      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rad = i % 2 === 0 ? r * 1.18 : r * 0.42;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawPlanet(shattered = false) {
      const { cx, cy, radius } = getPlanetGeometry();

      if (!shattered) {
        const shieldColor =
          sim.mistakes === 0
            ? "rgba(52, 211, 153, 0.45)"
            : sim.mistakes === 1
              ? "rgba(251, 191, 36, 0.45)"
              : "rgba(239, 68, 68, 0.5)";
        ctx.save();
        ctx.strokeStyle = shieldColor;
        ctx.lineWidth = 3.5;
        ctx.shadowColor = shieldColor;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 8, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      const bodyGrad = ctx.createLinearGradient(cx, cy - radius, cx, sim.H);
      if (shattered) {
        bodyGrad.addColorStop(0, "#64748b");
        bodyGrad.addColorStop(0.55, "#334155");
        bodyGrad.addColorStop(1, "#0f172a");
      } else {
        bodyGrad.addColorStop(0, "#22d3ee");
        bodyGrad.addColorStop(0.45, "#0369a1");
        bodyGrad.addColorStop(1, "#08203e");
      }

      ctx.fillStyle = bodyGrad;
      ctx.fillRect(0, cy - radius - 10, sim.W, radius + 30);

      ctx.strokeStyle = shattered ? "rgba(148, 163, 184, 0.25)" : "rgba(253, 224, 71, 0.28)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy + 28, radius * 0.94, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();

      ctx.fillStyle = shattered ? "#475569" : "rgba(16, 185, 129, 0.35)";
      ctx.beginPath();
      ctx.ellipse(sim.W * 0.28, sim.H - sim.W * 0.11, sim.W * 0.16, sim.W * 0.04, -0.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = shattered ? "#334155" : "rgba(251, 191, 36, 0.3)";
      ctx.beginPath();
      ctx.ellipse(sim.W * 0.74, sim.H - sim.W * 0.09, sim.W * 0.18, sim.W * 0.045, 0.12, 0, Math.PI * 2);
      ctx.fill();

      if (sim.mistakes > 0 || shattered) {
        ctx.strokeStyle = shattered ? "#f97316" : "rgba(248, 113, 113, 0.85)";
        ctx.lineWidth = shattered ? 4.5 : 3;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(sim.W * 0.14, sim.H - sim.W * 0.03);
        ctx.lineTo(sim.W * 0.27, sim.H - sim.W * 0.085);
        ctx.lineTo(sim.W * 0.38, sim.H - sim.W * 0.05);
        if (sim.mistakes >= 2 || shattered) {
          ctx.lineTo(sim.W * 0.51, sim.H - sim.W * 0.11);
          ctx.lineTo(sim.W * 0.64, sim.H - sim.W * 0.06);
        }
        if (shattered) {
          ctx.lineTo(sim.W * 0.78, sim.H - sim.W * 0.095);
          ctx.lineTo(sim.W * 0.9, sim.H - sim.W * 0.03);
        }
        ctx.stroke();
      }

      if (shattered) {
        const glow = ctx.createRadialGradient(
          sim.impactPoint.x,
          sim.impactPoint.y,
          4,
          sim.impactPoint.x,
          sim.impactPoint.y,
          sim.W * 0.24
        );
        glow.addColorStop(0, "rgba(255, 240, 180, 0.95)");
        glow.addColorStop(0.45, "rgba(239, 68, 68, 0.65)");
        glow.addColorStop(1, "rgba(239, 68, 68, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, cy - radius - 10, sim.W, radius + 30);
      }

      ctx.restore();
    }

    function drawBladeTrail() {
      const pts = sim.pointer.trail;
      if (pts.length < 2) return;
      const leftSide = [];
      const rightSide = [];
      const nowMs = performance.now();

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const next = pts[Math.min(i + 1, pts.length - 1)];
        const prev = pts[Math.max(i - 1, 0)];
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const progress = i / (pts.length - 1);
        const ageFactor = clamp(1 - (nowMs - p.t) / 140, 0, 1);
        const halfWidth = Math.sin(progress * Math.PI * 0.78) * 10.5 * ageFactor;
        leftSide.push({ x: p.x + nx * halfWidth, y: p.y + ny * halfWidth });
        rightSide.push({ x: p.x - nx * halfWidth, y: p.y - ny * halfWidth });
      }

      ctx.save();
      ctx.shadowColor = "rgba(56, 189, 248, 0.95)";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#e0f2fe";
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < leftSide.length; i++) ctx.lineTo(leftSide[i].x, leftSide[i].y);
      const tip = pts[pts.length - 1];
      ctx.lineTo(tip.x, tip.y);
      for (let i = rightSide.length - 1; i >= 1; i--) ctx.lineTo(rightSide[i].x, rightSide[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function update(dt) {
      sim.time += dt;
      if (sim.shakeTime > 0) sim.shakeTime = Math.max(0, sim.shakeTime - dt);

      const nowMs = performance.now();
      while (sim.pointer.trail.length > 0 && nowMs - sim.pointer.trail[0].t > 135) {
        sim.pointer.trail.shift();
      }

      const curState = propsRef.current.gameState;

      if (curState === "title") {
        if (Math.random() < dt * 0.9 && sim.bgMeteors.length < 3) {
          const fromRight = Math.random() < 0.7;
          sim.bgMeteors.push({
            x: fromRight ? sim.W * (0.35 + Math.random() * 0.7) : -30 + Math.random() * (sim.W * 0.4),
            y: -25,
            vx: fromRight ? -(130 + Math.random() * 80) : 100 + Math.random() * 70,
            vy: 140 + Math.random() * 80,
            r: 3.5 + Math.random() * 2
          });
        }
        for (let i = sim.bgMeteors.length - 1; i >= 0; i--) {
          const m = sim.bgMeteors[i];
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.y > sim.H + 80 || m.x < -100 || m.x > sim.W + 100) sim.bgMeteors.splice(i, 1);
        }

        if (sim.titleCometSliced) {
          sim.titleTransition -= dt;
          if (sim.titleTransition <= 0) {
            sim.titleCometSliced = false;
            propsRef.current.onTitleOrbSlice();
          }
        }
      }

      if (curState === "playing" && !sim.roundEnded) {
        if (Math.random() < dt * 16 && sim.fireEmbers.length < 28) {
          sim.fireEmbers.push({
            x: Math.random() * sim.W,
            y: sim.H - 10,
            vx: (Math.random() - 0.5) * 28,
            vy: -(38 + Math.random() * 55),
            r: 1.5 + Math.random() * 2.5,
            life: 0.9 + Math.random() * 0.7,
            maxLife: 1.6,
            color: Math.random() < 0.5 ? "#ffb057" : "#38bdf8"
          });
        }

        const prevTimer = Math.ceil(sim.roundRemaining);
        sim.roundRemaining = Math.max(0, sim.roundRemaining - dt);
        if (Math.ceil(sim.roundRemaining) !== prevTimer) emitHud();

        if (sim.roundRemaining <= 0) {
          sim.roundEnded = true;
          sharedAudio.playStartBurst();
          sim.entities = [];
          propsRef.current.onRoundFinish({
            survived: true,
            score: sim.score,
            mistakes: sim.mistakes,
            hitSkull: sim.hitSkull,
            lossReason: "",
            slices: [...sim.telemetrySlices]
          });
          return;
        }

        if (sim.comboTimer > 0) {
          sim.comboTimer = Math.max(0, sim.comboTimer - dt);
          if (sim.comboTimer === 0) sim.comboCount = 0;
        }
        if (sim.slowMoTimer > 0) sim.slowMoTimer = Math.max(0, sim.slowMoTimer - dt);

        const timeScale = sim.slowMoTimer > 0 ? 0.5 : 1.0;
        const duration = propsRef.current.activeMatch?.durationSeconds || 45;
        const progress = clamp((duration - sim.roundRemaining) / duration, 0, 1);

        sim.spawnTimer -= dt * timeScale;
        if (sim.spawnTimer <= 0) {
          spawnWaveEntities();
          const interval = clamp(1.16 - progress * 0.68, 0.44, 1.16);
          sim.spawnTimer = rand(interval * 0.8, interval * 1.15, sim.matchRng);
        }

        const planet = getPlanetGeometry();
        const maxMistakes = propsRef.current.activeMatch?.maxMistakes ?? 2;

        for (let i = sim.entities.length - 1; i >= 0; i--) {
          const ent = sim.entities[i];
          if (ent.diveBoost && !ent.boosted && ent.y > sim.H * 0.27) {
            ent.boosted = true;
            ent.vx *= 1.3;
            ent.vy *= 1.65;
          }
          const weaveVx = ent.weaveAmp ? Math.cos(sim.time * ent.weaveFreq + ent.craterSeed) * ent.weaveAmp : 0;
          ent.x = clamp(ent.x + (ent.vx + weaveVx) * dt * timeScale, ent.r * 1.1, sim.W - ent.r * 1.1);
          ent.y += ent.vy * dt * timeScale;
          ent.rot += ent.rotSpeed * dt;

          if (ent.type === "comet") {
            const distToPlanet = Math.hypot(ent.x - planet.cx, ent.y - planet.cy);
            if (distToPlanet <= planet.radius + ent.r * 0.65) {
              sim.entities.splice(i, 1);
              sim.mistakes += 1;
              emitHud();
              if (propsRef.current.activeMatch?.mode === "duel_arena") {
                propsRef.current.onDuelProgress({ score: sim.score, mistakes: sim.mistakes });
              }

              if (sim.mistakes > maxMistakes) {
                triggerLoss(ent.x, ent.y, false, "Planetary shields shattered! Exceeded allowed mistakes.");
                return;
              } else {
                sim.shakeTime = 0.28;
                sim.shakeMag = 10;
                sharedAudio.playExplosion(false);
                const shieldsLeft = maxMistakes + 1 - sim.mistakes;
                addPopup(ent.x, ent.y - 26, `SHIELD HIT! (${shieldsLeft} left)`, "#ff8a70");
                for (let p = 0; p < 14; p++) {
                  const ang = Math.PI + Math.random() * Math.PI;
                  const spd = 60 + Math.random() * 150;
                  sim.particles.push({
                    x: ent.x,
                    y: ent.y,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd,
                    r: 2 + Math.random() * 3,
                    life: 0.45,
                    maxLife: 0.45,
                    color: p % 2 === 0 ? "#ffd27d" : "#ff6f59"
                  });
                }
                continue;
              }
            }
          }

          if (ent.y > sim.H + 110) sim.entities.splice(i, 1);
        }
      }

      if (curState === "impact") {
        sim.impactTimer -= dt;
        if (sim.impactTimer <= 0) {
          propsRef.current.onRoundFinish({
            survived: false,
            score: sim.score,
            mistakes: sim.mistakes,
            hitSkull: sim.hitSkull,
            lossReason: sim.lossReason,
            slices: [...sim.telemetrySlices]
          });
        }
      }

      for (let i = sim.fireEmbers.length - 1; i >= 0; i--) {
        const f = sim.fireEmbers[i];
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.life -= dt;
        if (f.life <= 0) sim.fireEmbers.splice(i, 1);
      }
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const p = sim.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.life -= dt;
        if (p.life <= 0) sim.particles.splice(i, 1);
      }
      for (let i = sim.shards.length - 1; i >= 0; i--) {
        const s = sim.shards[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 320 * dt;
        s.rot += s.rotSpeed * dt;
        s.life -= dt;
        if (s.life <= 0) sim.shards.splice(i, 1);
      }
      for (let i = sim.popups.length - 1; i >= 0; i--) {
        const pop = sim.popups[i];
        pop.y -= 44 * dt;
        pop.life -= dt;
        if (pop.life <= 0) sim.popups.splice(i, 1);
      }
    }

    function render() {
      const curState = propsRef.current.gameState;
      ctx.save();
      if (sim.shakeTime > 0) {
        const mag = sim.shakeMag * (sim.shakeTime / 0.55);
        ctx.translate((Math.random() - 0.5) * 2 * mag, (Math.random() - 0.5) * 2 * mag);
      }

      if (curState === "title") {
        const bg = ctx.createLinearGradient(0, 0, 0, sim.H);
        bg.addColorStop(0, "#040818");
        bg.addColorStop(0.48, "#0c2252");
        bg.addColorStop(1, "#06112b");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, sim.W, sim.H);

        const neb = ctx.createRadialGradient(sim.W * 0.84, sim.H * 0.16, 10, sim.W * 0.84, sim.H * 0.16, sim.W * 0.56);
        neb.addColorStop(0, "rgba(14, 165, 233, 0.42)");
        neb.addColorStop(0.55, "rgba(245, 158, 11, 0.16)");
        neb.addColorStop(1, "rgba(6, 17, 43, 0)");
        ctx.fillStyle = neb;
        ctx.fillRect(0, 0, sim.W, sim.H);

        drawStars(0.95);
        for (const m of sim.bgMeteors) drawComet(m.x, m.y, m.r, m.vx, m.vy, 0, 1.35, 0, false);

        const orb = getTitleOrbGeometry();
        const aura = ctx.createRadialGradient(orb.cx, orb.cy, orb.r * 0.72, orb.cx, orb.cy, orb.r * 1.28);
        aura.addColorStop(0, "rgba(56, 189, 248, 0.6)");
        aura.addColorStop(0.65, "rgba(245, 158, 11, 0.2)");
        aura.addColorStop(1, "rgba(6, 17, 43, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(orb.cx, orb.cy, orb.r * 1.28, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(orb.cx, orb.cy);
        ctx.rotate(sim.time * 0.22);
        ctx.strokeStyle = "rgba(251, 191, 36, 0.45)";
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, orb.r * 1.07, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = "#040814";
        ctx.beginPath();
        ctx.arc(orb.cx, orb.cy, orb.r, 0, Math.PI * 2);
        ctx.fill();

        drawStarCross(orb.cx + orb.r * 0.16, orb.cy - orb.r * 0.45, 2.2, 0.75);
        drawStarCross(orb.cx - orb.r * 0.45, orb.cy + orb.r * 0.3, 2.0, 0.7);

        if (!sim.titleCometSliced) {
          const bobY = Math.sin(sim.time * 2.3) * 4;
          const cx = orb.cx + 2;
          const cy = orb.cy + 4 + bobY;
          const headR = sim.W * 0.068;
          for (let k = 1; k <= 3; k++) {
            ctx.strokeStyle = `rgba(56, 189, 248, ${(0.24 / k).toFixed(3)})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, headR * (1.28 + k * 0.34), 0, Math.PI * 2);
            ctx.stroke();
          }
          drawComet(cx, cy, headR, -1, 0.68, sim.time * 0.45, 1.85, 0, false);
        }
      } else if (curState === "countdown" || curState === "playing" || curState === "impact") {
        const sky = ctx.createLinearGradient(0, 0, 0, sim.H);
        sky.addColorStop(0, "#050c24");
        sky.addColorStop(0.42, "#0d2454");
        sky.addColorStop(0.76, "#16427a");
        sky.addColorStop(1, "#29749c");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, sim.W, sim.H);

        if (sim.slowMoTimer > 0) {
          const alpha = clamp(sim.slowMoTimer / 0.5, 0, 1) * 0.16;
          ctx.fillStyle = `rgba(253, 224, 71, ${alpha.toFixed(3)})`;
          ctx.fillRect(0, 0, sim.W, sim.H);
        }

        drawStars(0.9);
        for (const f of sim.fireEmbers) {
          ctx.save();
          ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1) * 0.7;
          ctx.fillStyle = f.color;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const planet = getPlanetGeometry();
        drawPlanet(curState === "impact");

        for (const ent of sim.entities) {
          if (ent.type === "comet") {
            const dist = Math.hypot(ent.x - planet.cx, ent.y - planet.cy) - planet.radius;
            const danger = clamp(1 - dist / (sim.W * 0.24), 0, 1);
            drawComet(ent.x, ent.y, ent.r, ent.vx, ent.vy, ent.rot, 1.0, danger, ent.boosted);
          } else if (ent.type === "skull") {
            drawHazardMine(ent);
          } else if (ent.type === "star") {
            drawStarCrystal(ent);
          }
        }

        if (curState === "impact") {
          const elapsed = 0.85 - sim.impactTimer;
          if (elapsed > 0.35) {
            const flashPhase = (elapsed - 0.35) / 0.5;
            const flashAlpha = Math.sin(clamp(flashPhase, 0, 1) * Math.PI);
            ctx.fillStyle = `rgba(255, 255, 255, ${(flashAlpha * 0.96).toFixed(3)})`;
            ctx.fillRect(0, 0, sim.W, sim.H);
          }
        }
      } else if (curState === "gameover") {
        const won = propsRef.current.lastOutcome === "won";
        const sky = ctx.createLinearGradient(0, 0, 0, sim.H);
        if (won) {
          sky.addColorStop(0, "#061130");
          sky.addColorStop(0.55, "#0e3a6e");
          sky.addColorStop(1, "#156b8c");
        } else {
          sky.addColorStop(0, "#450a1e");
          sky.addColorStop(0.55, "#991b1b");
          sky.addColorStop(1, "#d97706");
        }
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, sim.W, sim.H);
        drawStars(won ? 0.9 : 0.42);
        if (won) drawPlanet(false);
      }

      for (const s of sim.shards) {
        ctx.save();
        ctx.globalAlpha = clamp(s.life / s.maxLife, 0, 1);
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(0, 0, s.r, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      for (const p of sim.particles) {
        ctx.save();
        ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      for (const pop of sim.popups) {
        ctx.save();
        ctx.globalAlpha = clamp(pop.life / pop.maxLife, 0, 1);
        ctx.font = "800 17px Outfit, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = pop.color;
        ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
        ctx.shadowBlur = 8;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }
      drawBladeTrail();
      ctx.restore();
    }

    let rafId = 0;
    function loop(now) {
      if (!sim.lastFrame) sim.lastFrame = now;
      const dt = Math.min(0.05, (now - sim.lastFrame) / 1000);
      sim.lastFrame = now;
      update(dt);
      render();
      rafId = window.requestAnimationFrame(loop);
    }
    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      if (ro) ro.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
    };
  }, []);

  return <canvas id="gameCanvas" ref={canvasRef} aria-label="Nakshatra Cut game canvas" />;
}
