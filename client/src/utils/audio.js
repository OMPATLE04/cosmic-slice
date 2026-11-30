/* Custom audio player for Nakshatra Cut (meteoroid slice + plasma mine / game-over) */
const TRACK_URLS = {
  slice: "/audio/slice_ayye.mpeg",
  gameover: "/audio/gameover_mine.mpeg"
};

const GAMEOVER_DEDUPE_MS = 2500;

export class CosmicAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.buffers = {};
    this.loadingPromises = {};
    this.fallbackAudios = {};
    this.lastGameOverAt = 0;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    Object.keys(TRACK_URLS).forEach((key) => this.preloadTrack(key));
    return this.ctx;
  }

  preloadTrack(key) {
    const url = TRACK_URLS[key];
    if (!url || this.buffers[key] || this.loadingPromises[key]) return;

    if (!this.fallbackAudios[key] && typeof Audio !== "undefined") {
      const el = new Audio(url);
      el.preload = "auto";
      this.fallbackAudios[key] = el;
    }
    if (!this.ctx) return;

    this.loadingPromises[key] = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load audio track: ${key}`);
        return res.arrayBuffer();
      })
      .then((buf) => this.ctx.decodeAudioData(buf))
      .then((decoded) => {
        this.buffers[key] = decoded;
      })
      .catch(() => {})
      .finally(() => {
        delete this.loadingPromises[key];
      });
  }

  _playTrack(key) {
    if (this.muted) return;
    const url = TRACK_URLS[key];
    if (!url) return;

    const ctx = this.ensureContext();
    const decoded = this.buffers[key];
    if (ctx && decoded) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.connect(ctx.destination);
        src.start(0);
        return;
      } catch (_) {}
    }

    if (typeof Audio !== "undefined") {
      try {
        const cached = this.fallbackAudios[key];
        const el = cached ? cached.cloneNode() : new Audio(url);
        el.play().catch(() => {});
      } catch (_) {}
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  isMuted() {
    return this.muted;
  }

  playSlice() {
    this._playTrack("slice");
  }

  playGameOver(force = false) {
    const now = Date.now();
    if (!force && now - this.lastGameOverAt < GAMEOVER_DEDUPE_MS) return;
    this.lastGameOverAt = now;
    this._playTrack("gameover");
  }

  playStartBurst() {
    this.lastGameOverAt = 0;
  }

  // Remaining legacy hooks kept silent
  playWhoosh() {}
  playStarBonus() {}
  playExplosion() {}
  playClick() {}
}

export const sharedAudio = new CosmicAudio();
