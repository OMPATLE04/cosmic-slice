import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import GameCanvas from "./components/GameCanvas";
import PlatformModal from "./components/PlatformModal";
import ResultOverlay from "./components/ResultOverlay";
import AdminDashboard from "./components/AdminDashboard";
import { apiRequest, loadToken, saveToken } from "./utils/api";
import { sharedAudio } from "./utils/audio";

const DEFAULT_ENTRY_OPTIONS = [10, 20, 50, 100, 200, 500];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export default function App() {
  const [routePath, setRoutePath] = useState(() => window.location.pathname);

  const [authToken, setAuthToken] = useState(() => loadToken());
  const [currentUser, setCurrentUser] = useState(null);
  const [currentWallet, setCurrentWallet] = useState({ balance: 0, totalEarned: 0, totalSpent: 0 });
  const [currentBadge, setCurrentBadge] = useState({ label: "Lunar Cadet" });

  const [platformConfig, setPlatformConfig] = useState({
    quickPlay: {
      winProbabilityPct: 45,
      payoutMultiplier: 1.8,
      durationSeconds: 45,
      targetScore: 95,
      maxMistakes: 2,
      entryOptions: DEFAULT_ENTRY_OPTIONS
    },
    duelArena: {
      platformFeePct: 10,
      durationSeconds: 45,
      targetScore: 95,
      maxMistakes: 2,
      entryOptions: DEFAULT_ENTRY_OPTIONS,
      matchmakingTimeoutSec: 45
    },
    difficulty: { speedScale: 1.0, skullChanceBoost: 0 }
  });

  const [selectedQpEntry, setSelectedQpEntry] = useState(50);
  const [selectedDuelEntry, setSelectedDuelEntry] = useState(50);

  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("dashboard");
  const pendingTabRef = useRef("dashboard");

  // Game states: "title" | "countdown" | "playing" | "impact" | "gameover"
  const [gameState, setGameState] = useState("title");
  const [activeMatch, setActiveMatch] = useState(null);
  const [lastPlayedMode, setLastPlayedMode] = useState("quick_play");
  const [lastOutcome, setLastOutcome] = useState("lost");
  const [resultData, setResultData] = useState(null);
  const [celebrationTrigger, setCelebrationTrigger] = useState(0);
  const [muted, setMuted] = useState(false);

  // HUD
  const [hudScore, setHudScore] = useState(0);
  const [hudMistakes, setHudMistakes] = useState(0);
  const [hudRemaining, setHudRemaining] = useState(45);
  const [oppScore, setOppScore] = useState(0);

  // Countdown
  const [countdownInfo, setCountdownInfo] = useState({ modeLabel: "", num: "3", subText: "" });
  const countdownTimerRef = useRef(null);

  // Duel lobby & socket
  const [duelLobbyState, setDuelLobbyState] = useState({
    phase: "idle",
    entryAmount: 50,
    totalPool: 100,
    timeoutSec: 45,
    elapsedSec: 0,
    opponent: null
  });
  const [duelStatus, setDuelStatus] = useState("");
  const socketRef = useRef(null);
  const duelWaitTimerRef = useRef(null);
  const activeMatchRef = useRef(null);
  activeMatchRef.current = activeMatch;
  const gameOverAudioPlayedRef = useRef(false);

  // Trigger custom game-over audio once per round (skipping if plasma mine already triggered it)
  useEffect(() => {
    if (gameState === "gameover") {
      if (!gameOverAudioPlayedRef.current) {
        gameOverAudioPlayedRef.current = true;
        sharedAudio.playGameOver();
      }
    } else if (gameState === "title" || gameState === "countdown" || gameState === "playing") {
      gameOverAudioPlayedRef.current = false;
      sharedAudio.stopGameOver();
    }
  }, [gameState]);

  // Browser history navigation between Game & Admin
  useEffect(() => {
    const onPop = () => setRoutePath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function navigateTo(nextPath) {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
      setRoutePath(nextPath);
    }
  }

  const refreshMe = useCallback(async (tokenOverride = authToken) => {
    if (!tokenOverride) return;
    try {
      const me = await apiRequest("/api/auth/me", {}, tokenOverride);
      setCurrentUser(me.user);
      setCurrentWallet(me.wallet);
      setCurrentBadge(me.badge || { label: "Lunar Cadet" });
    } catch (_) {}
  }, [authToken]);

  // Initial config + session restore
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const cfg = await apiRequest("/api/config", {}, "");
        if (!cancelled) {
          setPlatformConfig(cfg);
          const qpOpts = cfg.quickPlay?.entryOptions || DEFAULT_ENTRY_OPTIONS;
          const duelOpts = cfg.duelArena?.entryOptions || DEFAULT_ENTRY_OPTIONS;
          setSelectedQpEntry((prev) => (qpOpts.includes(prev) ? prev : qpOpts[0]));
          setSelectedDuelEntry((prev) => (duelOpts.includes(prev) ? prev : duelOpts[0]));
        }
      } catch (_) {}

      const tok = loadToken();
      if (!tok) return;
      try {
        const me = await apiRequest("/api/auth/me", {}, tok);
        if (cancelled) return;
        setAuthToken(tok);
        setCurrentUser(me.user);
        setCurrentWallet(me.wallet);
        setCurrentBadge(me.badge || { label: "Lunar Cadet" });
        if (me.user?.settings && typeof me.user.settings.soundEnabled === "boolean") {
          const nextMuted = !me.user.settings.soundEnabled;
          sharedAudio.setMuted(nextMuted);
          setMuted(nextMuted);
        }
      } catch (_) {
        if (!cancelled) {
          saveToken("");
          setAuthToken("");
          setCurrentUser(null);
        }
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const beginCountdown = useCallback((modeLabel, subText, msTotal, onGo) => {
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    setGameState("countdown");
    const endAt = Date.now() + msTotal;

    const tick = () => {
      const rem = endAt - Date.now();
      if (rem <= 0) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
        sharedAudio.playStartBurst();
        setCountdownInfo({ modeLabel, num: "SLICE!", subText });
        setGameState("playing");
        if (onGo) onGo();
        return;
      }
      const sec = String(Math.ceil(rem / 1000));
      setCountdownInfo((prev) => {
        if (prev.num !== sec) sharedAudio.playClick();
        return { modeLabel, num: sec, subText };
      });
    };
    tick();
    countdownTimerRef.current = setInterval(tick, 100);
  }, []);

  // Connect Socket.IO when authenticated
  useEffect(() => {
    if (!authToken || !currentUser) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return;
    }

    const s = io({ auth: { token: authToken } });
    socketRef.current = s;

    s.on("duel:queued", (data) => {
      setCurrentWallet((w) => ({ ...w, balance: data.walletBalance }));
      const joinedAt = Date.now();
      setDuelLobbyState({
        phase: "waiting",
        entryAmount: data.entryAmount,
        totalPool: data.payout.totalPool,
        timeoutSec: data.timeoutSec,
        elapsedSec: 0,
        opponent: null
      });
      if (duelWaitTimerRef.current) clearInterval(duelWaitTimerRef.current);
      duelWaitTimerRef.current = setInterval(() => {
        setDuelLobbyState((prev) => ({
          ...prev,
          elapsedSec: Math.floor((Date.now() - joinedAt) / 1000)
        }));
      }, 500);
    });

    s.on("duel:queue_cancelled", (data) => {
      if (duelWaitTimerRef.current) clearInterval(duelWaitTimerRef.current);
      if (typeof data.walletBalance === "number") {
        setCurrentWallet((w) => ({ ...w, balance: data.walletBalance }));
      }
      setDuelLobbyState((prev) => ({ ...prev, phase: "idle", opponent: null }));
      setDuelStatus(
        data.reason === "timeout"
          ? "Matchmaking timed out. Virtual coins refunded."
          : "Queue cancelled. Virtual coins refunded."
      );
    });

    s.on("duel:error", (data) => {
      setDuelStatus(data.error || "Duel error.");
    });

    s.on("duel:match_found", (data) => {
      if (duelWaitTimerRef.current) clearInterval(duelWaitTimerRef.current);
      setDuelLobbyState({
        phase: "matched",
        entryAmount: data.entryAmount,
        totalPool: data.payout.totalPool,
        timeoutSec: 45,
        elapsedSec: 0,
        opponent: data.opponent
      });

      setTimeout(() => {
        setModalOpen(false);
        setDuelLobbyState((prev) => ({ ...prev, phase: "idle", opponent: null }));
        setLastPlayedMode("duel_arena");
        setOppScore(0);
        setHudScore(0);
        setHudMistakes(0);
        setHudRemaining(data.durationSeconds);
        setResultData(null);
        setActiveMatch({
          mode: "duel_arena",
          matchId: data.matchId,
          entryAmount: data.entryAmount,
          seed: data.seed,
          durationSeconds: data.durationSeconds,
          targetScore: data.targetScore,
          maxMistakes: data.maxMistakes,
          difficulty: data.difficulty,
          payout: data.payout,
          opponent: data.opponent
        });

        const waitMs = Math.max(800, data.startAt - Date.now());
        beginCountdown(
          `DUEL ARENA vs @${data.opponent.username}`,
          `Pool ₹${data.payout.totalPool} • Winner Gets ₹${data.payout.winnerReward}`,
          waitMs
        );
      }, 900);
    });

    s.on("duel:opponent_progress", (data) => {
      setOppScore(data.score || 0);
    });

    s.on("duel:waiting_opponent", (data) => {
      const m = activeMatchRef.current;
      setLastOutcome("won");
      setGameState("gameover");
      setResultData((prev) => {
        if (prev && prev.settled) return prev;
        return {
          settled: false,
          badgeText: "DUEL ARENA",
          badgeWon: true,
          title: "Waiting for Opponent",
          subtitle: "Your verified score is submitted. Settling duel...",
          scoreBoxLabel: "YOUR SCORE",
          midBoxLabel: "OPPONENT",
          scoreValue: String(data.yourScore),
          midValue: "...",
          rewardValue: "Pending",
          matchIdShort: m ? `${m.matchId.slice(0, 12)}…` : "-",
          metaDetailLabel: "Status",
          metaDetailValue: "Waiting for opponent finish",
          primaryLabel: "Play Again",
          primaryAction: "replay"
        };
      });
    });

    s.on("duel:result", (data) => {
      if (typeof data.walletBalance === "number") {
        setCurrentWallet((w) => ({ ...w, balance: data.walletBalance }));
      }
      const won = data.outcome === "won";
      const tie = data.outcome === "tie";
      setLastOutcome(won || tie ? "won" : "lost");
      if (won) {
        setCelebrationTrigger((c) => c + 1);
        sharedAudio.playStarBonus();
      }
      setGameState("gameover");
      setResultData({
        settled: true,
        badgeText: won ? "DUEL VICTORY" : tie ? "DUEL TIE • REFUNDED" : data.outcome === "flagged" ? "FLAGGED" : "DUEL LOST",
        badgeWon: won || tie,
        title: won ? `You Win ₹${data.virtualReward}!` : tie ? `Tie! ₹${data.virtualReward} Refunded` : "Duel Lost",
        subtitle: data.summaryNote || "",
        scoreBoxLabel: "YOUR SCORE",
        midBoxLabel: `VS ${data.opponentUsername}`,
        scoreValue: String(data.yourScore),
        midValue: String(data.opponentScore),
        rewardValue: data.virtualReward > 0 ? `+₹${data.virtualReward}` : "₹0",
        matchIdShort: `${data.matchId.slice(0, 12)}…`,
        metaDetailLabel: `Pool (${data.platformFeePct}% Fee)`,
        metaDetailValue: `₹${data.totalPool} (₹${data.platformVirtualFee} fee)`,
        primaryLabel: "Play Again",
        primaryAction: "replay"
      });
      refreshMe();
    });

    return () => {
      if (duelWaitTimerRef.current) clearInterval(duelWaitTimerRef.current);
      s.disconnect();
      socketRef.current = null;
    };
  }, [authToken, currentUser?.userId, beginCountdown, refreshMe]);

  function openHub(tabName = "dashboard") {
    if (!currentUser && tabName !== "leaderboard") {
      pendingTabRef.current = tabName;
      setActiveTab("auth");
      setModalOpen(true);
      return;
    }
    setActiveTab(tabName);
    setModalOpen(true);
  }

  function handleAuthSuccess(data) {
    saveToken(data.token);
    setAuthToken(data.token);
    setCurrentUser(data.user);
    setCurrentWallet(data.wallet);
    setCurrentBadge(data.badge || { label: "Lunar Cadet" });
    setActiveTab(pendingTabRef.current || "dashboard");
  }

  function handleLogout() {
    apiRequest("/api/auth/logout", { method: "POST" }, authToken).catch(() => {});
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    saveToken("");
    setAuthToken("");
    setCurrentUser(null);
    setCurrentWallet({ balance: 0, totalEarned: 0, totalSpent: 0 });
    setModalOpen(false);
    setActiveMatch(null);
    setResultData(null);
    setGameState("title");
  }

  async function handleStartQuickPlay(entryAmount) {
    const data = await apiRequest(
      "/api/quickplay/start",
      { method: "POST", body: JSON.stringify({ entryAmount }) },
      authToken
    );
    setCurrentWallet((w) => ({ ...w, balance: data.walletBalance }));
    setModalOpen(false);
    setLastPlayedMode("quick_play");
    setOppScore(0);
    setHudScore(0);
    setHudMistakes(0);
    setHudRemaining(data.durationSeconds);
    setResultData(null);
    setActiveMatch({
      mode: "quick_play",
      matchId: data.matchId,
      entryAmount: data.entryAmount,
      durationSeconds: data.durationSeconds,
      targetScore: data.targetScore,
      maxMistakes: data.maxMistakes,
      difficulty: data.difficulty || platformConfig.difficulty,
      winProbabilityPct: data.winProbabilityPct,
      payoutMultiplier: data.payoutMultiplier
    });

    beginCountdown(
      `QUICK PLAY • ₹${data.entryAmount}`,
      `Luck-Based Draw (${data.winProbabilityPct}% win • ${data.payoutMultiplier}x)`,
      2400
    );
  }

  function handleJoinDuelQueue(entryAmount) {
    if (!socketRef.current || !socketRef.current.connected) {
      setDuelStatus("Connecting to Duel Arena server... please try again in a moment.");
      return;
    }
    setDuelStatus("");
    socketRef.current.emit("duel:join_queue", { entryAmount });
  }

  function handleCancelDuelQueue() {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit("duel:cancel_queue");
    }
  }

  const handleHudUpdate = useCallback(({ score, mistakes, roundRemaining, enteringImpact, hitSkull }) => {
    setHudScore(score);
    setHudMistakes(mistakes);
    setHudRemaining(roundRemaining);
    if (enteringImpact) {
      if (hitSkull) {
        gameOverAudioPlayedRef.current = true;
      }
      setGameState("impact");
    }
  }, []);

  const handleDuelProgress = useCallback(({ score, mistakes }) => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit("duel:progress", { score, mistakes });
    }
  }, []);

  const handleRoundFinish = useCallback(
    async ({ survived, score, mistakes, hitSkull, lossReason, slices }) => {
      const m = activeMatchRef.current;
      if (!m) return;

      const payload = {
        matchId: m.matchId,
        survived,
        outcome: survived ? "won" : "lost",
        lossReason,
        clientScore: score,
        telemetry: { mistakes, hitSkull, slices }
      };

      if (m.mode === "duel_arena") {
        if (socketRef.current && socketRef.current.connected) {
          socketRef.current.emit("duel:submit", payload);
        }
        setLastOutcome("won");
        setGameState("gameover");
        setResultData({
          settled: false,
          badgeText: "DUEL ARENA",
          badgeWon: true,
          title: "Waiting for Opponent",
          subtitle: "Your verified score is submitted. Settling duel...",
          scoreBoxLabel: "YOUR SCORE",
          midBoxLabel: "OPPONENT",
          scoreValue: String(score),
          midValue: "...",
          rewardValue: "Pending",
          matchIdShort: `${m.matchId.slice(0, 12)}…`,
          metaDetailLabel: "Status",
          metaDetailValue: "Waiting for opponent finish",
          primaryLabel: "Play Again",
          primaryAction: "replay"
        });
        return;
      }

      const pctLocal = clamp(Math.round((score / m.targetScore) * 100), 0, 100);
      setGameState("gameover");
      setResultData({
        badgeText: "VERIFYING",
        badgeWon: false,
        title: "Verifying...",
        subtitle: "Checking match result...",
        scoreBoxLabel: "SCORE",
        midBoxLabel: "PERF",
        scoreValue: String(score),
        midValue: `${pctLocal}%`,
        rewardValue: "...",
        matchIdShort: `${m.matchId.slice(0, 12)}…`,
        metaDetailLabel: "Verification",
        metaDetailValue: "Verifying match...",
        primaryLabel: "Play Again",
        primaryAction: "replay"
      });

      try {
        const data = await apiRequest(
          "/api/quickplay/complete",
          { method: "POST", body: JSON.stringify(payload) },
          authToken
        );
        setCurrentWallet((w) => ({ ...w, balance: data.walletBalance }));

        const won = data.outcome === "won";
        const flagged = data.outcome === "flagged";
        setLastOutcome(won ? "won" : "lost");
        if (won) {
          setCelebrationTrigger((c) => c + 1);
          sharedAudio.playStarBonus();
        }

        setResultData({
          badgeText: won ? "QUICK PLAY WIN (LUCK DRAW)" : flagged ? "ANTI-CHEAT BLOCKED" : "LUCK-BASED DRAW • NO WIN",
          badgeWon: won,
          title: won ? `You Win ₹${data.virtualReward}!` : flagged ? "Score Rejected" : "No Reward This Round",
          subtitle: won
            ? `₹${data.virtualReward} added to your wallet via random server draw.`
            : flagged
              ? data.lossReason
              : "Decided by random server draw (luck-based). Play for fun — never chase losses.",
          scoreBoxLabel: "SCORE",
          midBoxLabel: "PERF",
          scoreValue: `${data.validatedScore}/${data.targetScore}`,
          midValue: `${data.percentage}%`,
          rewardValue: data.virtualReward > 0 ? `+₹${data.virtualReward}` : "₹0",
          matchIdShort: `${data.matchId.slice(0, 12)}…`,
          metaDetailLabel: "Verification",
          metaDetailValue: data.verified ? "Verified" : "Flagged",
          primaryLabel: won ? "Play Again" : "Back to Home",
          primaryAction: won ? "replay" : "home"
        });
        refreshMe();
      } catch (err) {
        setResultData((prev) => ({
          ...prev,
          metaDetailValue: err.message,
          rewardValue: "₹0"
        }));
      }
    },
    [authToken, refreshMe]
  );

  function goHome() {
    setActiveMatch(null);
    setResultData(null);
    setGameState("title");
  }

  function handleResultPrimaryAction(action, mode) {
    goHome();
    if (action !== "home") {
      openHub(mode === "duel_arena" ? "duel" : "quickplay");
    }
  }

  if (routePath === "/admin" || routePath === "/admin.html") {
    return <AdminDashboard onBackToGame={() => navigateTo("/")} />;
  }

  const qpCfg = platformConfig.quickPlay || {};
  const maxMistakes = activeMatch ? activeMatch.maxMistakes : Number(qpCfg.maxMistakes ?? 2);
  const totalShields = maxMistakes + 1;
  const remainingShields = Math.max(0, totalShields - hudMistakes);
  const targetScore = activeMatch ? activeMatch.targetScore : Number(qpCfg.targetScore || 95);
  const hudPerf = clamp(Math.round((hudScore / targetScore) * 100), 0, 100);
  const hudSecs = Math.max(0, Math.ceil(hudRemaining));

  return (
    <div className="viewport-bg">
      <main className="game-shell" id="gameShell">
        <GameCanvas
          gameState={gameState}
          activeMatch={activeMatch}
          lastOutcome={lastOutcome}
          modalOpen={modalOpen}
          celebrationTrigger={celebrationTrigger}
          onHudUpdate={handleHudUpdate}
          onDuelProgress={handleDuelProgress}
          onTitleOrbSlice={() => openHub("quickplay")}
          onRoundFinish={handleRoundFinish}
        />

        {/* Gameplay HUD */}
        <header className={`hud ${gameState !== "playing" ? "dimmed" : ""}`} aria-live="polite">
          <div className="hud-left">
            <div className="score-pill">
              <span className="pill-label">SCORE</span>
              <span className="pill-value">{hudScore}</span>
            </div>
            <div className="perf-pill">
              <span className="pill-value">{hudPerf}%</span>
              <span className="tier-chip">{activeMatch?.mode === "duel_arena" ? "DUEL" : "QUICK"}</span>
            </div>
            {activeMatch?.mode === "duel_arena" && (
              <div className="perf-pill">
                <span className="pill-label">{activeMatch.opponent?.username?.slice(0, 8) || "OPP"}</span>
                <span className="pill-value">{oppScore}</span>
              </div>
            )}
          </div>

          <div className="hud-right">
            <div className="shields-pill" title="Planetary Shields">
              {Array.from({ length: totalShields }).map((_, idx) => (
                <span key={idx} className={`shield-pip ${idx < remainingShields ? "" : "broken"}`} />
              ))}
            </div>
            <div className={`timer-pill ${hudSecs <= 10 ? "urgent" : ""}`}>{hudSecs}s</div>
            <button
              className="icon-btn"
              type="button"
              title="Toggle Sound"
              aria-label="Toggle Sound"
              onClick={() => {
                const next = !muted;
                sharedAudio.setMuted(next);
                setMuted(next);
                if (!next) sharedAudio.playClick();
              }}
            >
              {!muted ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              )}
            </button>
          </div>
        </header>

        {/* Countdown Overlay */}
        {gameState === "countdown" && (
          <section className="countdown-overlay" aria-live="assertive">
            <div className="countdown-card">
              <span className="countdown-mode">{countdownInfo.modeLabel}</span>
              <div className="countdown-num">{countdownInfo.num}</div>
              <p className="countdown-sub">{countdownInfo.subText}</p>
            </div>
          </section>
        )}

        {/* Title / Landing Overlay */}
        {gameState === "title" && (
          <section className="overlay title-overlay">
            <div className="title-topbar">
              <button
                className="wallet-pill interactive-pill"
                type="button"
                title="Open Wallet"
                onClick={() => openHub("wallet")}
              >
                <span className="pill-label">WALLET</span>
                <span className="pill-value">
                  {currentUser ? `₹${Number(currentWallet.balance || 0).toLocaleString()}` : "Login"}
                </span>
              </button>
              <div className="title-nav-btns">
                <button className="mini-btn" type="button" onClick={() => openHub("daily")}>
                  Daily
                </button>
                <button className="mini-btn" type="button" onClick={() => openHub("leaderboard")}>
                  Ranks
                </button>
                <button
                  className="mini-btn"
                  type="button"
                  onClick={() => openHub(currentUser ? "profile" : "auth")}
                >
                  {currentUser ? currentUser.username : "Login"}
                </button>
                <a
                  className="mini-btn"
                  href="/admin.html"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo("/admin.html");
                  }}
                >
                  Admin
                </a>
              </div>
            </div>

            <div className="title-header">
              <span className="title-kicker">{qpCfg.durationSeconds || 45}s NAKSHATRA ARCADE</span>
              <h1 className="game-title">NAKSHATRA CUT</h1>
              {currentUser && (
                <p className="user-greeting">
                  {currentUser.username} • {currentBadge?.label || "Lunar Cadet"}
                </p>
              )}
            </div>

            <div className="title-spacer" />

            <div className="title-bottom">
              <p className="slice-prompt">slice meteoroid or choose mode</p>

              <div className="mode-cta-row">
                <button className="continue-btn compact-cta" type="button" onClick={() => openHub("quickplay")}>
                  Quick Play
                </button>
                <button
                  className="continue-btn compact-cta duel-cta"
                  type="button"
                  onClick={() => openHub("duel")}
                >
                  Duel Arena
                </button>
              </div>

              <div className="legend-row">
                <span className="legend-chip good">
                  <span className="dot comet-dot" /> Slice Meteoroids
                </span>
                <span className="legend-chip bad">
                  <span className="dot skull-dot" /> Avoid Plasma Mines
                </span>
                <span className="legend-chip shield">
                  <span className="dot shield-dot" /> {totalShields} Shield{totalShields === 1 ? "" : "s"}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Result Overlay */}
        {gameState === "gameover" && (
          <ResultOverlay
            resultData={resultData}
            lastPlayedMode={lastPlayedMode}
            walletBalance={currentWallet.balance}
            onPrimaryAction={handleResultPrimaryAction}
            onOpenHub={(tab) => {
              goHome();
              openHub(tab);
            }}
            onGoHome={goHome}
          />
        )}

        {/* Platform Hub Modal */}
        <PlatformModal
          open={modalOpen}
          activeTab={activeTab}
          authToken={authToken}
          currentUser={currentUser}
          currentWallet={currentWallet}
          currentBadge={currentBadge}
          platformConfig={platformConfig}
          selectedQpEntry={selectedQpEntry}
          setSelectedQpEntry={setSelectedQpEntry}
          selectedDuelEntry={selectedDuelEntry}
          setSelectedDuelEntry={setSelectedDuelEntry}
          duelLobbyState={duelLobbyState}
          duelStatus={duelStatus}
          onSelectTab={(tab) => openHub(tab)}
          onClose={() => setModalOpen(false)}
          onAuthSuccess={handleAuthSuccess}
          onWalletChange={setCurrentWallet}
          onProfileUpdate={(user, badge) => {
            setCurrentUser(user);
            if (badge) setCurrentBadge(badge);
          }}
          onSoundPreference={(soundEnabled) => {
            sharedAudio.setMuted(!soundEnabled);
            setMuted(!soundEnabled);
          }}
          onLogout={handleLogout}
          onStartQuickPlay={handleStartQuickPlay}
          onJoinDuelQueue={handleJoinDuelQueue}
          onCancelDuelQueue={handleCancelDuelQueue}
        />
      </main>
    </div>
  );
}
