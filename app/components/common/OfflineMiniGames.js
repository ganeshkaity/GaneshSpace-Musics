"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

const TEMPO_BEST_KEY = 'gs_offline_tempo_best_v1';
const MEMORY_BEST_KEY = 'gs_offline_memory_best_v1';

function readStoredBest(key) {
  if (typeof window === 'undefined') return 0;
  try {
    const val = Number(window.localStorage.getItem(key) || 0);
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

function writeStoredBest(key, val) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, String(Math.floor(val)));
  } catch {}
}

/**
 * Minimalist flat endless runner on HTML5 canvas.
 * Zero gradients, zero card box, sharp geometry matching #121212 / #1ed760 theme.
 */
export function TempoRunGame() {
  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const stateRef = useRef({
    phase: 'idle', // 'idle' | 'running' | 'over'
    score: 0,
    best: 0,
    speed: 250,
    playerY: 0,
    playerVy: 0,
    grounded: true,
    obstacles: [],
    spawnTimer: 1.1,
    lastTs: 0,
    stride: 0,
  });

  const [phase, setPhase] = useState('idle');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);

  useEffect(() => {
    const saved = readStoredBest(TEMPO_BEST_KEY);
    stateRef.current.best = saved;
    setBest(saved);
  }, []);

  const resetAndStart = useCallback(() => {
    const s = stateRef.current;
    s.phase = 'running';
    s.score = 0;
    s.speed = 250;
    s.playerY = 0;
    s.playerVy = 0;
    s.grounded = true;
    s.obstacles = [];
    s.spawnTimer = 0.9;
    s.lastTs = 0;
    s.stride = 0;
    setScore(0);
    setPhase('running');
  }, []);

  const triggerJump = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'idle' || s.phase === 'over') {
      resetAndStart();
      return;
    }
    if (s.grounded) {
      s.playerVy = -450;
      s.grounded = false;
    }
  }, [resetAndStart]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        const tag = e.target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') return;
        e.preventDefault();
        triggerJump();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerJump]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const LOGIC_W = 540;
    const LOGIC_H = 220;
    const GROUND_Y = 178;
    const PLAYER_X = 68;
    const PLAYER_W = 20;
    const PLAYER_H = 26;
    const GRAVITY = 1320;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(LOGIC_W * dpr);
      canvas.height = Math.round(LOGIC_H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const draw = (s) => {
      ctx.fillStyle = '#121212';
      ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);

      // Subtle flat beat markers along baseline
      ctx.fillStyle = '#242424';
      const spacing = 48;
      const offset = (s.stride * 0.65) % spacing;
      for (let x = -offset; x < LOGIC_W; x += spacing) {
        ctx.fillRect(Math.round(x), GROUND_Y + 8, 2, 5);
      }

      // Crisp 1px horizon rule
      ctx.fillStyle = '#333333';
      ctx.fillRect(0, GROUND_Y, LOGIC_W, 1);

      // Obstacles (flat equalizer bars)
      for (const ob of s.obstacles) {
        const barTop = GROUND_Y - ob.h;
        ctx.fillStyle = '#e5e5e5';
        ctx.fillRect(Math.round(ob.x), Math.round(barTop), ob.w, ob.h);
        if (ob.dual) {
          ctx.fillStyle = '#737373';
          ctx.fillRect(Math.round(ob.x + ob.w + 4), Math.round(GROUND_Y - ob.h2), ob.w2, ob.h2);
        }
      }

      // Runner (minimal flat equalizer glyph in GS Music green)
      const py = GROUND_Y - PLAYER_H + s.playerY;
      ctx.fillStyle = s.phase === 'over' ? '#f59e0b' : '#1ed760';
      const bob = s.phase === 'running' && s.grounded ? Math.sin(s.stride * 0.24) * 2.5 : 0;
      ctx.fillRect(PLAYER_X, Math.round(py + 6 + bob), 5, Math.round(PLAYER_H - 6 - bob));
      ctx.fillRect(PLAYER_X + 7, Math.round(py - bob * 0.5), 6, Math.round(PLAYER_H + bob * 0.5));
      ctx.fillRect(PLAYER_X + 15, Math.round(py + 4 - bob), 5, Math.round(PLAYER_H - 4 + bob));

      // Minimal ground hint text inside canvas only when idle/over
      if (s.phase === 'idle') {
        ctx.fillStyle = '#737373';
        ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('TAP OR PRESS SPACE TO JUMP', LOGIC_W / 2, 92);
      } else if (s.phase === 'over') {
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('OFF BEAT  —  TAP OR PRESS SPACE', LOGIC_W / 2, 92);
      }
    };

    const tick = (ts) => {
      const s = stateRef.current;
      if (!s.lastTs) s.lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - s.lastTs) / 1000));
      s.lastTs = ts;

      if (s.phase === 'running') {
        s.speed = Math.min(470, s.speed + dt * 9.5);
        s.stride += s.speed * dt;
        s.score += dt * 11;
        const wholeScore = Math.floor(s.score);
        if (wholeScore !== Math.floor(s.score - dt * 11)) {
          setScore(wholeScore);
        }

        // Jump physics
        s.playerVy += GRAVITY * dt;
        s.playerY += s.playerVy * dt;
        if (s.playerY >= 0) {
          s.playerY = 0;
          s.playerVy = 0;
          s.grounded = true;
        }

        // Spawn obstacles
        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          const h = 24 + Math.floor(Math.random() * 24);
          const dual = Math.random() > 0.58 && s.speed > 280;
          s.obstacles.push({
            x: LOGIC_W + 12,
            w: 11 + Math.floor(Math.random() * 7),
            h,
            dual,
            w2: 9,
            h2: 18 + Math.floor(Math.random() * 18),
          });
          const minGap = Math.max(0.68, 1.35 - (s.speed - 250) / 480);
          s.spawnTimer = minGap + Math.random() * 0.55;
        }

        // Move & check collisions
        const pLeft = PLAYER_X + 3;
        const pRight = PLAYER_X + PLAYER_W - 3;
        const pBottom = GROUND_Y + s.playerY - 2;

        for (let i = s.obstacles.length - 1; i >= 0; i -= 1) {
          const ob = s.obstacles[i];
          ob.x -= s.speed * dt;
          if (ob.x + ob.w + (ob.dual ? ob.w2 + 6 : 0) < -10) {
            s.obstacles.splice(i, 1);
            continue;
          }

          const hitFirst =
            pRight > ob.x + 2 &&
            pLeft < ob.x + ob.w - 2 &&
            pBottom > GROUND_Y - ob.h + 3;
          const hitSecond =
            ob.dual &&
            pRight > ob.x + ob.w + 5 &&
            pLeft < ob.x + ob.w + 4 + ob.w2 - 1 &&
            pBottom > GROUND_Y - ob.h2 + 3;

          if (hitFirst || hitSecond) {
            s.phase = 'over';
            const finalScore = Math.floor(s.score);
            setScore(finalScore);
            if (finalScore > s.best) {
              s.best = finalScore;
              setBest(finalScore);
              writeStoredBest(TEMPO_BEST_KEY, finalScore);
            }
            setPhase('over');
            break;
          }
        }
      }

      draw(s);
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-neutral-400">
            Tempo Run
          </p>
          <p className="text-xs text-neutral-500 mt-0.5">
            Tap or press Space to clear incoming bars.
          </p>
        </div>

        <div className="flex items-center gap-5 font-mono text-xs tabular-nums shrink-0">
          <div>
            <span className="text-neutral-500 mr-1.5">SCORE</span>
            <span className="text-white font-bold">{String(score).padStart(4, '0')}</span>
          </div>
          <div>
            <span className="text-neutral-500 mr-1.5">BEST</span>
            <span className="text-[#1ed760] font-bold">{String(best).padStart(4, '0')}</span>
          </div>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          e.preventDefault();
          triggerJump();
        }}
        role="img"
        aria-label="Tempo Run offline game canvas. Tap or press Space to jump."
        className="w-full h-auto block cursor-pointer select-none touch-manipulation"
      />

      <div className="flex items-center justify-between pt-1 text-xs">
        <button
          type="button"
          onClick={triggerJump}
          className="px-4 py-2 rounded bg-[#1ed760] hover:bg-[#1fdf64] text-black font-bold transition cursor-pointer"
        >
          {phase === 'idle' ? 'Start Run' : phase === 'over' ? 'Play Again' : 'Jump'}
        </button>
        <span className="font-mono text-[11px] text-neutral-500">
          SPACE / UP / TAP
        </span>
      </div>
    </div>
  );
}

