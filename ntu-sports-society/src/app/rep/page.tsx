"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Squad, SquadPlayer } from "@/lib/types";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { Spinner } from "@/components/ui/Spinner";

interface RepData {
  classId: string;
  className: string;
  repName: string;
  allowedSports: string[];
  tournament: { id: string; name: string; status: string } | null;
  isLocked: boolean;
  squads: Squad[];
}

export default function ClassRepPage() {
  const router = useRouter();
  const [data, setData] = useState<RepData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Selected view
  const [selectedGender, setSelectedGender] = useState<"male" | "female">("male");
  const [selectedSport, setSelectedSport] = useState<string>("cricket");

  // Form states for active squad
  const [captain, setCaptain] = useState("");
  const [captainPhone, setCaptainPhone] = useState("");
  const [viceCaptain, setViceCaptain] = useState("");
  const [viceCaptainPhone, setViceCaptainPhone] = useState("");
  const [manager, setManager] = useState("");
  const [players, setPlayers] = useState<SquadPlayer[]>([]);

  // New player input fields
  const [newPlayerName, setNewPlayerName] = useState("");
  const [newPlayerRoll, setNewPlayerRoll] = useState("");
  const [newPlayerPos, setNewPlayerPos] = useState("");

  const loadRepData = useCallback(async () => {
    try {
      const res = await fetch("/api/rep/squads");
      if (res.status === 401 || res.status === 403) {
        router.push("/auth/login?from=/rep");
        return;
      }
      const json = await res.json();
      if (json.error) {
        setMessage({ text: json.error, type: "error" });
        return;
      }
      setData(json);

      // Default sport selection
      const available = json.allowedSports && json.allowedSports.length > 0
        ? json.allowedSports[0]
        : "cricket";
      setSelectedSport(available);
    } catch (err: unknown) {
      setMessage({
        text: err instanceof Error ? err.message : "Failed to load data",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadRepData();
  }, [loadRepData]);

  // Update form whenever gender, sport, or data changes
  useEffect(() => {
    if (!data) return;
    const teamId = `${data.classId}-${selectedGender === "male" ? "m" : "f"}`;
    const found = data.squads.find(
      (s) => s.teamId === teamId && s.sportId === selectedSport
    );
    if (found) {
      setCaptain(found.captain || "");
      setCaptainPhone(found.captainPhone || "");
      setViceCaptain(found.viceCaptain || "");
      setViceCaptainPhone(found.viceCaptainPhone || "");
      setManager(found.manager || "");
      setPlayers(found.players || []);
    } else {
      setCaptain("");
      setCaptainPhone("");
      setViceCaptain("");
      setViceCaptainPhone("");
      setManager("");
      setPlayers([]);
    }
  }, [selectedGender, selectedSport, data]);

  const handleAddPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlayerName.trim() || !newPlayerRoll.trim()) {
      setMessage({ text: "Player Name and Roll Number are required.", type: "error" });
      return;
    }
    const exists = players.some(
      (p) => p.rollNo.toLowerCase().trim() === newPlayerRoll.toLowerCase().trim()
    );
    if (exists) {
      setMessage({ text: "A player with this roll number is already in the squad.", type: "error" });
      return;
    }

    setPlayers([
      ...players,
      {
        name: newPlayerName.trim(),
        rollNo: newPlayerRoll.trim().toUpperCase(),
        position: newPlayerPos.trim() || undefined,
      },
    ]);
    setNewPlayerName("");
    setNewPlayerRoll("");
    setNewPlayerPos("");
    setMessage(null);
  };

  const handleRemovePlayer = (rollNo: string) => {
    setPlayers(players.filter((p) => p.rollNo !== rollNo));
  };

  const handleSaveSquad = async () => {
    if (!data) return;
    if (!captain.trim()) {
      setMessage({ text: "Please provide a Captain name before saving.", type: "error" });
      return;
    }
    if (!captainPhone.trim()) {
      setMessage({ text: "Please provide the Captain phone number before saving.", type: "error" });
      return;
    }
    if (viceCaptain.trim() && !viceCaptainPhone.trim()) {
      setMessage({ text: "Please provide the Vice Captain phone number.", type: "error" });
      return;
    }

    setSaving(true);
    setMessage(null);

    const teamId = `${data.classId}-${selectedGender === "male" ? "m" : "f"}`;

    try {
      const res = await fetch("/api/rep/squads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId,
          sportId: selectedSport,
          captain: captain.trim(),
          captainPhone: captainPhone.trim(),
          viceCaptain: viceCaptain.trim() || undefined,
          viceCaptainPhone: viceCaptain.trim() ? viceCaptainPhone.trim() : undefined,
          manager: manager.trim() || undefined,
          players,
        }),
      });

      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || "Failed to save squad");
      }

      setMessage({ text: `Squad for ${selectedSport.toUpperCase()} (${selectedGender.toUpperCase()}) saved successfully!`, type: "success" });
      // Reload rep data to sync state
      await loadRepData();
    } catch (err: unknown) {
      setMessage({
        text: err instanceof Error ? err.message : "Failed to save squad",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.assign("/");
    }
  };

  if (loading) {
    return (
      <div style={styles.loadingWrap}>
        <div style={styles.spinner} />
        <p style={{ marginTop: "1rem", color: "#64748b" }}>Loading Class Representative Panel...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div style={styles.errorWrap}>
        <h2>Access Denied</h2>
        <p>You must be an authorized Class Representative to view this page.</p>
        <Link href="/auth/login" style={styles.buttonPrimary}>Go to Login</Link>
      </div>
    );
  }

  const sportsList = [
    { id: "cricket", name: "Cricket" },
    { id: "football", name: "Football" },
    { id: "basketball", name: "Basketball" },
    { id: "badminton", name: "Badminton" },
    { id: "tugofwar", name: "Tug of War" },
    { id: "tabletennis", name: "Table Tennis" },
  ];

  const filteredSports = data.allowedSports && data.allowedSports.length > 0
    ? sportsList.filter((s) => data.allowedSports.includes(s.id))
    : sportsList;

  return (
    <div style={styles.container}>
      {/* Header Bar */}
      <header style={styles.header}>
        <div>
          <span style={styles.badge}>Class Representative Portal</span>
          <h1 style={styles.title}>{data.className} · Squad Roster</h1>
          <p style={styles.subtitle}>Welcome, {data.repName} · Submit your class athletic squads for tournament play</p>
        </div>
        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
          <Link href="/" style={styles.navLink}>Public Portal</Link>
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            style={{
              ...styles.logoutBtn,
              display: "inline-flex",
              alignItems: "center",
              gap: "0.4rem",
              opacity: loggingOut ? 0.65 : 1,
              cursor: loggingOut ? "wait" : "pointer",
            }}
          >
            {loggingOut && <Spinner size="xs" />}
            <span>{loggingOut ? "Signing Out..." : "Sign Out"}</span>
          </button>
        </div>
      </header>

      {/* Lock Status Alert */}
      {data.isLocked && (
        <div style={styles.lockNotice}>
          🔒 <strong>Rosters Locked:</strong> The tournament schedule has been published or matches are currently underway. Roster modifications are disabled.
        </div>
      )}

      {/* Message Banner */}
      {message && (
        <div style={message.type === "success" ? styles.successAlert : styles.errorAlert}>
          {message.type === "success" ? "✓" : "⚠️"} {message.text}
        </div>
      )}

      {/* Gender & Sport Selectors */}
      <div style={styles.filterCard}>
        <div>
          <label style={styles.filterLabel}>Select Gender Division</label>
          <div style={styles.pillGroup}>
            <button
              onClick={() => setSelectedGender("male")}
              style={selectedGender === "male" ? styles.pillActive : styles.pill}
            >
              👨 Men&apos;s Squad ({data.classId.toUpperCase()}-M)
            </button>
            <button
              onClick={() => setSelectedGender("female")}
              style={selectedGender === "female" ? styles.pillActive : styles.pill}
            >
              👩 Women&apos;s Squad ({data.classId.toUpperCase()}-F)
            </button>
          </div>
        </div>

        <div style={{ marginTop: "1rem" }}>
          <label style={styles.filterLabel}>Select Sport</label>
          <div style={styles.pillGroup}>
            {filteredSports.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelectedSport(s.id)}
                style={selectedSport === s.id ? styles.sportPillActive : styles.sportPill}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Squad Editor Grid */}
      <div className="rep-squad-grid" style={styles.grid}>
        {/* Left Column: Team Leadership */}
        <div style={styles.card}>
          <h2 style={styles.cardTitle}>Team Leadership & Staff</h2>
          <p style={styles.cardSub}>Assign captains and managers for {selectedSport.toUpperCase()} ({selectedGender})</p>

          <div style={styles.formGroup}>
            <label style={styles.label}>Team Captain *</label>
            <input
              type="text"
              placeholder="e.g. Ahmad Raza"
              value={captain}
              disabled={data.isLocked}
              onChange={(e) => setCaptain(e.target.value)}
              style={styles.input}
            />
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Captain Phone Number *</label>
            <input
              type="tel"
              placeholder="e.g. +92 300 1234567"
              value={captainPhone}
              disabled={data.isLocked}
              onChange={(e) => setCaptainPhone(e.target.value)}
              style={styles.input}
            />
          </div>

          <div style={styles.formGroup}>
            <label style={styles.label}>Vice Captain (Optional)</label>
            <input
              type="text"
              placeholder="e.g. Usman Ali"
              value={viceCaptain}
              disabled={data.isLocked}
              onChange={(e) => setViceCaptain(e.target.value)}
              style={styles.input}
            />
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Vice Captain Phone Number</label>
            <input
              type="tel"
              placeholder="Required when a vice captain is named"
              value={viceCaptainPhone}
              disabled={data.isLocked}
              onChange={(e) => setViceCaptainPhone(e.target.value)}
              style={styles.input}
            />
          </div>

          <div style={styles.formGroup}>
            <label style={styles.label}>Student Manager / Coach (Optional)</label>
            <input
              type="text"
              placeholder="e.g. Bilal Hassan"
              value={manager}
              disabled={data.isLocked}
              onChange={(e) => setManager(e.target.value)}
              style={styles.input}
            />
          </div>

          <div style={{ marginTop: "1.5rem" }}>
            <button
              onClick={handleSaveSquad}
              disabled={data.isLocked || saving}
              style={{
                ...(data.isLocked || saving ? styles.buttonDisabled : styles.buttonPrimary),
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.5rem",
              }}
            >
              {saving && <Spinner size="sm" />}
              <span>{saving ? "Saving..." : "💾 Save Squad Roster"}</span>
            </button>
          </div>
        </div>

        {/* Right Column: Player Roster */}
        <div style={styles.card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={styles.cardTitle}>Registered Athletes ({players.length})</h2>
            <span style={styles.rosterCount}>{players.length} Players</span>
          </div>
          <p style={styles.cardSub}>Valid NTU Computer Science student cards required on match day</p>

          {/* Add Player Form */}
          {!data.isLocked && (
            <form onSubmit={handleAddPlayer} style={styles.addPlayerBox}>
              <h3 style={{ fontSize: "0.95rem", fontWeight: 600, marginBottom: "0.75rem", color: "#1e293b" }}>
                Add New Athlete
              </h3>
              <div className="rep-player-grid" style={styles.addPlayerRow}>
                <input
                  type="text"
                  placeholder="Full Name *"
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  style={styles.miniInput}
                  required
                />
                <input
                  type="text"
                  placeholder="Roll No (e.g. 23-NTU-1042) *"
                  value={newPlayerRoll}
                  onChange={(e) => setNewPlayerRoll(e.target.value)}
                  style={styles.miniInput}
                  required
                />
                <input
                  type="text"
                  placeholder="Position / Role"
                  value={newPlayerPos}
                  onChange={(e) => setNewPlayerPos(e.target.value)}
                  style={styles.miniInput}
                />
                <button type="submit" style={styles.addBtn}>+ Add</button>
              </div>
            </form>
          )}

          {/* Player Table */}
          <ResponsiveTable
            columns={[
              {
                header: "#",
                cell: (_, index) => (
                  <span className="font-semibold text-ink">{index + 1}</span>
                ),
              },
              {
                header: "Name",
                cell: (player) => (
                  <span className="min-w-0 break-words">
                    <strong>{player.name}</strong>
                    {player.name.toLowerCase() === captain.toLowerCase() && (
                      <span style={styles.captainBadge}>Captain</span>
                    )}
                    {player.name.toLowerCase() === viceCaptain.toLowerCase() && (
                      <span style={styles.vcBadge}>VC</span>
                    )}
                  </span>
                ),
              },
              {
                header: "Roll No",
                cell: (player) => (
                  <code className="break-all" style={styles.code}>{player.rollNo}</code>
                ),
              },
              {
                header: "Role / Position",
                cell: (player) => player.position || "Athlete",
              },
              ...(!data.isLocked
                ? [
                    {
                      header: "Action",
                      cell: (player: SquadPlayer) => (
                        <button
                          onClick={() => handleRemovePlayer(player.rollNo)}
                          style={styles.delBtn}
                          title="Remove athlete"
                        >
                          Remove
                        </button>
                      ),
                    },
                  ]
                : []),
            ]}
            data={players}
            keyExtractor={(player, index) => player.rollNo || String(index)}
            emptyMessage="No players added yet. Use the form above to add athletes."
          />
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    maxWidth: "1280px",
    margin: "0 auto",
    padding: "2rem 1.5rem",
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    color: "#0f172a",
    backgroundColor: "#f8fafc",
    minHeight: "100vh",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    flexWrap: "wrap",
    gap: "1rem",
    marginBottom: "1.5rem",
    paddingBottom: "1.5rem",
    borderBottom: "1px solid #e2e8f0",
  },
  badge: {
    display: "inline-block",
    fontSize: "0.75rem",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    padding: "0.25rem 0.65rem",
    borderRadius: "9999px",
    backgroundColor: "#eff6ff",
    color: "#1d4ed8",
    marginBottom: "0.5rem",
  },
  title: {
    fontSize: "2rem",
    fontWeight: 800,
    letterSpacing: "-0.025em",
    margin: "0 0 0.25rem 0",
    color: "#0f172a",
  },
  subtitle: {
    fontSize: "0.95rem",
    color: "#64748b",
    margin: 0,
  },
  navLink: {
    display: "inline-flex",
    minHeight: "44px",
    alignItems: "center",
    padding: "0.5rem 1rem",
    fontSize: "0.875rem",
    fontWeight: 600,
    borderRadius: "0.5rem",
    color: "#334155",
    backgroundColor: "#ffffff",
    border: "1px solid #cbd5e1",
    textDecoration: "none",
  },
  logoutBtn: {
    minHeight: "44px",
    padding: "0.5rem 1rem",
    fontSize: "0.875rem",
    fontWeight: 600,
    borderRadius: "0.5rem",
    color: "#dc2626",
    backgroundColor: "#fee2e2",
    border: "1px solid #fecaca",
    cursor: "pointer",
  },
  lockNotice: {
    padding: "1rem",
    borderRadius: "0.5rem",
    backgroundColor: "#fef3c7",
    color: "#92400e",
    border: "1px solid #fde68a",
    marginBottom: "1.25rem",
    fontSize: "0.9rem",
  },
  successAlert: {
    padding: "0.875rem 1rem",
    borderRadius: "0.5rem",
    backgroundColor: "#dcfce7",
    color: "#166534",
    border: "1px solid #bbf7d0",
    marginBottom: "1.25rem",
    fontSize: "0.9rem",
    fontWeight: 500,
  },
  errorAlert: {
    padding: "0.875rem 1rem",
    borderRadius: "0.5rem",
    backgroundColor: "#fee2e2",
    color: "#991b1b",
    border: "1px solid #fecaca",
    marginBottom: "1.25rem",
    fontSize: "0.9rem",
    fontWeight: 500,
  },
  filterCard: {
    backgroundColor: "#ffffff",
    borderRadius: "0.75rem",
    padding: "1.25rem",
    border: "1px solid #e2e8f0",
    marginBottom: "1.5rem",
    boxShadow: "0 1px 3px 0 rgba(0, 0, 0, 0.05)",
  },
  filterLabel: {
    display: "block",
    fontSize: "0.8rem",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    color: "#64748b",
    marginBottom: "0.5rem",
  },
  pillGroup: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.5rem",
  },
  pill: {
    minHeight: "44px",
    padding: "0.5rem 1rem",
    borderRadius: "0.5rem",
    border: "1px solid #cbd5e1",
    backgroundColor: "#ffffff",
    color: "#334155",
    fontWeight: 600,
    fontSize: "0.875rem",
    cursor: "pointer",
  },
  pillActive: {
    minHeight: "44px",
    padding: "0.5rem 1rem",
    borderRadius: "0.5rem",
    border: "1px solid #2563eb",
    backgroundColor: "#2563eb",
    color: "#ffffff",
    fontWeight: 600,
    fontSize: "0.875rem",
    cursor: "pointer",
  },
  sportPill: {
    minHeight: "44px",
    padding: "0.45rem 0.85rem",
    borderRadius: "0.5rem",
    border: "1px solid #e2e8f0",
    backgroundColor: "#f8fafc",
    color: "#475569",
    fontWeight: 600,
    fontSize: "0.85rem",
    cursor: "pointer",
  },
  sportPillActive: {
    minHeight: "44px",
    padding: "0.45rem 0.85rem",
    borderRadius: "0.5rem",
    border: "1px solid #0f172a",
    backgroundColor: "#0f172a",
    color: "#ffffff",
    fontWeight: 600,
    fontSize: "0.85rem",
    cursor: "pointer",
  },
  grid: {
    display: "grid",
    gap: "1.5rem",
  },
  card: {
    minWidth: 0,
    backgroundColor: "#ffffff",
    borderRadius: "0.75rem",
    padding: "1.5rem",
    border: "1px solid #e2e8f0",
    boxShadow: "0 1px 3px 0 rgba(0, 0, 0, 0.05)",
  },
  cardTitle: {
    fontSize: "1.25rem",
    fontWeight: 700,
    margin: "0 0 0.25rem 0",
    color: "#0f172a",
  },
  cardSub: {
    fontSize: "0.85rem",
    color: "#64748b",
    margin: "0 0 1.25rem 0",
  },
  formGroup: {
    marginBottom: "1rem",
  },
  label: {
    display: "block",
    fontSize: "0.85rem",
    fontWeight: 600,
    color: "#334155",
    marginBottom: "0.35rem",
  },
  input: {
    width: "100%",
    padding: "0.6rem 0.85rem",
    borderRadius: "0.5rem",
    border: "1px solid #cbd5e1",
    fontSize: "0.9rem",
    outline: "none",
    boxSizing: "border-box",
  },
  buttonPrimary: {
    width: "100%",
    padding: "0.75rem",
    borderRadius: "0.5rem",
    backgroundColor: "#16a34a",
    color: "#ffffff",
    fontWeight: 700,
    fontSize: "0.95rem",
    border: "none",
    cursor: "pointer",
  },
  buttonDisabled: {
    width: "100%",
    padding: "0.75rem",
    borderRadius: "0.5rem",
    backgroundColor: "#cbd5e1",
    color: "#64748b",
    fontWeight: 700,
    fontSize: "0.95rem",
    border: "none",
    cursor: "not-allowed",
  },
  rosterCount: {
    fontSize: "0.8rem",
    fontWeight: 700,
    padding: "0.2rem 0.6rem",
    borderRadius: "9999px",
    backgroundColor: "#f1f5f9",
    color: "#475569",
  },
  addPlayerBox: {
    backgroundColor: "#f8fafc",
    borderRadius: "0.5rem",
    padding: "1rem",
    border: "1px dashed #cbd5e1",
    marginBottom: "1.25rem",
  },
  addPlayerRow: {
    display: "grid",
    gap: "0.5rem",
  },
  miniInput: {
    minWidth: 0,
    width: "100%",
    boxSizing: "border-box",
    padding: "0.5rem 0.65rem",
    borderRadius: "0.375rem",
    border: "1px solid #cbd5e1",
    fontSize: "0.85rem",
    outline: "none",
  },
  addBtn: {
    minHeight: "44px",
    padding: "0.5rem 0.85rem",
    borderRadius: "0.375rem",
    backgroundColor: "#2563eb",
    color: "#ffffff",
    fontWeight: 600,
    fontSize: "0.85rem",
    border: "none",
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  code: {
    fontFamily: "monospace",
    backgroundColor: "#f1f5f9",
    padding: "0.15rem 0.4rem",
    borderRadius: "0.25rem",
    fontSize: "0.8rem",
    color: "#0284c7",
  },
  captainBadge: {
    display: "inline-block",
    marginLeft: "0.5rem",
    fontSize: "0.7rem",
    fontWeight: 700,
    padding: "0.1rem 0.4rem",
    borderRadius: "0.25rem",
    backgroundColor: "#fef3c7",
    color: "#b45309",
  },
  vcBadge: {
    display: "inline-block",
    marginLeft: "0.5rem",
    fontSize: "0.7rem",
    fontWeight: 700,
    padding: "0.1rem 0.4rem",
    borderRadius: "0.25rem",
    backgroundColor: "#e0f2fe",
    color: "#0369a1",
  },
  delBtn: {
    minHeight: "44px",
    background: "none",
    border: "none",
    color: "#ef4444",
    fontWeight: 700,
    cursor: "pointer",
    padding: "0.25rem 0.5rem",
    borderRadius: "0.25rem",
  },
  loadingWrap: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "60vh",
  },
  spinner: {
    width: "2.5rem",
    height: "2.5rem",
    borderRadius: "50%",
    border: "3px solid #e2e8f0",
    borderTopColor: "#2563eb",
    animation: "spin 1s linear infinite",
  },
  errorWrap: {
    textAlign: "center",
    padding: "4rem 1.5rem",
  },
};
