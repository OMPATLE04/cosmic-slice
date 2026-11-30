/* Custom game audio player for Nakshatra Cut */
const AUDIO_TRACKS = {
  slice: "/audio/slice_ayye.mpeg",
  gameOver: "/audio/faaaa.mpeg"
};

function createTrackState(url) {
  return {
    url,
    buffer: null,
    loadingPromise: null,
    fallbackAudio: null,
    activeSource: null,
    activeElement: null
  };
}

export class CosmicAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.tracks = {
      slice: createTrackState(AUDIO_TRACKS.slice),
      gameOver: createTrackState(AUDIO_TRACKS.gameOver)
    };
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
    this.preloadTrack("slice");
    this.preloadTrack("gameOver");
    return this.ctx;
  }

  preloadTrack(key) {
    const track = this.tracks[key];
    if (!track || track.buffer || track.loadingPromise) return;
    if (!track.fallbackAudio && typeof Audio !== "undefined") {
      track.fallbackAudio = new Audio(track.url);
      track.fallbackAudio.preload = "auto";
    }
    if (!this.ctx) return;

    track.loadingPromise = fetch(track.url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load ${key} audio`);
        return res.arrayBuffer();
      })
      .then((buf) => this.ctx.decodeAudioData(buf))
      .then((decoded) => {
        track.buffer = decoded;
      })
      .catch(() => {})
      .finally(() => {
        track.loadingPromise = null;
      });
  }

  stopTrack(key) {
    const track = this.tracks[key];
    if (!track) return;
    if (track.activeSource) {
      try {
        track.activeSource.stop(0);
      } catch (_) {}
      track.activeSource = null;
    }
    if (track.activeElement) {
      try {
        track.activeElement.pause();
        track.activeElement.currentTime = 0;
      } catch (_) {}
      track.activeElement = null;
    }
  }

  playTrack(key, { exclusive = false } = {}) {
    if (this.muted) return;
    const track = this.tracks[key];
    if (!track) return;
    if (exclusive) this.stopTrack(key);

    const ctx = this.ensureContext();
    if (ctx && track.buffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = track.buffer;
        src.connect(ctx.destination);
        if (exclusive) {
          track.activeSource = src;
          src.onended = () => {
            if (track.activeSource === src) track.activeSource = null;
          };
        }
        src.start(0);
        return;
      } catch (_) {}
    }

    if (typeof Audio !== "undefined") {
      try {
        const el = track.fallbackAudio ? track.fallbackAudio.cloneNode() : new Audio(track.url);
        if (exclusive) {
          track.activeElement = el;
          el.onended = () => {
            if (track.activeElement === el) track.activeElement = null;
          };
        }
        el.play().catch(() => {});
      } catch (_) {}
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) {
      this.stopGameOver();
    }
  }

  isMuted() {
    return this.muted;
  }

  playSlice() {
    this.playTrack("slice");
  }

  playGameOver() {
    this.playTrack("gameOver", { exclusive: true });
  }

  stopGameOver() {
    this.stopTrack("gameOver");
  }

  playExplosion(isSkull) {
    if (isSkull) {
      this.playGameOver();
    }
  }

  // Remaining legacy sound hooks intentionally silenced
  playWhoosh() {}
  playStarBonus() {}
  playStartBurst() {}
  playClick() {}
}

export const sharedAudio = new CosmicAudio();