const PADS = [
  { id: 0, label: '01', note: 'C4', freq: 261.63, activeBg: '#1ed760', activeText: '#0a0a0a' },
  { id: 1, label: '02', note: 'E4', freq: 329.63, activeBg: '#ffffff', activeText: '#0a0a0a' },
  { id: 2, label: '03', note: 'G4', freq: 392.0, activeBg: '#525252', activeText: '#ffffff' },
  { id: 3, label: '04', note: 'B4', freq: 493.88, activeBg: '#a3a3a3', activeText: '#0a0a0a' },
];

/**
 * Minimalist 4-pad rhythm memory sequence game with optional Web Audio synth tones.
 * Works 100% offline with zero external audio files.
 */
export function MemoryBeatGame() {
  const [phase, setPhase] = useState('idle'); // 'idle' | 'showing' | 'input' | 'over'
  const [round, setRound] = useState(0);
  const [best, setBest] = useState(0);
  const [activePad, setActivePad] = useState(null);
  const [soundOn, setSoundOn] = useState(true);

  const audioCtxRef = useRef(null);
  const seqRef = useRef([]);
  const inputIdxRef = useRef(0);
  const timersRef = useRef([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    setBest(readStoredBest(MEMORY_BEST_KEY));
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current = [];
      try {
        audioCtxRef.current?.close();
      } catch {}
    };
  }, []);

  const clearTimers = () => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  };

  const playTone = useCallback(
    (freq, durationSec = 0.24) => {
      if (!soundOn || typeof window === 'undefined') return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        let ctx = audioCtxRef.current;
        if (!ctx || ctx.state === 'closed') {
          ctx = new AudioCtx();
          audioCtxRef.current = ctx;
        }
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.12, now + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + durationSec + 0.02);
      } catch {}
    },
    [soundOn]
  );

  const flashPad = useCallback(
    (padId, durationMs = 280) => {
      const pad = PADS[padId];
      if (!pad) return;
      setActivePad(padId);
      playTone(pad.freq, durationMs / 1000);
      const t = setTimeout(() => {
        if (mountedRef.current) setActivePad((curr) => (curr === padId ? null : curr));
      }, durationMs);
      timersRef.current.push(t);
    },
    [playTone]
  );

  const playSequence = useCallback(
    (seq) => {
      clearTimers();
      setPhase('showing');
      setActivePad(null);
      const stepMs = Math.max(360, 560 - seq.length * 18);

      seq.forEach((padId, idx) => {
        const t = setTimeout(() => {
          if (!mountedRef.current) return;
          flashPad(padId, Math.max(220, stepMs - 140));
        }, 320 + idx * stepMs);
        timersRef.current.push(t);
      });

      const doneTimer = setTimeout(() => {
        if (!mountedRef.current) return;
        inputIdxRef.current = 0;
        setPhase('input');
      }, 360 + seq.length * stepMs);
      timersRef.current.push(doneTimer);
    },
    [flashPad]
  );

  const startGame = useCallback(() => {
    clearTimers();
    const first = Math.floor(Math.random() * 4);
    seqRef.current = [first];
    inputIdxRef.current = 0;
    setRound(1);
    playSequence([first]);
  }, [playSequence]);

  const handlePadPress = (padId) => {
    if (phase !== 'input') return;
    flashPad(padId, 200);

    const seq = seqRef.current;
    const expected = seq[inputIdxRef.current];
    if (padId !== expected) {
      clearTimers();
      playTone(130.81, 0.35);
      const completed = Math.max(0, seq.length - 1);
      setBest((prev) => {
        if (completed > prev) {
          writeStoredBest(MEMORY_BEST_KEY, completed);
          return completed;
        }
        return prev;
      });
      setPhase('over');
      return;
    }

    inputIdxRef.current += 1;
    if (inputIdxRef.current >= seq.length) {
      const completed = seq.length;
      setBest((prev) => {
        if (completed > prev) {
          writeStoredBest(MEMORY_BEST_KEY, completed);
          return completed;
        }
        return prev;
      });
      const nextSeq = [...seq, Math.floor(Math.random() * 4)];
      seqRef.current = nextSeq;
      setRound(nextSeq.length);
      const pauseTimer = setTimeout(() => {
        if (mountedRef.current) playSequence(nextSeq);
      }, 520);
      timersRef.current.push(pauseTimer);
    }
  };

  const statusText =
    phase === 'idle'
      ? 'Watch the pattern, then repeat it.'
      : phase === 'showing'
        ? 'Listen and watch...'
        : phase === 'input'
          ? 'Your turn.'
          : `Missed on round ${round}.`;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-neutral-400">
            Memory Beat
          </p>
          <p
            className={`text-xs mt-0.5 ${
              phase === 'over' ? 'text-amber-300' : phase === 'input' ? 'text-[#1ed760]' : 'text-neutral-500'
            }`}
          >
            {statusText}
          </p>
        </div>

        <div className="flex items-center gap-5 font-mono text-xs tabular-nums shrink-0">
          <div>
            <span className="text-neutral-500 mr-1.5">ROUND</span>
            <span className="text-white font-bold">{String(round).padStart(2, '0')}</span>
          </div>
          <div>
            <span className="text-neutral-500 mr-1.5">BEST</span>
            <span className="text-[#1ed760] font-bold">{String(best).padStart(2, '0')}</span>
          </div>
        </div>
      </div>

      {/* 2x2 Flat Sharp Pads Separated Only by Hairline Gaps (Zero Containers / Zero Gradients) */}
      <div className="grid grid-cols-2 gap-2.5 max-w-md">
        {PADS.map((pad) => {
          const isActive = activePad === pad.id;
          return (
            <button
              key={pad.id}
              type="button"
              onClick={() => handlePadPress(pad.id)}
              disabled={phase !== 'input'}
              style={
                isActive
                  ? { backgroundColor: pad.activeBg, color: pad.activeText, borderColor: pad.activeBg }
                  : undefined
              }
              className={`h-24 sm:h-28 rounded border text-left p-3.5 flex flex-col justify-between transition-colors duration-100 select-none ${
                isActive
                  ? ''
                  : 'bg-[#1a1a1a] border-white/15 text-neutral-300 hover:border-white/35'
              } ${phase === 'input' ? 'cursor-pointer active:opacity-90' : 'cursor-default'}`}
              aria-label={`Pad ${pad.note}`}
            >
              <span className="font-mono text-[11px] opacity-70">{pad.label}</span>
              <span className="text-lg font-black tracking-tight">{pad.note}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-1 text-xs">
        <button
          type="button"
          onClick={startGame}
          className="px-4 py-2 rounded bg-[#1ed760] hover:bg-[#1fdf64] text-black font-bold transition cursor-pointer"
        >
          {phase === 'idle' ? 'Start Game' : phase === 'over' ? 'Play Again' : 'Restart'}
        </button>

        <button
          type="button"
          onClick={() => setSoundOn((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-neutral-400 hover:text-white transition cursor-pointer"
          aria-label={soundOn ? 'Mute game tones' : 'Unmute game tones'}
        >
          {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
          <span>{soundOn ? 'Sound On' : 'Muted'}</span>
        </button>
      </div>
    </div>
  );
}
