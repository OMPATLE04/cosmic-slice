import { useState } from "react";
import { adminApiRequest } from "../utils/api";

export default function AdminDashboard({ onBackToGame }) {
  const [adminPin, setAdminPin] = useState("");
  const [authStatus, setAuthStatus] = useState("");
  const [data, setData] = useState(null);
  const [configStatus, setConfigStatus] = useState("");

  // Editable form state
  const [qpWinProb, setQpWinProb] = useState(45);
  const [qpMult, setQpMult] = useState(1.8);
  const [qpDuration, setQpDuration] = useState(45);
  const [qpTarget, setQpTarget] = useState(95);
  const [qpMistakes, setQpMistakes] = useState(2);
  const [duelFeePct, setDuelFeePct] = useState(10);
  const [duelTimeout, setDuelTimeout] = useState(45);
  const [entryOptionsText, setEntryOptionsText] = useState("10, 20, 50, 100, 200, 500");
  const [drLogin, setDrLogin] = useState(50);
  const [drPlay3, setDrPlay3] = useState(30);
  const [drWin2, setDrWin2] = useState(50);
  const [diffSpeed, setDiffSpeed] = useState(1.0);

  function syncFormFromState(res) {
    const cfg = res.config || {};
    const qp = cfg.quickPlay || {};
    const da = cfg.duelArena || {};
    const dr = cfg.dailyRewards || {};
    const diff = cfg.difficulty || {};

    setQpWinProb(qp.winProbabilityPct ?? 45);
    setQpMult(qp.payoutMultiplier ?? 1.8);
    setQpDuration(qp.durationSeconds ?? 45);
    setQpTarget(qp.targetScore ?? 95);
    setQpMistakes(qp.maxMistakes ?? 2);
    setDuelFeePct(da.platformFeePct ?? 10);
    setDuelTimeout(da.matchmakingTimeoutSec ?? 45);
    setEntryOptionsText((qp.entryOptions || [10, 20, 50, 100, 200, 500]).join(", "));
    setDrLogin(dr.dailyLogin ?? 50);
    setDrPlay3(dr.missionPlay3 ?? 30);
    setDrWin2(dr.missionWin2 ?? 50);
    setDiffSpeed(diff.speedScale ?? 1.0);
  }

  async function loadAdminState(pinOverride = adminPin) {
    const res = await adminApiRequest("/api/admin/state", pinOverride);
    setData(res);
    syncFormFromState(res);
  }

  async function handleUnlock(e) {
    e.preventDefault();
    setAuthStatus("Verifying...");
    try {
      await loadAdminState(adminPin.trim());
      setAuthStatus("");
    } catch (err) {
      setAuthStatus(err.message);
    }
  }

  async function handleSaveConfig(e) {
    e.preventDefault();
    setConfigStatus("Saving...");
    const parsedEntries = entryOptionsText
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 5);

    try {
      await adminApiRequest("/api/admin/config", adminPin.trim(), {
        method: "POST",
        body: JSON.stringify({
          quickPlay: {
            winProbabilityPct: Number(qpWinProb),
            payoutMultiplier: Number(qpMult),
            durationSeconds: Number(qpDuration),
            targetScore: Number(qpTarget),
            maxMistakes: Number(qpMistakes),
            entryOptions: parsedEntries
          },
          duelArena: {
            platformFeePct: Number(duelFeePct),
            matchmakingTimeoutSec: Number(duelTimeout),
            durationSeconds: Number(qpDuration),
            targetScore: Number(qpTarget),
            maxMistakes: Number(qpMistakes),
            entryOptions: parsedEntries
          },
          dailyRewards: {
            dailyLogin: Number(drLogin),
            missionPlay3: Number(drPlay3),
            missionWin2: Number(drWin2)
          },
          difficulty: {
            speedScale: Number(diffSpeed)
          }
        })
      });
      await loadAdminState();
      setConfigStatus("Configuration saved and recorded in Audit Logs.");
    } catch (err) {
      setConfigStatus(err.message);
    }
  }

  async function handleToggleUserStatus(userId, nextStatus) {
    try {
      await adminApiRequest(`/api/admin/users/${encodeURIComponent(userId)}/status`, adminPin.trim(), {
        method: "POST",
        body: JSON.stringify({ status: nextStatus })
      });
      await loadAdminState();
    } catch (err) {
      setConfigStatus(err.message);
    }
  }

  const s = data?.stats || {};
  const live = data?.liveDuel || {};
  const totalProfit = Number(s.totalPlatformVirtualProfit || 0);
  const qpNet = Number(s.quickPlayNetProfit || 0);
  const duelFees = Number(s.totalDuelVirtualFees || 0);

  return (
    <div className="admin-page">
      <div className="admin-container">
        <header className="admin-topbar">
          <div className="admin-brand">
            <h1>Nakshatra Cut Admin</h1>
            <p>Virtual gaming platform stats, odds &amp; fee config, user management, and immutable audit logs</p>
          </div>
          <div className="admin-nav-actions">
            <a
              className="admin-btn"
              href="/"
              onClick={(e) => {
                if (onBackToGame) {
                  e.preventDefault();
                  onBackToGame();
                }
              }}
            >
              Back to Nakshatra Cut
            </a>
            {data && (
              <button
                className="admin-btn"
                type="button"
                onClick={() => loadAdminState().catch((err) => setConfigStatus(err.message))}
              >
                Refresh
              </button>
            )}
          </div>
        </header>

        {!data ? (
          <section className="admin-card admin-auth-box">
            <h2>Admin Access</h2>
            <p>
              Enter your Admin PIN to configure platform settings, inspect virtual accounting, and review audit logs.
            </p>
            <form className="admin-input-row" onSubmit={handleUnlock}>
              <input
                type="password"
                placeholder="Admin PIN"
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                required
              />
              <button className="admin-btn primary" type="submit">
                Unlock
              </button>
            </form>
            <div className="admin-status-msg">{authStatus}</div>
          </section>
        ) : (
          <main>
            <div className="admin-notice-bar">
              Strictly Virtual Entertainment Platform — Non-redeemable Virtual Coins only. Administrators cannot
              manipulate individual match outcomes. All configuration changes are permanently logged.
            </div>

            <section className="admin-stats-grid">
              <div className="admin-stat-card">
                <div className="label">Total Users</div>
                <div className="value">{s.totalUsers || 0}</div>
                <div className="sub">{s.activeUsers24h || 0} active (24h)</div>
              </div>
              <div className="admin-stat-card">
                <div className="label">Total Matches</div>
                <div className="value">{s.totalMatches || 0}</div>
                <div className="sub">
                  {live.activeDuels || 0} active duels • {live.queuedPlayers || 0} queued
                </div>
              </div>
              <div className="admin-stat-card">
                <div className="label">Quick Play</div>
                <div className="value">{s.quickPlayTotal || 0}</div>
                <div className="sub">{s.quickPlayWinRate || 0}% system win rate</div>
              </div>
              <div className="admin-stat-card">
                <div className="label">Duel Arena</div>
                <div className="value">{s.duelTotal || 0}</div>
                <div className="sub">{s.duelTies || 0} ties refunded</div>
              </div>
              <div className="admin-stat-card">
                <div className="label">Platform Profit</div>
                <div
                  className="value"
                  style={{ color: totalProfit >= 0 ? "var(--admin-green)" : "var(--admin-red)" }}
                >
                  {totalProfit >= 0 ? "" : "-"}₹{Math.abs(totalProfit).toLocaleString()}
                </div>
                <div className="sub">
                  QP: {qpNet >= 0 ? "" : "-"}₹{Math.abs(qpNet).toLocaleString()} • Duel Fees: ₹
                  {duelFees.toLocaleString()}
                </div>
              </div>
              <div className="admin-stat-card">
                <div className="label">Wallet Issued</div>
                <div className="value">₹{Number(s.totalCoinsIssued || 0).toLocaleString()}</div>
                <div className="sub">₹{Number(s.totalCirculatingCoins || 0).toLocaleString()} circulating</div>
              </div>
              <div className="admin-stat-card">
                <div className="label">Entries Spent</div>
                <div className="value">₹{Number(s.totalCoinsSpent || 0).toLocaleString()}</div>
                <div className="sub">₹{duelFees.toLocaleString()} duel fees</div>
              </div>
              <div className="admin-stat-card">
                <div className="label">Fraud Alerts</div>
                <div className="value">{s.fraudAlertsCount || 0}</div>
                <div className="sub">Anti-cheat log count</div>
              </div>
            </section>

            <section className="admin-grid-2">
              <div className="admin-card">
                <h2 className="admin-section-title">Platform &amp; Game Configuration</h2>
                <form className="admin-form-grid" onSubmit={handleSaveConfig}>
                  <h3 className="admin-group-title">Quick Play (RNG Mode)</h3>
                  <div className="admin-field">
                    <label>Win Probability (%)</label>
                    <input
                      type="number"
                      min={5}
                      max={90}
                      step={1}
                      value={qpWinProb}
                      onChange={(e) => setQpWinProb(e.target.value)}
                      required
                    />
                  </div>
                  <div className="admin-field">
                    <label>Winning Payout Multiplier (x)</label>
                    <input
                      type="number"
                      min={1.1}
                      max={5}
                      step={0.05}
                      value={qpMult}
                      onChange={(e) => setQpMult(e.target.value)}
                      required
                    />
                  </div>
                  <div className="admin-field">
                    <label>Round Duration (seconds)</label>
                    <input
                      type="number"
                      min={20}
                      max={180}
                      value={qpDuration}
                      onChange={(e) => setQpDuration(e.target.value)}
                      required
                    />
                  </div>
                  <div className="admin-field">
                    <label>Benchmark Target Score</label>
                    <input
                      type="number"
                      min={20}
                      max={500}
                      value={qpTarget}
                      onChange={(e) => setQpTarget(e.target.value)}
                      required
                    />
                  </div>
                  <div className="admin-field">
                    <label>Allowed Mistakes (0–5)</label>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      value={qpMistakes}
                      onChange={(e) => setQpMistakes(e.target.value)}
                      required
                    />
                  </div>

                  <h3 className="admin-group-title">Duel Arena &amp; Entry Options</h3>
                  <div className="admin-field">
                    <label>Duel Platform Virtual Fee (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={35}
                      step={0.5}
                      value={duelFeePct}
                      onChange={(e) => setDuelFeePct(e.target.value)}
                      required
                    />
                  </div>
                  <div className="admin-field">
                    <label>Matchmaking Timeout (sec)</label>
                    <input
                      type="number"
                      min={15}
                      max={120}
                      value={duelTimeout}
                      onChange={(e) => setDuelTimeout(e.target.value)}
                      required
                    />
                  </div>
                  <div className="admin-field">
                    <label>Entry Coin Options (comma list)</label>
                    <input
                      type="text"
                      value={entryOptionsText}
                      onChange={(e) => setEntryOptionsText(e.target.value)}
                      required
                    />
                  </div>

                  <h3 className="admin-group-title">Daily Rewards &amp; Difficulty</h3>
                  <div className="admin-field">
                    <label>Daily Login Coins</label>
                    <input
                      type="number"
                      min={5}
                      max={1000}
                      value={drLogin}
                      onChange={(e) => setDrLogin(e.target.value)}
                      required
                    />
                  </div>
                  <div className="admin-field">
                    <label>Play 3 Matches Mission Coins</label>
                    <input
                      type="number"
                      min={5}
                      max={1000}
                      value={drPlay3}
                      onChange={(e) => setDrPlay3(e.target.value)}
                      required
                    />
                  </div>
                  <div className="admin-field">
                    <label>Win 2 Matches Mission Coins</label>
                    <input
                      type="number"
                      min={5}
                      max={1000}
                      value={drWin2}
                      onChange={(e) => setDrWin2(e.target.value)}
                      required
                    />
                  </div>
                  <div className="admin-field">
                    <label>Difficulty Speed Scale (0.75–1.75)</label>
                    <input
                      type="number"
                      min={0.75}
                      max={1.75}
                      step={0.05}
                      value={diffSpeed}
                      onChange={(e) => setDiffSpeed(e.target.value)}
                      required
                    />
                  </div>

                  <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
                    <button className="admin-btn primary" type="submit">
                      Save &amp; Log Configuration
                    </button>
                  </div>
                  <div className="admin-status-msg">{configStatus}</div>
                </form>
              </div>

              <div className="admin-card">
                <h2 className="admin-section-title">Audit &amp; Fraud Detection Log</h2>
                <div className="admin-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Category</th>
                        <th>Action</th>
                        <th>Actor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.auditLogs || []).length === 0 ? (
                        <tr>
                          <td colSpan={4} style={{ color: "var(--admin-muted)" }}>
                            No audit or fraud logs yet.
                          </td>
                        </tr>
                      ) : (
                        data.auditLogs.slice(0, 40).map((ev) => (
                          <tr key={ev.auditId}>
                            <td>{new Date(ev.createdAt).toLocaleString()}</td>
                            <td>
                              <span className={`badge ${ev.category}`}>{ev.category}</span>
                            </td>
                            <td>{ev.action}</td>
                            <td>
                              <code>{ev.actorUserId}</code>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            <section className="admin-card">
              <h2 className="admin-section-title">Registered Users &amp; Virtual Wallets</h2>
              <div className="admin-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>User ID</th>
                      <th>Username</th>
                      <th>Email</th>
                      <th>Coins</th>
                      <th>Matches / Wins</th>
                      <th>Best Score</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.users || []).length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ color: "var(--admin-muted)" }}>
                          No registered players yet.
                        </td>
                      </tr>
                    ) : (
                      data.users.map((u) => {
                        const nextStatus = u.status === "suspended" ? "active" : "suspended";
                        return (
                          <tr key={u.userId}>
                            <td>
                              <code>{u.userId}</code>
                            </td>
                            <td>
                              <strong>{u.username}</strong>
                            </td>
                            <td style={{ color: "var(--admin-muted)" }}>{u.email}</td>
                            <td>
                              <strong>{Number(u.wallet?.balance || 0).toLocaleString()}</strong>
                            </td>
                            <td>
                              {Number(u.stats?.totalMatches || 0)} / {Number(u.stats?.wins || 0)}
                            </td>
                            <td>{Number(u.stats?.highestScore || 0)}</td>
                            <td>
                              <span className={`badge ${u.status}`}>{String(u.status).toUpperCase()}</span>
                            </td>
                            <td>
                              <button
                                className={`admin-btn small ${u.status === "suspended" ? "primary" : "danger"}`}
                                type="button"
                                onClick={() => handleToggleUserStatus(u.userId, nextStatus)}
                              >
                                {u.status === "suspended" ? "Activate" : "Suspend"}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="admin-card">
              <h2 className="admin-section-title">Recent Verified Matches</h2>
              <div className="admin-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Match ID</th>
                      <th>Mode</th>
                      <th>Player</th>
                      <th>Opponent</th>
                      <th>Entry</th>
                      <th>Score</th>
                      <th>Outcome</th>
                      <th>Virtual Reward</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.recentMatches || []).length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ color: "var(--admin-muted)" }}>
                          No completed matches yet.
                        </td>
                      </tr>
                    ) : (
                      data.recentMatches.map((m) => (
                        <tr key={m.historyId || m.matchId}>
                          <td title={m.matchId}>
                            <code>{m.matchId ? `${m.matchId.slice(0, 8)}…` : "-"}</code>
                          </td>
                          <td>{m.mode === "duel_arena" ? "DUEL ARENA" : "QUICK PLAY"}</td>
                          <td>{m.username}</td>
                          <td>{m.opponentUsername || "System RNG"}</td>
                          <td>{Number(m.entryAmount || 0)}</td>
                          <td>{Number(m.playerScore || 0)}</td>
                          <td>
                            <span className={`badge ${m.outcome}`}>{String(m.outcome).toUpperCase()}</span>
                          </td>
                          <td>
                            <strong>₹{Number(m.virtualReward || 0)}</strong>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </main>
        )}
      </div>
    </div>
  );
}
