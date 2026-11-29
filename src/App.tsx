import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Edit3,
  MapPin,
  Menu,
  Plus,
  Search,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import {
  deleteMatch,
  getDataMode,
  getMatches,
  saveMatch,
  type MatchDraft,
  type MatchRecord,
  type MatchStatus,
} from "./matchService";
import "./App.css";

const currentYear = new Date().getFullYear();
const today = (() => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
})();
const monthLabels = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

type Outcome = "win" | "draw" | "loss";

function outcomeOf(match: MatchRecord): Outcome | null {
  if (match.status !== "played" || match.teamScore === null || match.opponentScore === null)
    return null;
  if (match.teamScore > match.opponentScore) return "win";
  if (match.teamScore < match.opponentScore) return "loss";
  return "draw";
}

function formatDate(
  date: string,
  options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" }
) {
  return new Intl.DateTimeFormat("en-US", options).format(new Date(`${date}T00:00:00`));
}

function getVenueDetails(venue: string): { name: string; url?: string } {
  const match = venue.match(/^(.*?)\s*\((https?:\/\/[^)]+)\)\s*$/i);
  if (!match) return { name: venue };

  const name = match[1].trim();
  if (!name) return { name: venue };

  try {
    const url = new URL(match[2].trim());
    return url.protocol === "http:" || url.protocol === "https:"
      ? { name, url: url.href }
      : { name: venue };
  } catch {
    return { name: venue };
  }
}

function emptyStats() {
  return {
    matches: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goals: 0,
    assists: 0,
    minutes: 0,
  };
}

