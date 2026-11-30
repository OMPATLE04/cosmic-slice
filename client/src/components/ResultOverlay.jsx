import { sharedAudio } from "../utils/audio";

export default function ResultOverlay({
  resultData,
  lastPlayedMode,
  walletBalance,
  onPrimaryAction,
  onOpenHub,
  onGoHome
}) {
  if (!resultData) return null;

  const {
    badgeText,
    badgeWon,
    title,
    subtitle,
    scoreBoxLabel,
    midBoxLabel,
    scoreValue,
    midValue,
    rewardValue,
    matchIdShort,
    metaDetailLabel,
    metaDetailValue,
    primaryLabel,
    primaryAction
  } = resultData;

  return (
    <section className="overlay gameover-overlay" id="gameoverOverlay">
      <div className="gameover-card">
        <span className={`outcome-badge ${badgeWon ? "won" : ""}`}>{badgeText}</span>
        <h2 className="lost-title">{title}</h2>
        <p className="lost-subtitle">{subtitle}</p>

        <div className="stats-row">
          <div className="stat-box">
            <span className="stat-label">{scoreBoxLabel}</span>
            <span className="stat-num">{scoreValue}</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-box">
            <span className="stat-label">{midBoxLabel}</span>
            <span className="stat-num">{midValue}</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-box">
            <span className="stat-label">REWARD</span>
            <span className="stat-num reward-highlight">{rewardValue}</span>
          </div>
        </div>

        <div className="meta-card">
          <div className="meta-row">
            <span>Match ID</span>
            <code>{matchIdShort}</code>
          </div>
          <div className="meta-row">
            <span>{metaDetailLabel}</span>
            <strong>{metaDetailValue}</strong>
          </div>
          <div className="meta-row">
            <span>Wallet Balance</span>
            <strong>₹{Number(walletBalance || 0).toLocaleString()}</strong>
          </div>
        </div>

        <div className="gameover-actions">
          <button
            className="continue-btn"
            type="button"
            onClick={() => {
              sharedAudio.playClick();
              onPrimaryAction(primaryAction, lastPlayedMode);
            }}
          >
            {primaryLabel || "Play Again"}
          </button>
          <div className="gameover-secondary-row">
            <button
              className="mini-btn secondary-action"
              type="button"
              onClick={() => onOpenHub("dashboard")}
            >
              Modes
            </button>
            <button
              className="mini-btn secondary-action"
              type="button"
              onClick={() => onOpenHub("history")}
            >
              History
            </button>
            <button className="mini-btn secondary-action" type="button" onClick={onGoHome}>
              Home
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
