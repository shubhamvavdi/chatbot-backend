import React, { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { Trophy, Loader2, ChevronRight } from "lucide-react";

const SOCKET_URL = "http://localhost:5000";

export default function App() {
  const [socket, setSocket] = useState(null);

  const [matches, setMatches] = useState([]);
  const [selectedMatch, setSelectedMatch] = useState(null);

  const [liveData, setLiveData] = useState(null);
  const [loading, setLoading] = useState(false);

  /* ============================
      ✅ SOCKET CONNECT
  ============================ */
  useEffect(() => {
    const s = io(SOCKET_URL);
    setSocket(s);

    s.on("allMatches", (data) => {
      setMatches(data || []);
    });

    s.on("deepDataUpdate", (data) => {
      setLiveData(data);
      setLoading(false);
    });

    return () => s.disconnect();
  }, []);

  /* ============================
      ✅ SELECT MATCH
  ============================ */
  const joinMatch = (url) => {
    if (!socket) return;

    setSelectedMatch(url);
    setLiveData(null);
    setLoading(true);

    socket.emit("joinMatch", url);
  };

  return (
    <div style={styles.container}>
      {/* ✅ HEADER */}
      <header style={styles.header}>
        <h1 style={styles.title}>🏏 Cricbuzz Pro Live Dashboard</h1>
        <p style={styles.subTitle}>Live Matches + Full Scorecard View</p>
      </header>

      <main style={styles.layout}>
        {/* ✅ LEFT SIDE MATCH LIST */}
        <div style={styles.leftPane}>
          <h2 style={styles.section}>🔥 Live Matches</h2>

          {matches.map((m, i) => (
            <div
              key={i}
              style={{
                ...styles.matchCard,
                border:
                  selectedMatch === m.url
                    ? "2px solid #2563eb"
                    : "1px solid transparent",
              }}
              onClick={() => joinMatch(m.url)}
            >
              <div style={styles.cardHeader}>
                <span style={styles.liveBadge}>LIVE</span>
                <span style={styles.series}>{m.series}</span>
                <ChevronRight size={18} />
              </div>

              <p style={styles.info}>{m.matchInfo}</p>

              <div style={styles.teamRow}>
                <span>{m.team1.name}</span>
                <b>{m.team1.score}</b>
              </div>

              <div style={styles.teamRow}>
                <span>{m.team2.name}</span>
                <b>{m.team2.score}</b>
              </div>

              <p style={styles.status}>{m.status}</p>
            </div>
          ))}
        </div>

        {/* ✅ RIGHT SIDE FULL SCORECARD */}
        <div style={styles.rightPane}>
          <h2 style={styles.section}>📌 Live Scorecard</h2>

          {/* ✅ LOADING */}
          {loading ? (
            <div style={styles.loadingBox}>
              <Loader2 size={30} />
              <p>Fetching Full Scorecard...</p>
            </div>
          ) : liveData ? (
            <div style={styles.scoreWrapper}>
              {/* ✅ SCORE SUMMARY */}
              <div style={styles.summaryCard}>
                <h2 style={{ margin: 0 }}>
                  {liveData.totalScore}{" "}
                  <span style={{ fontSize: 14, color: "#64748b" }}>
                    ({liveData.overs})
                  </span>
                </h2>

                <p style={styles.smallText}>{liveData.target}</p>
                <p style={styles.smallText}>
                  Req RR: {liveData.requiredRunRate}
                </p>
                <p style={styles.smallText}>Extras: {liveData.extras}</p>
              </div>

              {/* ✅ RECENT BALLS */}
              <div style={styles.ballCard}>
                <p style={styles.whiteLabel}>Recent Balls</p>
                <div style={styles.ballRow}>
                  {liveData.recentBalls.map((b, i) => (
                    <span key={i} style={styles.ball}>
                      {b}
                    </span>
                  ))}
                </div>
              </div>

              {/* ✅ BATTING TABLE */}
              <div style={styles.tableCard}>
                <h3>BATTING</h3>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th align="left">Batter</th>
                      <th>R</th>
                      <th>B</th>
                      <th>4s</th>
                      <th>6s</th>
                      <th>SR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liveData.batting.map((p, i) => (
                      <tr key={i}>
                        <td>{p.name}</td>
                        <td align="center">{p.runs}</td>
                        <td align="center">{p.balls}</td>
                        <td align="center">{p.fours}</td>
                        <td align="center">{p.sixes}</td>
                        <td align="center">{p.sr}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* ✅ BOWLING TABLE */}
              <div style={styles.tableCard}>
                <h3>BOWLING</h3>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th align="left">Bowler</th>
                      <th>O</th>
                      <th>R</th>
                      <th>W</th>
                      <th>Eco</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liveData.bowling.map((p, i) => (
                      <tr key={i}>
                        <td>{p.name}</td>
                        <td align="center">{p.overs}</td>
                        <td align="center">{p.runs}</td>
                        <td align="center">{p.wickets}</td>
                        <td align="center">{p.economy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* ✅ FALL OF WICKETS */}
              <div style={styles.fowCard}>
                <h3>Fall of Wickets</h3>
                <ul>
                  {liveData.fallOfWickets.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div style={styles.emptyState}>
              <Trophy size={50} />
              <p>Select a match to see live scorecard</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

/* ============================
      ✅ STYLES
============================ */
const styles = {
  container: {
    background: "#f8fafc",
    minHeight: "100vh",
    padding: 20,
    fontFamily: "Segoe UI",
  },

  header: {
    textAlign: "center",
    marginBottom: 20,
  },

  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#0f172a",
  },

  subTitle: {
    color: "#64748b",
    fontSize: 14,
  },

  layout: {
    display: "flex",
    gap: 20,
    maxWidth: 1200,
    margin: "0 auto",
  },

  leftPane: { flex: 1.2, maxHeight: "80vh", overflowY: "auto" },
  rightPane: { flex: 1 },

  section: {
    marginBottom: 15,
    fontSize: 16,
    fontWeight: "600",
  },

  matchCard: {
    background: "#fff",
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
    cursor: "pointer",
    boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
  },

  cardHeader: {
    display: "flex",
    alignItems: "center",
    gap: 10,
  },

  liveBadge: {
    background: "red",
    color: "#fff",
    padding: "2px 8px",
    borderRadius: 6,
    fontSize: 11,
  },

  series: { flex: 1, fontWeight: "600" },

  info: { fontSize: 13, color: "#64748b" },

  teamRow: {
    display: "flex",
    justifyContent: "space-between",
    marginTop: 5,
  },

  status: { fontSize: 13, color: "#b45309", marginTop: 8 },

  loadingBox: {
    padding: 60,
    textAlign: "center",
  },

  emptyState: {
    padding: 80,
    textAlign: "center",
    color: "#64748b",
  },

  scoreWrapper: { display: "flex", flexDirection: "column", gap: 15 },

  summaryCard: {
    background: "#fff",
    padding: 15,
    borderRadius: 12,
    boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
  },

  smallText: { margin: "5px 0", color: "#475569" },

  ballCard: {
    background: "#0f172a",
    padding: 15,
    borderRadius: 12,
    color: "#fff",
  },

  whiteLabel: { fontSize: 12, color: "#94a3b8" },

  ballRow: { display: "flex", gap: 8, marginTop: 10 },

  ball: {
    width: 32,
    height: 32,
    borderRadius: "50%",
    background: "#334155",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },

  tableCard: {
    background: "#fff",
    padding: 15,
    borderRadius: 12,
    boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
  },

  table: { width: "100%", borderCollapse: "collapse" },

  fowCard: {
    background: "#fff",
    padding: 15,
    borderRadius: 12,
  },
};