function App() {
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [year, setYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MatchRecord | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<MatchRecord | null>(null);
  const [formStatus, setFormStatus] = useState<MatchStatus>("scheduled");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("overview");

  const loadMatches = async () => {
    setLoading(true);
    setError("");
    try {
      setMatches(await getMatches());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load match data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void getMatches()
      .then((loadedMatches) => {
        if (active) setMatches(loadedMatches);
      })
      .catch((loadError: unknown) => {
        if (active)
          setError(loadError instanceof Error ? loadError.message : "Unable to load match data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [mobileMenuOpen]);

  const yearMatches = useMemo(
    () => matches.filter((match) => new Date(`${match.date}T00:00:00`).getFullYear() === year),
    [matches, year]
  );
  const playedMatches = useMemo(
    () => yearMatches.filter((match) => match.status === "played"),
    [yearMatches]
  );
  const stats = useMemo(() => {
    const result = emptyStats();
    for (const match of playedMatches) {
      result.matches += 1;
      result.goals += match.goals;
      result.assists += match.assists;
      result.minutes += match.minutes;
      const outcome = outcomeOf(match);
      if (outcome === "win") result.wins += 1;
      if (outcome === "draw") result.draws += 1;
      if (outcome === "loss") result.losses += 1;
    }
    return result;
  }, [playedMatches]);

  const monthlyStats = useMemo(
    () =>
      monthLabels.map((_, month) => {
        const games = playedMatches.filter(
          (match) => new Date(`${match.date}T00:00:00`).getMonth() === month
        );
        return games.reduce((monthly, match) => {
          monthly.matches += 1;
          monthly.goals += match.goals;
          monthly.assists += match.assists;
          const outcome = outcomeOf(match);
          if (outcome === "win") monthly.wins += 1;
          if (outcome === "draw") monthly.draws += 1;
          if (outcome === "loss") monthly.losses += 1;
          return monthly;
        }, emptyStats());
      }),
    [playedMatches]
  );
  const maxMonthlyGoals = Math.max(1, ...monthlyStats.map((month) => month.goals));
  const monthStats = selectedMonth === null ? null : monthlyStats[selectedMonth];
  const visibleMatches = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("en-US");
    return yearMatches
      .filter(
        (match) =>
          selectedMonth === null || new Date(`${match.date}T00:00:00`).getMonth() === selectedMonth
      )
      .filter(
        (match) =>
          !term ||
          `${match.opponent} ${match.venue} ${match.competition} ${formatDate(match.date)}`
            .toLocaleLowerCase("en-US")
            .includes(term)
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
  }, [query, selectedMonth, yearMatches]);

  const years = Array.from(
    new Set([
      currentYear,
      ...matches.map((match) => new Date(`${match.date}T00:00:00`).getFullYear()),
    ])
  ).sort((a, b) => b - a);
  const todayMatches = useMemo(
    () => matches.filter((match) => match.date === today).sort((a, b) => a.time.localeCompare(b.time)),
    [matches]
  );

  const openNewMatch = () => {
    setEditing(null);
    setFormStatus("scheduled");
    setModalOpen(true);
  };

  const openEditMatch = (match: MatchRecord) => {
    setEditing(match);
    setFormStatus(match.status);
    setModalOpen(true);
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const readNumber = (field: string, fallback = 0) => {
      const value = String(formData.get(field) ?? "").trim();
      return value === "" ? fallback : Number(value);
    };
    const teamScore = formData.get("teamScore");
    const opponentScore = formData.get("opponentScore");
    const submittedVenue = getVenueDetails(String(formData.get("venue") ?? "").trim());
    const venueUrl = submittedVenue.url ?? String(formData.get("venueUrl") ?? "");
    const draft: MatchDraft = {
      opponent: String(formData.get("opponent") ?? "").trim(),
      competition: String(formData.get("competition") ?? "").trim(),
      date: String(formData.get("date") ?? ""),
      time: String(formData.get("time") ?? ""),
      venue:
        venueUrl && submittedVenue.name
          ? `${submittedVenue.name} (${venueUrl})`
          : submittedVenue.name,
      status: formStatus,
      teamScore: formStatus === "played" ? Number(teamScore) : null,
      opponentScore: formStatus === "played" ? Number(opponentScore) : null,
      goals: readNumber("goals"),
      assists: readNumber("assists"),
      minutes: readNumber("minutes"),
    };

    if (
      formStatus === "played" &&
      (teamScore === "" || opponentScore === "" || teamScore === null || opponentScore === null)
    ) {
      setError("Please enter both team scores for a played match.");
      return;
    }
    if (
      [draft.goals, draft.assists, draft.minutes, draft.teamScore, draft.opponentScore].some(
        (value) => value !== null && (!Number.isInteger(value) || value < 0)
      )
    ) {
      setError("Stats and scores must be non-negative integers.");
      return;
    }
    if (editing && !editing.id) {
      setError(
        "This match has no ID and cannot be updated. Add an ID to the API record before editing it."
      );
      return;
    }

    setSaving(true);
    setError("");
    try {
      const saved = await saveMatch(draft, editing?.id);
      setMatches((previous) =>
        editing
          ? previous.map((match) => (match.id === editing.id ? saved : match))
          : [...previous, saved]
      );
      setModalOpen(false);
      setEditing(null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save the match.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (match: MatchRecord) => {
    if (!match.id || !window.confirm(`Delete the match against ${match.opponent}?`)) return;
    setError("");
    try {
      await deleteMatch(match.id);
      setMatches((previous) => previous.filter((item) => item.id !== match.id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete the match.");
    }
  };

  const winRate = stats.matches ? Math.round((stats.wins / stats.matches) * 100) : 0;
  const editingVenue = getVenueDetails(editing?.venue ?? "");
  const selectedMatchVenue = selectedMatch ? getVenueDetails(selectedMatch.venue) : null;
  const selectedMatchOutcome = selectedMatch ? outcomeOf(selectedMatch) : null;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenuOpen ? "sidebar-open" : ""}`}>
        <a
          className="brand"
          href="#overview"
          onClick={() => {
            setActiveSection("overview");
            setMobileMenuOpen(false);
          }}
        >
          <span className="brand-mark">
            <Activity size={21} strokeWidth={2.6} />
          </span>
          <span className="brand-copy">
            <strong>
              my<span>pitch</span>
            </strong>
            <small>PLAYER JOURNAL</small>
          </span>
        </a>

        <div className="nav-caption">YOUR SPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <a
            className={`nav-link ${activeSection === "overview" ? "active" : ""}`}
            href="#overview"
            onClick={() => {
              setActiveSection("overview");
              setMobileMenuOpen(false);
            }}
          >
            <Activity size={18} /> Overview
          </a>
          <a
            className={`nav-link ${activeSection === "matches" ? "active" : ""}`}
            href="#matches"
            onClick={() => {
              setActiveSection("matches");
              setMobileMenuOpen(false);
            }}
          >
            <CalendarDays size={18} /> Fixtures
          </a>
          <a
            className={`nav-link ${activeSection === "performance" ? "active" : ""}`}
            href="#performance"
            onClick={() => {
              setActiveSection("performance");
              setMobileMenuOpen(false);
            }}
          >
            <Trophy size={18} /> Statistics
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="season-card">
            <div className="season-icon">
              <Shield size={18} />
            </div>
            <div>
              <span>SEASON</span>
              <strong>{year} season</strong>
            </div>
            <ChevronDown size={15} />
          </div>
          <div className="player-profile">
            <div className="profile-avatar">TT</div>
            <div className="profile-copy">
              <strong>Thanh Tuấn</strong>
              <span>Player profile</span>
            </div>
            <button
              type="button"
              className="icon-button profile-menu"
              aria-label="Profile information"
            >
              <Menu size={17} />
            </button>
          </div>
        </div>
      </aside>

      <button
        type="button"
        className={`sidebar-backdrop ${mobileMenuOpen ? "sidebar-backdrop-visible" : ""}`}
        aria-label="Close menu"
        tabIndex={mobileMenuOpen ? 0 : -1}
        onClick={() => setMobileMenuOpen(false)}
      />

      <main className="main-area" id="overview">
        <header className="topbar">
          <button
            type="button"
            className="icon-button mobile-menu-button"
            aria-label="Open menu"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            <Menu size={20} />
          </button>
          <div className="breadcrumbs">
            <span>Your space</span>
            <span className="crumb-slash">/</span>
            <strong>Overview</strong>
          </div>
          <div className="topbar-actions">
            <label className="year-select-wrap">
              <span className="sr-only">Choose year</span>
              <CalendarDays size={16} />
              <select
                value={year}
                onChange={(event) => {
                  setYear(Number(event.target.value));
                  setSelectedMonth(null);
                }}
              >
                {years.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
            <button
              type="button"
              className="button button-primary top-add add-match-button"
              disabled
              onClick={openNewMatch}
            >
              <Plus size={17} /> Add match
            </button>
          </div>
        </header>

        <div className="content-wrap">
          {getDataMode() === "local" && (
            <div className="connection-banner">
              <span className="connection-dot" />
              Preview mode — your data is stored in this browser.
              <span>
                Add <code>VITE_MOCKAPI_URL</code> to sync with MockAPI.
              </span>
            </div>
          )}
          {error && (
            <div className="error-banner" role="alert">
              <CircleHelp size={18} />
              <span>{error}</span>
              <button type="button" className="text-button" onClick={() => void loadMatches()}>
                Retry
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Close notification"
                onClick={() => setError("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {!loading && todayMatches.length > 0 && (
            <section className="matchday-banner" aria-labelledby="matchday-heading">
              <div className="matchday-intro">
                <div className="matchday-label">
                  <span className="matchday-indicator" />
                  TODAY&apos;S MATCHDAY
                </div>
                <h2 id="matchday-heading">Matchday is here.</h2>
                <p>
                  {todayMatches.length} {todayMatches.length === 1 ? "fixture" : "fixtures"} on the
                  calendar today.
                </p>
              </div>
              <div className="matchday-fixtures">
                {todayMatches.map((match) => {
                  const venue = getVenueDetails(match.venue);
                  const result =
                    match.status === "played" &&
                    match.teamScore !== null &&
                    match.opponentScore !== null
                      ? `${match.teamScore} - ${match.opponentScore} · Played`
                      : match.time;
                  return (
                    <article className="matchday-fixture" key={match.id}>
                      <div className="matchday-fixture-icon">
                        <Swords size={17} />
                      </div>
                      <div className="matchday-fixture-copy">
                        <strong>{match.opponent}</strong>
                        <span>{match.competition || "Friendly"}</span>
                      </div>
                      <div className="matchday-fixture-details">
                        <span>
                          <Clock3 size={14} /> {result}
                        </span>
                        <span>
                          <MapPin size={14} /> {venue.name || "Venue not set"}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="matchday-details-button"
                        aria-label={`View details for the match against ${match.opponent}`}
                        onClick={() => setSelectedMatch(match)}
                      >
                        <ArrowUpRight size={17} />
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          <section className="welcome-row">
            <div>
              <div className="eyebrow">
                <span className="eyebrow-line" /> SEASON {year}
              </div>
              <h1>
                Your <em>journey.</em>
              </h1>
              <p className="welcome-subtitle">
                Every match is a milestone. Look back at your performance this season.
              </p>
            </div>
            <div className="welcome-note">
              <Sparkles size={16} />
              <span>
                Stats update
                <br />
                <strong>after every match</strong>
              </span>
            </div>
          </section>

          <section className="metrics-grid" aria-label="Yearly statistics">
            <article className="metric-card metric-primary">
              <div className="metric-top">
                <span>MATCHES PLAYED</span>
                <span className="metric-icon">
                  <Swords size={17} />
                </span>
              </div>
              <div className="metric-value">
                {loading ? "—" : stats.matches}
                <span className="metric-unit">matches</span>
              </div>
              <div className="metric-foot">
                <span className="metric-dot" /> In {year}
              </div>
            </article>
            <article className="metric-card">
              <div className="metric-top">
                <span>GOALS</span>
                <span className="metric-icon mint">
                  <span className="metric-emoji" aria-hidden="true">
                    ⚽
                  </span>
                </span>
              </div>
              <div className="metric-value">
                {loading ? "—" : stats.goals}
                <span className="metric-unit">goals</span>
              </div>
              <div className="metric-foot">
                <span className="metric-highlight">
                  Average {stats.matches ? (stats.goals / stats.matches).toFixed(1) : "0.0"}
                </span>{" "}
                goals / match
              </div>
            </article>
            <article className="metric-card">
              <div className="metric-top">
                <span>ASSISTS</span>
                <span className="metric-icon orange">
                  <span className="metric-emoji" aria-hidden="true">
                    🎯
                  </span>
                </span>
              </div>
              <div className="metric-value">
                {loading ? "—" : stats.assists}
                <span className="metric-unit">assists</span>
              </div>
              <div className="metric-foot">
                <span className="metric-highlight">{stats.assists + stats.goals}</span> goal
                contributions
              </div>
            </article>
            <article className="metric-card">
              <div className="metric-top">
                <span>MINUTES PLAYED</span>
                <span className="metric-icon blue">
                  <Clock3 size={17} />
                </span>
              </div>
              <div className="metric-value">
                {loading ? "—" : stats.minutes.toLocaleString("en-US")}
                <span className="metric-unit">minutes</span>
              </div>
              <div className="metric-foot">
                <span className="metric-highlight">
                  {stats.matches ? Math.round(stats.minutes / stats.matches) : 0}
                </span>{" "}
                minutes / match
              </div>
            </article>
          </section>

          <section className="dashboard-grid" id="performance">
            <article className="panel performance-panel">
              <div className="panel-heading">
                <div>
                  <div className="section-kicker">YOUR PERFORMANCE</div>
                  <h2>Season rhythm</h2>
                </div>
                <button
                  type="button"
                  className={`select-pill ${selectedMonth === null ? "selected" : ""}`}
                  onClick={() => setSelectedMonth(null)}
                >
                  Full year <ChevronDown size={14} />
                </button>
              </div>
              <div className="chart-summary">
                <div>
                  <strong>{monthStats ? monthStats.goals : stats.goals}</strong>
                  <span>GOALS</span>
                </div>
                <div className="summary-separator" />
                <div>
                  <strong>{monthStats ? monthStats.matches : stats.matches}</strong>
                  <span>MATCHES PLAYED</span>
                </div>
                <div className="chart-legend">
                  <span /> Goals
                </div>
              </div>
              <div className="bar-chart" role="group" aria-label="Goals by month">
                {monthlyStats.map((month, index) => {
                  const height = month.goals
                    ? Math.max(12, (month.goals / maxMonthlyGoals) * 100)
                    : 4;
                  return (
                    <button
                      type="button"
                      key={monthLabels[index]}
                      className={`chart-column ${selectedMonth === index ? "chart-selected" : ""}`}
                      onClick={() => setSelectedMonth(selectedMonth === index ? null : index)}
                      aria-label={`${monthNames[index]}: ${month.goals} goals, ${month.matches} matches`}
                      aria-pressed={selectedMonth === index}
                    >
                      <span className="bar-count">{month.goals || ""}</span>
                      <span className={`bar-track ${month.goals ? "" : "bar-empty"}`}>
                        <span className="bar-fill" style={{ height: `${height}%` }} />
                      </span>
                      <span className="bar-label">{monthLabels[index]}</span>
                    </button>
                  );
                })}
              </div>
              <div className="chart-footnote">
                <span>
                  <span className="footnote-dot" /> Months with matches are recorded automatically
                </span>
                <span>{year}</span>
              </div>
            </article>

            <article className="panel record-panel">
              <div className="panel-heading">
                <div>
                  <div className="section-kicker">TEAM RESULTS</div>
                  <h2>Record</h2>
                </div>
                <span className="record-year">{year}</span>
              </div>
              <div className="record-score">
                <div className="win-stat">
                  <strong>{loading ? "—" : stats.wins}</strong>
                  <span>Wins</span>
                </div>
                <div className="record-divider" />
                <div className="draw-stat">
                  <strong>{loading ? "—" : stats.draws}</strong>
                  <span>Draws</span>
                </div>
                <div className="record-divider" />
                <div className="loss-stat">
                  <strong>{loading ? "—" : stats.losses}</strong>
                  <span>Losses</span>
                </div>
              </div>
              <div className="winrate-box">
                <div className="winrate-label">
                  <span>WIN RATE</span>
                  <strong>{winRate}%</strong>
                </div>
                <div className="winrate-track">
                  <span style={{ width: `${winRate}%` }} />
                </div>
              </div>
              <div className="record-message">
                <div className="record-message-icon">
                  <Trophy size={17} />
                </div>
                <span>
                  {stats.matches ? (
                    <>
                      You appeared in <strong>{stats.matches} matches</strong> this season.
                    </>
                  ) : (
                    <>Start by recording your first match.</>
                  )}
                </span>
              </div>
            </article>
          </section>

          <section className="matches-section" id="matches">
            <div className="matches-heading">
              <div>
                <div className="section-kicker">MATCH JOURNAL</div>
                <h2>
                  Fixtures & results <span className="match-count">{visibleMatches.length}</span>
                </h2>
              </div>
              <div className="match-tools">
                <label className="search-field">
                  <Search size={16} />
                  <span className="sr-only">Search matches</span>
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search opponent, venue, or date..."
                  />
                </label>
                <button
                  type="button"
                  className="button button-secondary add-match-button"
                  disabled
                  onClick={openNewMatch}
                >
                  <Plus size={16} /> Add match
                </button>
              </div>
            </div>
            <div className="table-card">
              {loading ? (
                <div className="empty-state">
                  <span className="loading-spinner" /> Loading matches...
                </div>
              ) : visibleMatches.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">
                    <CalendarDays size={22} />
                  </div>
                  <strong>
                    {query || selectedMonth !== null ? "No matches found" : "No matches yet"}
                  </strong>
                  <span>
                    {query || selectedMonth !== null
                      ? "Try another keyword or view the full year."
                      : "Add a fixture to start tracking your journey."}
                  </span>
                  {!query && selectedMonth === null && (
                    <button
                      type="button"
                      className="button button-primary add-match-button"
                      disabled
                      onClick={openNewMatch}
                    >
                      <Plus size={16} /> Add your first match
                    </button>
                  )}
                </div>
              ) : (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>DATE & TIME</th>
                        <th>OPPONENT</th>
                        <th>VENUE / COMPETITION</th>
                        <th>RESULT</th>
                        <th>PERSONAL STATS</th>
                        <th>STATUS</th>
                        <th>
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleMatches.map((match) => {
                        const outcome = outcomeOf(match);
                        const venue = getVenueDetails(match.venue);
                        const opponentInitial = match.opponent
                          .trim()
                          .charAt(0)
                          .toLocaleUpperCase("en-US");
                        return (
                          <tr
                            key={match.id}
                            className="match-row"
                            tabIndex={0}
                            onClick={() => setSelectedMatch(match)}
                            onKeyDown={(event) => {
                              if (event.target !== event.currentTarget) return;
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                setSelectedMatch(match);
                              }
                            }}
                          >
                            <td>
                              <div className="date-cell">
                                <strong>{formatDate(match.date)}</strong>
                                <span>{match.time}</span>
                              </div>
                            </td>
                            <td>
                              <div className="opponent-cell">
                                <span
                                  className={`opponent-badge ${
                                    match.status === "scheduled"
                                      ? "opponent-badge-logo"
                                      : opponentInitial === "B"
                                        ? "opponent-badge-blue"
                                        : opponentInitial === "R"
                                          ? "opponent-badge-red"
                                          : ""
                                  }`}
                                >
                                  {match.status === "scheduled" ? (
                                    <img src="/scheduled-logo.png" alt="" />
                                  ) : (
                                    opponentInitial
                                  )}
                                </span>
                                <div>
                                  <strong>{match.opponent}</strong>
                                  <span>{match.competition || "Friendly"}</span>
                                </div>
                              </div>
                            </td>
                            <td>
                              <div className="venue-cell">
                                <MapPin size={14} />
                                <span>
                                  {!venue.name ? (
                                    "Not set"
                                  ) : venue.url ? (
                                    <a
                                      href={venue.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(event) => event.stopPropagation()}
                                    >
                                      {venue.name}
                                    </a>
                                  ) : (
                                    venue.name
                                  )}
                                </span>
                              </div>
                            </td>
                            <td>
                              {match.status === "played" ? (
                                <div className="score-cell">
                                  <strong className="team-score">{match.teamScore}</strong>
                                  <span className="score-separator">-</span>
                                  <span className="opponent-score">{match.opponentScore}</span>
                                  <span className={`outcome-text ${outcome}`}>
                                    {outcome === "win"
                                      ? "Win"
                                      : outcome === "draw"
                                        ? "Draw"
                                        : "Loss"}
                                  </span>
                                </div>
                              ) : (
                                <span className="score-pending">—</span>
                              )}
                            </td>
                            <td>
                              <div className="personal-stats">
                                <span>
                                  <span className="stats-emoji" aria-hidden="true">
                                    ⚽
                                  </span>{" "}
                                  {match.goals}
                                </span>
                                <span>
                                  <span className="stats-emoji" aria-hidden="true">
                                    🎯
                                  </span>{" "}
                                  {match.assists}
                                </span>
                                <span>
                                  <Clock3 size={13} /> {match.minutes}&apos;
                                </span>
                              </div>
                            </td>
                            <td>
                              <span className={`status-badge ${match.status}`}>
                                {match.status === "played" ? (
                                  <>
                                    <Check size={12} /> Played
                                  </>
                                ) : (
                                  <>
                                    <span className="status-dot" /> Scheduled
                                  </>
                                )}
                              </span>
                            </td>
                            <td>
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="icon-button"
                                  disabled
                                  aria-label={`Edit match against ${match.opponent}`}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openEditMatch(match);
                                  }}
                                >
                                  <Edit3 size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-button delete-action"
                                  disabled
                                  aria-label={`Delete match against ${match.opponent}`}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    void handleDelete(match);
                                  }}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
          <footer className="page-footer">
            <span className="footer-brand">
              MY PITCH <span className="footer-separator">/</span> THE STORY IS YOURS
            </span>
            <span className="footer-copyright">© {currentYear} @huynhducthanhtuan</span>
          </footer>
        </div>
      </main>

      {selectedMatch && selectedMatchVenue && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedMatch(null);
          }}
        >
          <section
            className="match-modal detail-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Match details"
            onKeyDown={(event) => {
              if (event.key === "Escape") setSelectedMatch(null);
            }}
          >
            <div className="modal-heading">
              <div>
                <div className="section-kicker">MATCH DETAILS</div>
              </div>
              <div className="detail-heading-actions">
                <span className={`status-badge ${selectedMatch.status}`}>
                  {selectedMatch.status === "played" ? "Played" : "Scheduled"}
                </span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Close match details"
                  onClick={() => setSelectedMatch(null)}
                >
                  <X size={19} />
                </button>
              </div>
            </div>

            <div className="detail-info-grid">
              <div className="detail-info-item">
                <span>DATE</span>
                <strong>
                  {formatDate(selectedMatch.date, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </strong>
              </div>
              <div className="detail-info-item">
                <span>KICKOFF</span>
                <strong>{selectedMatch.time}</strong>
              </div>
              <div className="detail-info-item">
                <span>VENUE</span>
                <strong>
                  {!selectedMatchVenue.name ? (
                    "Not set"
                  ) : selectedMatchVenue.url ? (
                    <a href={selectedMatchVenue.url} target="_blank" rel="noopener noreferrer">
                      {selectedMatchVenue.name}
                    </a>
                  ) : (
                    selectedMatchVenue.name
                  )}
                </strong>
              </div>
              <div className="detail-info-item">
                <span>COMPETITION</span>
                <strong>{selectedMatch.competition || "Friendly"}</strong>
              </div>
            </div>

            {selectedMatch.status === "played" && (
              <>
                <div className="detail-result-panel">
                  <div className="detail-result-heading">
                    <span>FINAL SCORE</span>
                    <span className={`outcome-text ${selectedMatchOutcome ?? ""}`}>
                      {selectedMatchOutcome === "win"
                        ? "Win"
                        : selectedMatchOutcome === "draw"
                          ? "Draw"
                          : "Loss"}
                    </span>
                  </div>
                  <div className="detail-score-row">
                    <span>My team</span>
                    <strong className="team-score">{selectedMatch.teamScore}</strong>
                    <span className="score-separator">-</span>
                    <span className="opponent-score">{selectedMatch.opponentScore}</span>
                    <span>Opponent team</span>
                  </div>
                </div>

                <div className="detail-stats-grid">
                  <div>
                    <span>⚽ Goals</span>
                    <strong>{selectedMatch.goals}</strong>
                  </div>
                  <div>
                    <span>🎯 Assists</span>
                    <strong>{selectedMatch.assists}</strong>
                  </div>
                  <div>
                    <span>
                      <Clock3 size={15} /> Minutes played
                    </span>
                    <strong>{selectedMatch.minutes}</strong>
                  </div>
                </div>
              </>
            )}

            <div className="detail-modal-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setSelectedMatch(null)}
              >
                Close
              </button>
              <button type="button" className="button button-primary" disabled>
                <Edit3 size={15} /> Edit match
              </button>
            </div>
          </section>
        </div>
      )}

      {modalOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModalOpen(false);
          }}
        >
          <section
            className="match-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <div className="modal-heading">
              <div>
                <div className="section-kicker">
                  {editing ? "UPDATE MATCH" : "CAPTURE A MILESTONE"}
                </div>
                <h2 id="modal-title">{editing ? "Edit match" : "Add match"}</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close"
                onClick={() => setModalOpen(false)}
              >
                <X size={19} />
              </button>
            </div>
            <form key={editing?.id ?? "new-match"} onSubmit={(event) => void handleSave(event)}>
              <div className="form-grid">
                <label className="form-field form-full">
                  <span>
                    Opponent <b>*</b>
                  </span>
                  <input
                    name="opponent"
                    required
                    placeholder="e.g. FC Riverside"
                    defaultValue={editing?.opponent ?? ""}
                    autoFocus
                  />
                </label>
                <label className="form-field">
                  <span>
                    Match date <b>*</b>
                  </span>
                  <input name="date" type="date" required defaultValue={editing?.date ?? today} />
                </label>
                <label className="form-field">
                  <span>
                    Kickoff time <b>*</b>
                  </span>
                  <input name="time" type="time" required defaultValue={editing?.time ?? "18:00"} />
                </label>
                <label className="form-field">
                  <span>Venue</span>
                  <input name="venue" placeholder="Venue name" defaultValue={editingVenue.name} />
                  <input type="hidden" name="venueUrl" value={editingVenue.url ?? ""} readOnly />
                </label>
                <label className="form-field">
                  <span>Competition</span>
                  <input
                    name="competition"
                    placeholder="e.g. Local League"
                    defaultValue={editing?.competition ?? ""}
                  />
                </label>
              </div>
              <div className="status-choice">
                <span>Match status</span>
                <div role="group" aria-label="Match status">
                  <button
                    type="button"
                    className={formStatus === "scheduled" ? "choice-active" : ""}
                    onClick={() => setFormStatus("scheduled")}
                  >
                    <CalendarDays size={14} /> Scheduled
                  </button>
                  <button
                    type="button"
                    className={formStatus === "played" ? "choice-active" : ""}
                    onClick={() => setFormStatus("played")}
                  >
                    <Check size={14} /> Played
                  </button>
                </div>
              </div>
              {formStatus === "played" && (
                <div className="result-fields">
                  <div className="result-fields-title">
                    <span>MATCH SCORE</span>
                    <span>
                      Your team <ArrowUpRight size={13} /> Opponent
                    </span>
                  </div>
                  <div className="score-inputs">
                    <input
                      name="teamScore"
                      type="number"
                      min="0"
                      step="1"
                      required
                      aria-label="Your team score"
                      placeholder="0"
                      defaultValue={editing?.teamScore ?? ""}
                    />
                    <span>—</span>
                    <input
                      name="opponentScore"
                      type="number"
                      min="0"
                      step="1"
                      required
                      aria-label="Opponent score"
                      placeholder="0"
                      defaultValue={editing?.opponentScore ?? ""}
                    />
                  </div>
                  <div className="form-grid personal-inputs">
                    <label className="form-field">
                      <span>Goals</span>
                      <input
                        name="goals"
                        type="number"
                        min="0"
                        step="1"
                        defaultValue={editing?.goals ?? 0}
                      />
                    </label>
                    <label className="form-field">
                      <span>Assists</span>
                      <input
                        name="assists"
                        type="number"
                        min="0"
                        step="1"
                        defaultValue={editing?.assists ?? 0}
                      />
                    </label>
                    <label className="form-field form-full">
                      <span>Minutes played</span>
                      <input
                        name="minutes"
                        type="number"
                        min="0"
                        max="180"
                        step="1"
                        defaultValue={editing?.minutes ?? 0}
                      />
                    </label>
                  </div>
                </div>
              )}
              {formStatus === "scheduled" && (
                <div className="scheduled-hint">
                  <Clock3 size={15} /> After the match, choose “Played” to update the score and
                  personal stats.
                </div>
              )}
              <div className="modal-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="button button-primary" disabled={saving}>
                  {saving ? (
                    <>
                      <span className="button-spinner" /> Saving...
                    </>
                  ) : (
                    <>
                      <Check size={16} /> {editing ? "Save changes" : "Save match"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default App;
