/* Custom game audio player for Nakshatra Cut */
const CLIP_URLS = {
  slice: "/audio/slice_ayye.mpeg",
  gameOver: "/audio/FAAA_2.mpeg"
};

export class CosmicAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.buffers = {};
    this.loading = {};
    this.fallbacks = {};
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
    Object.keys(CLIP_URLS).forEach((key) => this._preloadClip(key));
    return this.ctx;
  }

  _preloadClip(key) {
    const url = CLIP_URLS[key];
    if (!url || this.buffers[key] || this.loading[key]) return;
    if (!this.fallbacks[key] && typeof Audio !== "undefined") {
      const el = new Audio(url);
      el.preload = "auto";
      this.fallbacks[key] = el;
    }
    if (!this.ctx) return;

    this.loading[key] = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load ${key} audio`);
        return res.arrayBuffer();
      })
      .then((buf) => this.ctx.decodeAudioData(buf))
      .then((decoded) => {
        this.buffers[key] = decoded;
      })
      .catch(() => {})
      .finally(() => {
        delete this.loading[key];
      });
  }

  _playClip(key) {
    if (this.muted) return;
    const url = CLIP_URLS[key];
    if (!url) return;
    const ctx = this.ensureContext();
    if (ctx && this.buffers[key]) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = this.buffers[key];
        src.connect(ctx.destination);
        src.start(0);
        return;
      } catch (_) {}
    }

    if (typeof Audio !== "undefined") {
      try {
        const el = this.fallbacks[key] ? this.fallbacks[key].cloneNode() : new Audio(url);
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
    this._playClip("slice");
  }

  playGameOver() {
    this._playClip("gameOver");
  }

  // Legacy sound hooks intentionally silenced (all existing game audio removed)
  playWhoosh() {}
  playStarBonus() {}
  playStartBurst() {}
  playExplosion() {}
  playClick() {}
}

export const sharedAudio = new CosmicAudio();
