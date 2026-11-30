import { useEffect, useState } from "react";
import { apiRequest } from "../utils/api";
import { sharedAudio } from "../utils/audio";

const DEFAULT_ENTRY_OPTIONS = [10, 20, 50, 100, 200, 500];

const VIEW_TITLES = {
  auth: "Account Access",
  dashboard: "Nakshatra Cut Hub",
  quickplay: "Mode 1: Quick Play",
  duel: "Mode 2: Duel Arena",
  wallet: "Wallet",
  daily: "Daily Rewards & Missions",
  leaderboard: "Nakshatra Leaderboard",
  history: "Match History",
  profile: "Profile & Settings"
};

const HUB_TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "wallet", label: "Wallet" },
  { id: "leaderboard", label: "Ranks" },
  { id: "profile", label: "Profile" }
];

export default function PlatformModal({
  open,
  activeTab,
  authToken,
  currentUser,
  currentWallet,
  currentBadge,
  platformConfig,
  selectedQpEntry,
  setSelectedQpEntry,
  selectedDuelEntry,
  setSelectedDuelEntry,
  duelLobbyState,
  duelStatus,
  onSelectTab,
  onClose,
  onAuthSuccess,
  onWalletChange,
  onProfileUpdate,
  onSoundPreference,
  onLogout,
  onStartQuickPlay,
  onJoinDuelQueue,
  onCancelDuelQueue
}) {
  const [authMode, setAuthMode] = useState("login");
  const [authStatus, setAuthStatus] = useState("");
  const [loginId, setLoginId] = useState("");
  const [loginPwd, setLoginPwd] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPwd, setRegPwd] = useState("");
  const [regColor, setRegColor] = useState("#38bdf8");

  const [qpStatus, setQpStatus] = useState("");
  const [qpBusy, setQpBusy] = useState(false);

  const [walletData, setWalletData] = useState(null);
  const [dailyData, setDailyData] = useState(null);
  const [dailyStatus, setDailyStatus] = useState("");
  const [lbPeriod, setLbPeriod] = useState("all");
  const [lbLimit, setLbLimit] = useState(10);
  const [lbEntries, setLbEntries] = useState(null);
  const [historyData, setHistoryData] = useState(null);

  const [profUsername, setProfUsername] = useState("");
  const [profColor, setProfColor] = useState("#38bdf8");
  const [profSound, setProfSound] = useState(true);
  const [curPwd, setCurPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [profileStatus, setProfileStatus] = useState("");

  useEffect(() => {
    if (!open) return;
    setAuthStatus("");
    setQpStatus("");
    setDailyStatus("");
    setProfileStatus("");

    if (activeTab === "wallet" && authToken) {
      setWalletData(null);
      apiRequest("/api/wallet", {}, authToken)
        .then((d) => {
          setWalletData(d);
          if (d.wallet) onWalletChange(d.wallet);
        })
        .catch((err) => setWalletData({ error: err.message }));
    } else if (activeTab === "daily" && authToken) {
      setDailyData(null);
      apiRequest("/api/daily", {}, authToken)
        .then(setDailyData)
        .catch((err) => setDailyData({ error: err.message }));
    } else if (activeTab === "history" && authToken) {
      setHistoryData(null);
      apiRequest("/api/history", {}, authToken)
        .then(setHistoryData)
        .catch((err) => setHistoryData({ error: err.message }));
    } else if (activeTab === "profile" && currentUser) {
      setProfUsername(currentUser.username || "");
      setProfColor(currentUser.avatarColor || "#38bdf8");
      setProfSound(!sharedAudio.isMuted());
    }
  }, [open, activeTab, authToken, currentUser]);

  useEffect(() => {
    if (!open || activeTab !== "leaderboard") return;
    setLbEntries(null);
    apiRequest(`/api/leaderboard?period=${lbPeriod}&limit=${lbLimit}`, {}, authToken)
      .then((d) => setLbEntries(d.entries || []))
      .catch((err) => setLbEntries({ error: err.message }));
  }, [open, activeTab, lbPeriod, lbLimit, authToken]);

  if (!open) return null;

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setAuthStatus("Signing in...");
    try {
      const data = await apiRequest(
        "/api/auth/login",
        {
          method: "POST",
          body: JSON.stringify({ login: loginId.trim(), password: loginPwd })
        },
        ""
      );
      onAuthSuccess(data);
    } catch (err) {
      setAuthStatus(err.message);
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    setAuthStatus("Creating account & granting 1,000 virtual coins...");
    try {
      const data = await apiRequest(
        "/api/auth/register",
        {
          method: "POST",
          body: JSON.stringify({
            username: regUsername.trim(),
            email: regEmail.trim(),
            password: regPwd,
            avatarColor: regColor
          })
        },
        ""
      );
      onAuthSuccess(data);
    } catch (err) {
      setAuthStatus(err.message);
    }
  }

  async function handleQuickPlayClick() {
    setQpStatus("Starting verified Quick Play match...");
    setQpBusy(true);
    try {
      await onStartQuickPlay(selectedQpEntry);
    } catch (err) {
      setQpStatus(err.message);
    } finally {
      setQpBusy(false);
    }
  }

  async function handleClaimDaily(key) {
    setDailyStatus("Claiming...");
    try {
      const res = await apiRequest(
        "/api/daily/claim",
        { method: "POST", body: JSON.stringify({ rewardKey: key }) },
        authToken
      );
      onWalletChange(res.wallet);
      setDailyData(res.state);
      setDailyStatus(`Claimed +₹${res.claimedItem.amount} to your wallet!`);
      sharedAudio.playStarBonus();
    } catch (err) {
      setDailyStatus(err.message);
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setProfileStatus("Saving...");
    try {
      const data = await apiRequest(
        "/api/profile",
        {
          method: "PATCH",
          body: JSON.stringify({
            username: profUsername.trim(),
            avatarColor: profColor,
            settings: { soundEnabled: profSound, showHints: true }
          })
        },
        authToken
      );
      onSoundPreference(profSound);
      onProfileUpdate(data.user, data.badge);
      setProfileStatus("Profile & settings saved.");
    } catch (err) {
      setProfileStatus(err.message);
    }
  }

  async function handlePasswordChange(e) {
    e.preventDefault();
    setProfileStatus("Updating password...");
    try {
      await apiRequest(
        "/api/profile",
        {
          method: "PATCH",
          body: JSON.stringify({ currentPassword: curPwd, newPassword: newPwd })
        },
        authToken
      );
      setCurPwd("");
      setNewPwd("");
      setProfileStatus("Password updated securely.");
    } catch (err) {
      setProfileStatus(err.message);
    }
  }

  const qp = platformConfig.quickPlay || {};
  const da = platformConfig.duelArena || {};
  const qpEntries = qp.entryOptions || DEFAULT_ENTRY_OPTIONS;
  const duelEntries = da.entryOptions || DEFAULT_ENTRY_OPTIONS;
  const winReturn = Math.round(selectedQpEntry * (qp.payoutMultiplier || 1.8));
  const duelPool = selectedDuelEntry * 2;
  const duelFee = Math.round(duelPool * ((da.platformFeePct ?? 10) / 100));
  const duelWin = duelPool - duelFee;

  const userStats = currentUser?.stats || {};
  const winRate =
    userStats.totalMatches > 0 ? Math.round((userStats.wins / userStats.totalMatches) * 100) : 0;

  return (
    <section
      className="modal-backdrop"
      id="platformModal"
      role="dialog"
      aria-modal="true"
      aria-label="Nakshatra Cut Platform"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card platform-card">
        <div className="modal-header">
          <div>
            <h3>{VIEW_TITLES[activeTab] || "Nakshatra Cut"}</h3>
            <p className="modal-subtitle">Nakshatra Cut • Demo Virtual Wallet</p>
          </div>
          <button className="icon-btn" type="button" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>

        {activeTab !== "auth" && currentUser && (
          <div className="hub-tabs">
            {HUB_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`tab-pill ${activeTab === t.id ? "active" : ""}`}
                onClick={() => onSelectTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {/* Auth View */}
        {activeTab === "auth" && (
          <div className="hub-view">
            <div className="auth-switch">
              <button
                type="button"
                className={`tab-pill ${authMode === "login" ? "active" : ""}`}
                onClick={() => {
                  setAuthMode("login");
                  setAuthStatus("");
                }}
              >
                Login
              </button>
              <button
                type="button"
                className={`tab-pill ${authMode === "register" ? "active" : ""}`}
                onClick={() => {
                  setAuthMode("register");
                  setAuthStatus("");
                }}
              >
                Register (+1,000 Coins)
              </button>
            </div>

            {authMode === "login" ? (
              <form className="cosmic-form" onSubmit={handleLoginSubmit}>
                <label className="field-label">
                  Username or Email
                  <input
                    className="cosmic-input"
                    type="text"
                    placeholder="player_one or email@example.com"
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                    required
                  />
                </label>
                <label className="field-label">
                  Password
                  <input
                    className="cosmic-input"
                    type="password"
                    placeholder="Enter your password"
                    value={loginPwd}
                    onChange={(e) => setLoginPwd(e.target.value)}
                    required
                  />
                </label>
                <button className="continue-btn full-btn" type="submit">
                  Sign In
                </button>
              </form>
            ) : (
              <form className="cosmic-form" onSubmit={handleRegisterSubmit}>
                <label className="field-label">
                  Username (3–20 letters/numbers)
                  <input
                    className="cosmic-input"
                    type="text"
                    placeholder="cosmic_blade"
                    pattern="[a-zA-Z0-9_]{3,20}"
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    required
                  />
                </label>
                <label className="field-label">
                  Email
                  <input
                    className="cosmic-input"
                    type="email"
                    placeholder="you@example.com"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    required
                  />
                </label>
                <label className="field-label">
                  Password (min 6 chars)
                  <input
                    className="cosmic-input"
                    type="password"
                    minLength={6}
                    placeholder="Create password"
                    value={regPwd}
                    onChange={(e) => setRegPwd(e.target.value)}
                    required
                  />
                </label>
                <label className="field-label">
                  Avatar Glow
                  <select
                    className="cosmic-input"
                    value={regColor}
                    onChange={(e) => setRegColor(e.target.value)}
                  >
                    <option value="#38bdf8">Nakshatra Cyan</option>
                    <option value="#f59e0b">Solar Saffron</option>
                    <option value="#34d399">Aurora Emerald</option>
                    <option value="#6366f1">Astral Indigo</option>
                    <option value="#fb7185">Nebula Coral</option>
                  </select>
                </label>
                <button className="continue-btn full-btn" type="submit">
                  Create Account &amp; Get 1,000 Coins
                </button>
              </form>
            )}
            <p className="form-status">{authStatus}</p>
          </div>
        )}

        {/* Dashboard View */}
        {activeTab === "dashboard" && currentUser && (
          <div className="hub-view">
            <div className="profile-banner">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <div>
                  <strong style={{ fontSize: 15 }}>@{currentUser.username}</strong>
                  <small style={{ display: "block", color: "#9ec5e8" }}>
                    ID: {currentUser.userId} • {currentBadge?.label || "Lunar Cadet"}
                  </small>
                </div>
                <strong style={{ color: "#fde047", fontSize: 16 }}>
                  ₹{Number(currentWallet.balance || 0).toLocaleString()}
                </strong>
              </div>
            </div>

            <div className="dash-stats-grid">
              <div className="mini-stat">
                <span>Matches Played</span>
                <strong>{Number(userStats.totalMatches || 0)}</strong>
              </div>
              <div className="mini-stat">
                <span>Win Rate</span>
                <strong>{winRate}%</strong>
              </div>
              <div className="mini-stat">
                <span>Highest Score</span>
                <strong>{Number(userStats.highestScore || 0)}</strong>
              </div>
              <div className="mini-stat">
                <span>Login Streak</span>
                <strong>{Number(userStats.currentStreak || 0)} Days</strong>
              </div>
            </div>

            <div className="mode-cards-grid">
              <div className="mode-card">
                <span className="mode-tag">MODE 1 • LUCK-BASED DRAW</span>
                <h4>QUICK PLAY</h4>
                <p>
                  Slice meteoroids for score &amp; rank. Virtual coin rewards are decided by a random server draw
                  (luck-based, not skill-based).
                </p>
                <button className="continue-btn full-btn" type="button" onClick={() => onSelectTab("quickplay")}>
                  Enter Quick Play
                </button>
              </div>
              <div className="mode-card duel-card">
                <span className="mode-tag">MODE 2 • MULTIPLAYER PVP</span>
                <h4>DUEL ARENA</h4>
                <p>
                  Compete live 1v1 against real online players under identical conditions. Highest verified score wins!
                </p>
                <button className="continue-btn full-btn duel-cta" type="button" onClick={() => onSelectTab("duel")}>
                  Enter Duel Arena
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quick Play View */}
        {activeTab === "quickplay" && currentUser && (
          <div className="hub-view">
            <div className="section-block">
              <h4>Select Virtual Coin Entry</h4>
              <div className="entry-grid">
                {qpEntries.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className={`entry-btn ${amt === selectedQpEntry ? "active" : ""}`}
                    onClick={() => setSelectedQpEntry(amt)}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
            </div>

            <div className="payout-preview">
              <div className="meta-row">
                <span>Your Balance</span>
                <strong>₹{Number(currentWallet.balance || 0).toLocaleString()}</strong>
              </div>
              <div className="meta-row">
                <span>Entry Amount</span>
                <strong>₹{selectedQpEntry}</strong>
              </div>
              <div className="meta-row">
                <span>Random Draw Win ({qp.winProbabilityPct ?? 45}% chance)</span>
                <strong style={{ color: "#4ade80" }}>
                  +₹{winReturn} ({qp.payoutMultiplier ?? 1.8}x)
                </strong>
              </div>
              <div className="meta-row">
                <span>Random Draw Loss ({100 - (qp.winProbabilityPct ?? 45)}% chance)</span>
                <strong style={{ color: "#fb7185" }}>₹0</strong>
              </div>
            </div>

            <p className="form-status">{qpStatus}</p>
            <button
              className="continue-btn full-btn"
              type="button"
              disabled={qpBusy}
              onClick={handleQuickPlayClick}
            >
              Confirm Entry &amp; Start Quick Play
            </button>
          </div>
        )}

        {/* Duel Arena View */}
        {activeTab === "duel" && currentUser && (
          <div className="hub-view">
            <div className="rules-banner">
              <strong>Duel Arena Rules (Live 1v1 Multiplayer):</strong>
              <span>
                Matched against a real online player with the same entry amount. Equal waves &amp; timer. Highest
                verified score wins!
              </span>
              <small>
                Platform virtual accounting fee: {da.platformFeePct ?? 10}% of total pool. Ties refund both players
                100%.
              </small>
            </div>

            {duelLobbyState.phase === "idle" && (
              <>
                <div className="section-block">
                  <h4>Select Duel Entry Amount</h4>
                  <div className="entry-grid">
                    {duelEntries.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        className={`entry-btn ${amt === selectedDuelEntry ? "active" : ""}`}
                        onClick={() => setSelectedDuelEntry(amt)}
                      >
                        ₹{amt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="payout-preview">
                  <div className="meta-row">
                    <span>Your Balance</span>
                    <strong>₹{Number(currentWallet.balance || 0).toLocaleString()}</strong>
                  </div>
                  <div className="meta-row">
                    <span>Total Pool (2 Players)</span>
                    <strong>₹{duelPool}</strong>
                  </div>
                  <div className="meta-row">
                    <span>Platform Fee ({da.platformFeePct ?? 10}%)</span>
                    <strong>₹{duelFee}</strong>
                  </div>
                  <div className="meta-row">
                    <span>Winner Receives</span>
                    <strong style={{ color: "#4ade80" }}>₹{duelWin}</strong>
                  </div>
                </div>
                <p className="form-status">{duelStatus}</p>
                <button
                  className="continue-btn full-btn duel-cta"
                  type="button"
                  onClick={() => onJoinDuelQueue(selectedDuelEntry)}
                >
                  Find Online Opponent
                </button>
              </>
            )}

            {duelLobbyState.phase === "waiting" && (
              <div className="waiting-box">
                <div className="radar-ring" />
                <h4>Searching for online opponent...</h4>
                <p>
                  Escrowed {duelLobbyState.entryAmount} virtual coins • Pool {duelLobbyState.totalPool} • Timeout{" "}
                  {duelLobbyState.timeoutSec}s
                </p>
                <p className="wait-timer">
                  Elapsed: {duelLobbyState.elapsedSec}s / {duelLobbyState.timeoutSec}s
                </p>
                <button className="mini-btn danger-outline" type="button" onClick={onCancelDuelQueue}>
                  Cancel &amp; Refund
                </button>
              </div>
            )}

            {duelLobbyState.phase === "matched" && duelLobbyState.opponent && (
              <div className="opponent-box">
                <span className="mode-tag">OPPONENT FOUND</span>
                <h4>@{duelLobbyState.opponent.username}</h4>
                <p>
                  {duelLobbyState.opponent.badge?.label || "Lunar Cadet"} • Entry ₹{duelLobbyState.entryAmount}
                </p>
                <p className="countdown-hint">Synchronizing cosmic wave seed...</p>
              </div>
            )}
          </div>
        )}

        {/* Wallet View */}
        {activeTab === "wallet" && currentUser && (
          <div className="hub-view">
            <div className="dash-stats-grid">
              <div className="mini-stat">
                <span>Current Balance</span>
                <strong>₹{Number(walletData?.wallet?.balance ?? currentWallet.balance ?? 0).toLocaleString()}</strong>
              </div>
              <div className="mini-stat">
                <span>Total Earned</span>
                <strong style={{ color: "#4ade80" }}>
                  ₹{Number(walletData?.wallet?.totalEarned ?? currentWallet.totalEarned ?? 0).toLocaleString()}
                </strong>
              </div>
              <div className="mini-stat">
                <span>Total Spent</span>
                <strong style={{ color: "#fb7185" }}>
                  ₹{Number(walletData?.wallet?.totalSpent ?? currentWallet.totalSpent ?? 0).toLocaleString()}
                </strong>
              </div>
              <div className="mini-stat">
                <span>Net Match P/L</span>
                <strong>
                  {Number(walletData?.summary?.netProfit || 0) >= 0 ? "+" : "-"}₹
                  {Math.abs(Number(walletData?.summary?.netProfit || 0)).toLocaleString()}
                </strong>
              </div>
            </div>

            <div className="rules-banner">
              <strong>Non-Redeemable Virtual Coins</strong>
              <small>
                Virtual coins are for entertainment inside Nakshatra Cut only. They cannot be withdrawn, transferred, or
                exchanged for cash.
              </small>
            </div>

            <div className="section-block">
              <h4>Immutable Transaction Ledger</h4>
              <div className="list-stack">
                {!walletData && <div className="list-row">Loading ledger...</div>}
                {walletData?.error && <div className="list-row">{walletData.error}</div>}
                {walletData?.transactions && walletData.transactions.length === 0 && (
                  <div className="list-row">No transactions yet.</div>
                )}
                {walletData?.transactions?.map((tx) => {
                  const sign = tx.direction === "credit" ? "+" : "-";
                  const col = tx.direction === "credit" ? "#4ade80" : "#fb7185";
                  return (
                    <div className="list-row" key={tx.txId}>
                      <div>
                        <strong>{tx.description || tx.type}</strong>
                        <small>
                          {new Date(tx.createdAt).toLocaleString()} • Balance: ₹
                          {Number(tx.balanceAfter || 0).toLocaleString()}
                        </small>
                      </div>
                      <strong style={{ color: col }}>
                        {sign}₹{Number(tx.amount || 0)}
                      </strong>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Daily Rewards View */}
        {activeTab === "daily" && currentUser && (
          <div className="hub-view">
            {dailyData && !dailyData.error && (
              <div className="profile-banner">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <strong>Consecutive Login Streak: {Number(dailyData.streakDays || 0)} Day(s)</strong>
                    <small style={{ display: "block", color: "#9ec5e8" }}>
                      Today: {Number(dailyData.dailyProgress?.matchesPlayed || 0)} matches •{" "}
                      {Number(dailyData.dailyProgress?.wins || 0)} wins
                    </small>
                  </div>
                  <strong style={{ color: "#fde047" }}>₹{Number(currentWallet.balance || 0).toLocaleString()}</strong>
                </div>
              </div>
            )}

            <div className="list-stack">
              {!dailyData && <div className="list-row">Loading daily rewards...</div>}
              {dailyData?.error && <div className="list-row">{dailyData.error}</div>}
              {dailyData?.rewards?.map((r) => (
                <div className="list-row" key={r.key}>
                  <div>
                    <strong>
                      {r.title} (+₹{r.amount})
                    </strong>
                    <small>
                      {r.description} • Progress: {r.progress}/{r.target}
                    </small>
                  </div>
                  {r.claimed ? (
                    <span className="mini-btn" style={{ opacity: 0.6, cursor: "default" }}>
                      Claimed
                    </span>
                  ) : r.eligible ? (
                    <button
                      className="mini-btn"
                      style={{ background: "linear-gradient(135deg,#0ea5e9,#f59e0b)", color: "#fff" }}
                      type="button"
                      onClick={() => handleClaimDaily(r.key)}
                    >
                      Claim +₹{r.amount}
                    </button>
                  ) : (
                    <span className="mini-btn" style={{ opacity: 0.55, cursor: "default" }}>
                      {r.progress}/{r.target}
                    </span>
                  )}
                </div>
              ))}
            </div>
            <p className="form-status">{dailyStatus}</p>
          </div>
        )}

        {/* Leaderboard View */}
        {activeTab === "leaderboard" && (
          <div className="hub-view">
            <div className="filter-row">
              <div className="auth-switch">
                <button
                  type="button"
                  className={`tab-pill ${lbPeriod === "all" ? "active" : ""}`}
                  onClick={() => setLbPeriod("all")}
                >
                  All-Time
                </button>
                <button
                  type="button"
                  className={`tab-pill ${lbPeriod === "weekly" ? "active" : ""}`}
                  onClick={() => setLbPeriod("weekly")}
                >
                  Weekly
                </button>
              </div>
              <div className="auth-switch">
                <button
                  type="button"
                  className={`tab-pill ${lbLimit === 10 ? "active" : ""}`}
                  onClick={() => setLbLimit(10)}
                >
                  Top 10
                </button>
                <button
                  type="button"
                  className={`tab-pill ${lbLimit === 50 ? "active" : ""}`}
                  onClick={() => setLbLimit(50)}
                >
                  Top 50
                </button>
              </div>
            </div>

            <div className="list-stack">
              {!lbEntries && <div className="list-row">Loading rankings...</div>}
              {lbEntries?.error && <div className="list-row">{lbEntries.error}</div>}
              {Array.isArray(lbEntries) && lbEntries.length === 0 && (
                <div className="list-row">No ranked matches played yet.</div>
              )}
              {Array.isArray(lbEntries) &&
                lbEntries.map((row) => (
                  <div className="list-row" key={row.userId}>
                    <div>
                      <strong>
                        #{row.rank} {row.username} •{" "}
                        <span style={{ color: "#38bdf8" }}>{row.badge?.label || "Lunar Cadet"}</span>
                      </strong>
                      <small>
                        {row.totalMatches} matches • {row.wins} wins ({row.winRate}%) • Best: {row.highestScore}
                      </small>
                    </div>
                    <strong style={{ color: "#fde047" }}>{Number(row.rankingScore || 0).toLocaleString()} pts</strong>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Match History View */}
        {activeTab === "history" && currentUser && (
          <div className="hub-view">
            {historyData && !historyData.error && (
              <div className="dash-stats-grid">
                <div className="mini-stat">
                  <span>Wins / Losses</span>
                  <strong>
                    {historyData.summary?.wins || 0} / {historyData.summary?.losses || 0}
                  </strong>
                </div>
                <div className="mini-stat">
                  <span>Ties • Net P/L</span>
                  <strong>
                    {historyData.summary?.ties || 0} • {(historyData.summary?.netProfit || 0) >= 0 ? "+" : "-"}₹
                    {Math.abs(historyData.summary?.netProfit || 0)}
                  </strong>
                </div>
              </div>
            )}

            <div className="section-block">
              <h4>Recent Matches</h4>
              <div className="list-stack">
                {!historyData && <div className="list-row">Loading match history...</div>}
                {historyData?.error && <div className="list-row">{historyData.error}</div>}
                {historyData?.recent && historyData.recent.length === 0 && (
                  <div className="list-row">No completed matches yet.</div>
                )}
                {historyData?.recent?.map((m) => {
                  const modeTxt =
                    m.mode === "duel_arena" ? `DUEL vs ${m.opponentUsername || "Player"}` : "QUICK PLAY";
                  const outColor = m.outcome === "won" ? "#4ade80" : m.outcome === "tie" ? "#38bdf8" : "#fb7185";
                  return (
                    <div className="list-row" key={m.historyId || m.matchId}>
                      <div>
                        <strong>
                          {modeTxt} • <span style={{ color: outColor }}>{String(m.outcome).toUpperCase()}</span>
                        </strong>
                        <small>
                          Score: {m.playerScore} • Entry: ₹{m.entryAmount} •{" "}
                          {new Date(m.timestamp).toLocaleString()}
                        </small>
                      </div>
                      <strong style={{ color: m.virtualReward > 0 ? "#4ade80" : "#9ec5e8" }}>
                        +₹{m.virtualReward}
                      </strong>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Profile & Settings View */}
        {activeTab === "profile" && currentUser && (
          <div className="hub-view">
            <div className="profile-banner">
              <div>
                <strong>@{currentUser.username}</strong> ({currentUser.userId})
                <small style={{ display: "block", color: "#9ec5e8" }}>
                  {currentUser.email} • Rank: {currentBadge?.label || "Lunar Cadet"}
                </small>
                <small style={{ display: "block", color: "#38bdf8" }}>
                  Quick Play: {userStats.quickPlayMatches || 0} ({userStats.quickPlayWins || 0} wins) • Duel Arena:{" "}
                  {userStats.duelMatches || 0} ({userStats.duelWins || 0} wins)
                </small>
              </div>
            </div>

            <form className="cosmic-form" onSubmit={handleSaveProfile}>
              <label className="field-label">
                Username
                <input
                  className="cosmic-input"
                  type="text"
                  pattern="[a-zA-Z0-9_]{3,20}"
                  value={profUsername}
                  onChange={(e) => setProfUsername(e.target.value)}
                  required
                />
              </label>
              <label className="field-label">
                Avatar Glow
                <select
                  className="cosmic-input"
                  value={profColor}
                  onChange={(e) => setProfColor(e.target.value)}
                >
                  <option value="#38bdf8">Nakshatra Cyan</option>
                  <option value="#f59e0b">Solar Saffron</option>
                  <option value="#34d399">Aurora Emerald</option>
                  <option value="#6366f1">Astral Indigo</option>
                  <option value="#fb7185">Nebula Coral</option>
                </select>
              </label>
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={profSound}
                  onChange={(e) => setProfSound(e.target.checked)}
                />
                <span>Enable Cosmic Sound Effects</span>
              </label>
              <button className="continue-btn full-btn" type="submit">
                Save Profile &amp; Settings
              </button>
            </form>

            <form className="cosmic-form" style={{ marginTop: 14 }} onSubmit={handlePasswordChange}>
              <h4>Change Password</h4>
              <label className="field-label">
                Current Password
                <input
                  className="cosmic-input"
                  type="password"
                  value={curPwd}
                  onChange={(e) => setCurPwd(e.target.value)}
                  required
                />
              </label>
              <label className="field-label">
                New Password (min 6 chars)
                <input
                  className="cosmic-input"
                  type="password"
                  minLength={6}
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  required
                />
              </label>
              <button className="mini-btn" type="submit">
                Update Password
              </button>
            </form>

            <p className="form-status">{profileStatus}</p>
            <div style={{ marginTop: 10, display: "flex", justifyContent: "flex-end" }}>
              <button className="mini-btn danger-outline" type="button" onClick={onLogout}>
                Log Out
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
