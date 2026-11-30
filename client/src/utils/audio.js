/* Custom meteoroid slice audio player for Nakshatra Cut */
const SLICE_AUDIO_URL = "/audio/slice_ayye.mpeg";

export class CosmicAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.sliceBuffer = null;
    this.loadingPromise = null;
    this.fallbackAudio = null;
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
    this.preloadSliceAudio();
    return this.ctx;
  }

  preloadSliceAudio() {
    if (this.sliceBuffer || this.loadingPromise) return;
    if (!this.fallbackAudio && typeof Audio !== "undefined") {
      this.fallbackAudio = new Audio(SLICE_AUDIO_URL);
      this.fallbackAudio.preload = "auto";
    }
    if (!this.ctx) return;

    this.loadingPromise = fetch(SLICE_AUDIO_URL)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load slice audio");
        return res.arrayBuffer();
      })
      .then((buf) => this.ctx.decodeAudioData(buf))
      .then((decoded) => {
        this.sliceBuffer = decoded;
      })
      .catch(() => {})
      .finally(() => {
        this.loadingPromise = null;
      });
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  isMuted() {
    return this.muted;
  }

  playSlice() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (ctx && this.sliceBuffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = this.sliceBuffer;
        src.connect(ctx.destination);
        src.start(0);
        return;
      } catch (_) {}
    }

    if (typeof Audio !== "undefined") {
      try {
        const el = this.fallbackAudio ? this.fallbackAudio.cloneNode() : new Audio(SLICE_AUDIO_URL);
        el.play().catch(() => {});
      } catch (_) {}
    }
  }

  // Legacy sound hooks intentionally silenced (all existing game audio removed)
  playWhoosh() {}
  playStarBonus() {}
  playStartBurst() {}
  playExplosion() {}
  playClick() {}
}

export const sharedAudio = new CosmicAudio();
