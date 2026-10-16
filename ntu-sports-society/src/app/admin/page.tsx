"use client";

import { useEffect, useState, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface EnrichedMatch {
  id: string;
  sportId: string;
  sportName: string;
  sportColor: string;
  gender: string;
  roundName: string;
  homeTeamName: string;
  awayTeamName: string;
  venueName: string;
  day: number;
  startTimeFormatted: string;
  status: "scheduled" | "live" | "finished";
  winner: string | null;
  score?: { home: number; away: number; note?: string };
  assignment?: {
    umpireId: string;
    umpireName: string;
    umpireEmail?: string;
    task: string;
    rules: string;
    updatedAt: string;
  } | null;
  liveState?: {
    status: string;
    homeScore: number;
    awayScore: number;
    scoreNote: string;
    currentOver?: string;
    balls?: number;
    wickets?: number;
    winner?: string | null;
    loser?: string | null;
  } | null;
}

interface Umpire {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: string;
  phone?: string;
  specialtySport?: string;
}

interface TournamentConfig {
  id: string;
  name: string;
  session: string;
  edition: string;
  status: "upcoming" | "live" | "completed";
  startDate: string;
  endDate: string;
  days: number;
  dayStartTime: string;
  dayEndTime: string;
  dayTimings: Array<{ day: number; startTime: string; endTime: string }>;
  timing: string;
  venue: string;
  description: string;
  announcementNotice: string;
  updatedAt?: string;
}

interface TournamentRule {
  id: string;
  category: "General Rules" | "Sport Directives" | "Code of Conduct" | "Eligibility";
  sportId?: string;
  title: string;
  content: string;
  updatedAt?: string;
}

interface StoredAnnouncement {
  id: string;
  title: string;
  date: string;
  summary: string;
  category?: string;
  priority?: "normal" | "high";
}

interface StoredCommitteeMember {
  id: string;
  name: string;
  role: string;
  image: string;
  department?: string;
  email?: string;
}

interface ContactDetails {
  email: string;
  instagram: string;
  whatsapp: string;
  phone: string;
  office: string;
  timings: string;
  aboutDescription: string;
}

interface SquadPlayer {
  name: string;
  rollNo: string;
  position?: string;
}

interface Squad {
  teamId: string;
  sportId: string;
  captain: string;
  viceCaptain?: string;
  manager?: string;
  players: SquadPlayer[];
}

interface StoredChampion {
  id: string;
  year: number;
  sportId: string;
  gender: "male" | "female";
  championClassId: string;
  runnerUpClassId?: string;
  scoreSummary?: string;
  photoUrl?: string;
}

interface GalleryItem {
  id: string;
  label: string;
  sport: string;
  color?: string;
  photoUrl?: string;
}

interface ClassPoolEntry {
  id: string;
  program: string;
  semester: number;
  section: string;
  name: string;
}

interface ClassRepItem {
  id: string;
  name: string;
  email: string;
  password: string;
  classId: string;
  sportIds: string[];
}

function getTournamentEndDate(startDate: string, days: number): string {
  const date = new Date(`${startDate}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + days - 1);
  return date.toISOString().slice(0, 10);
}

function formatTournamentTime(time: string): string {
  const [hourText, minute] = time.split(":");
  const hour = Number(hourText);
  const period = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${minute} ${period}`;
}

export default function AdminDashboard() {
  const router = useRouter();
  const [matches, setMatches] = useState<EnrichedMatch[]>([]);
  const [umpires, setUmpires] = useState<Umpire[]>([]);
  const [rules, setRules] = useState<TournamentRule[]>([]);
  const [announcements, setAnnouncements] = useState<StoredAnnouncement[]>([]);
  const [committee, setCommittee] = useState<StoredCommitteeMember[]>([]);
  const [contact, setContact] = useState<ContactDetails>({
    email: "",
    instagram: "",
    whatsapp: "",
    phone: "",
    office: "",
    timings: "",
    aboutDescription: "",
  });
  const [squads, setSquads] = useState<Squad[]>([]);
  const [classesList, setClassesList] = useState<Array<{ id: string; name: string }>>([]);
  const [sportsListArray, setSportsListArray] = useState<Array<{ id: string; name: string }>>([]);

  // Champions & Moments Gallery State
  const [champions, setChampions] = useState<StoredChampion[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [editingChampion, setEditingChampion] = useState<Partial<StoredChampion> | null>(null);
  const [isChampionModalOpen, setIsChampionModalOpen] = useState(false);
  const [editingGalleryItem, setEditingGalleryItem] = useState<Partial<GalleryItem> | null>(null);
  const [isGalleryModalOpen, setIsGalleryModalOpen] = useState(false);

  // Class Pool & Class Reps State
  const [classPool, setClassPool] = useState<ClassPoolEntry[]>([]);
  const [classReps, setClassReps] = useState<ClassRepItem[]>([]);
  const [isGeneratingSchedule, setIsGeneratingSchedule] = useState(false);

  // New Class Modal
  const [showAddClassModal, setShowAddClassModal] = useState(false);
  const [newClassProgram, setNewClassProgram] = useState("BSCS");
  const [newClassSemester, setNewClassSemester] = useState(1);
  const [newClassSection, setNewClassSection] = useState("A");

  // New Rep Modal
  const [showAddRepModal, setShowAddRepModal] = useState(false);
  const [newRepName, setNewRepName] = useState("");
  const [newRepClassId, setNewRepClassId] = useState("");
  const [newRepSports, setNewRepSports] = useState<string[]>(["cricket", "football", "basketball", "badminton", "tugofwar", "tabletennis"]);
  const [generatedRepCredentials, setGeneratedRepCredentials] = useState<{ name: string; email: string; password: string; classId: string } | null>(null);

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedSport, setSelectedSport] = useState("all");
  const [selectedDay, setSelectedDay] = useState("all");

  const [tournament, setTournament] = useState<TournamentConfig>({
    id: "tourn-2026",
    name: "NTU DCS Annual Sports Gala 2026",
    session: "Fall 2026",
    edition: "Department of Computer Science Sports Gala",
    status: "upcoming",
    startDate: "2026-10-20",
    endDate: "2026-10-25",
    days: 6,
    dayStartTime: "10:00",
    dayEndTime: "16:20",
    dayTimings: Array.from({ length: 5 }, (_, index) => ({
      day: index + 1,
      startTime: "10:00",
      endTime: "16:20",
    })),
    timing: "10:00 AM – 4:20 PM daily",
    venue: "NTU Main Sports Complex & Grounds",
    description: "Cricket, football, basketball, badminton, tug of war and table tennis for all 31 classes.",
    announcementNotice: "Official schedule and fixtures will be published live once inaugurated by the Admin.",
  });
  const [savingTournament, setSavingTournament] = useState(false);

  type TabType =
    | "tournament"
    | "classes"
    | "reps"
    | "matches"
    | "umpires"
    | "rules"
    | "announcements"
    | "committee"
    | "contact"
    | "squads"
    | "champions"
    | "gallery";
  const [activeTab, setActiveTab] = useState<TabType>("tournament");
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const handleSaveTournament = async (newStatus?: "upcoming" | "live" | "completed"): Promise<boolean> => {
    setSavingTournament(true);
    try {
      const payload = {
        ...tournament,
        endDate: getTournamentEndDate(tournament.startDate, tournament.days),
        ...(newStatus ? { status: newStatus } : {}),
      };
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "tournament",
          action: "update",
          data: payload,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTournament(data.tournament);
        setSuccessToast(
          data.scheduleInvalidated
            ? "Tournament settings saved. Regenerate the schedule before publishing."
            : newStatus
            ? `Tournament status changed to ${newStatus.toUpperCase()}!`
            : "Tournament details saved successfully!"
        );
        setTimeout(() => setSuccessToast(null), 3500);
        return true;
      } else {
        alert(data.error || "Failed to update tournament");
        return false;
      }
    } catch {
      alert("Error updating tournament");
      return false;
    } finally {
      setSavingTournament(false);
    }
  };

  // ── Match Assignment Modal ──
  const [editingMatch, setEditingMatch] = useState<EnrichedMatch | null>(null);
  const [assignUmpireId, setAssignUmpireId] = useState("");
  const [assignTask, setAssignTask] = useState("Lead Match Umpire & Live Scorer");
  const [assignRules, setAssignRules] = useState("Standard DCS Gala Rules: 10 overs / 30 mins limit. Strict punctuality.");
  const [savingAssignment, setSavingAssignment] = useState(false);

  // ── Add Umpire State ──
  const [showAddUmpireModal, setShowAddUmpireModal] = useState(false);
  const [newUmpireName, setNewUmpireName] = useState("");
  const [newUmpireRole, setNewUmpireRole] = useState("Official Umpire & Live Scorer");
  const [newUmpirePhone, setNewUmpirePhone] = useState("");
  const [newUmpireSport, setNewUmpireSport] = useState("Cricket");
  const [generatedCredentials, setGeneratedCredentials] = useState<{ name: string; email: string; password: string; role: string } | null>(null);
  const [addingUmpire, setAddingUmpire] = useState(false);

  // ── Rules Modal ──
  const [editingRule, setEditingRule] = useState<Partial<TournamentRule> | null>(null);
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);

  // ── Announcements Modal ──
  const [editingAnn, setEditingAnn] = useState<Partial<StoredAnnouncement> | null>(null);
  const [isAnnModalOpen, setIsAnnModalOpen] = useState(false);

  // ── Committee Modal ──
  const [editingMember, setEditingMember] = useState<Partial<StoredCommitteeMember> | null>(null);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);

  // ── Squads State ──
  const [selectedSquadSport, setSelectedSquadSport] = useState("cricket");
  const [selectedSquadGender, setSelectedSquadGender] = useState<"male" | "female">("male");
  const [selectedSquadClass, setSelectedSquadClass] = useState("bscs-3a");
  const [,] = useState<string | null>(null); // reserved for future accordion

  const [showAddSquadModal, setShowAddSquadModal] = useState(false);
  const [newSquadCaptain, setNewSquadCaptain] = useState("");
  const [newSquadViceCaptain, setNewSquadViceCaptain] = useState("");
  const [newSquadManager, setNewSquadManager] = useState("");

  const [showAddPlayerModal, setShowAddPlayerModal] = useState<{ teamId: string; sportId: string } | null>(null);
  const [newPlayerName, setNewPlayerName] = useState("");
  const [newPlayerRollNo, setNewPlayerRollNo] = useState("");
  const [newPlayerPosition, setNewPlayerPosition] = useState("All-Rounder");

  // Auth Guard
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((res) => {
        if (!res.authenticated || res.user?.role !== "admin") {
          router.replace("/auth/login?from=/admin");
        }
      })
      .catch(() => {
        router.replace("/auth/login?from=/admin");
      });
  }, [router]);

  // Load all admin data
  const loadData = async () => {
    try {
      // 1. Matches & Umpires (admin sees all fixtures before the tournament is live)
      const [matchesRes, umpiresRes] = await Promise.all([
        fetch("/api/admin/matches?all=true"),
        fetch("/api/admin/umpires"),
      ]);
      if (matchesRes.ok) {
        const d = await matchesRes.json();
        setMatches(d.matches || []);
      }
      if (umpiresRes.ok) {
        const d = await umpiresRes.json();
        setUmpires(d.umpires || []);
      }

      // 2. Portal Content (Rules, Announcements, Committee, Contact)
      const contentRes = await fetch("/api/admin/content");
      if (contentRes.ok) {
        const cd = await contentRes.json();
        if (cd.data) {
          setRules(cd.data.rules || []);
          setAnnouncements(cd.data.announcements || []);
          setCommittee(cd.data.committee || []);
          if (cd.data.contact) setContact(cd.data.contact);
          if (cd.data.tournament) setTournament(cd.data.tournament);
          if (cd.data.champions) setChampions(cd.data.champions);
          if (cd.data.gallery) setGallery(cd.data.gallery);
        }
      }

      // 3. Class Pool & Class Reps
      const [poolRes, repsRes] = await Promise.all([
        fetch("/api/admin/classes"),
        fetch("/api/admin/reps"),
      ]);
      if (poolRes.ok) {
        const pd = await poolRes.json();
        setClassPool(pd.classes || []);
      }
      if (repsRes.ok) {
        const rd = await repsRes.json();
        setClassReps(rd.reps || []);
      }

      // 4. Squads & Classes
      const squadsRes = await fetch("/api/admin/squads");
      if (squadsRes.ok) {
        const sd = await squadsRes.json();
        setSquads(sd.squads || []);
        if (sd.classes) setClassesList(sd.classes);
        if (sd.sports) setSportsListArray(sd.sports);
      }
    } catch (err) {
      console.error("Failed to load admin data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const sportsList = useMemo(() => {
    const set = new Set(matches.map((m) => m.sportName));
    return Array.from(set);
  }, [matches]);

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      const matchText = `${m.homeTeamName} vs ${m.awayTeamName} ${m.sportName} ${m.venueName} ${m.id}`.toLowerCase();
      const matchesSearch = !search || matchText.includes(search.toLowerCase());
      const matchesSport = selectedSport === "all" || m.sportName === selectedSport;
      const matchesDay = selectedDay === "all" || String(m.day) === selectedDay;
      return matchesSearch && matchesSport && matchesDay;
    });
  }, [matches, search, selectedSport, selectedDay]);

  const stats = useMemo(() => {
    const tournamentIsLive = tournament.status === "live";
    return {
      total: matches.length,
      assigned: matches.filter((m) => m.assignment?.umpireName).length,
      live: tournamentIsLive ? matches.filter((m) => m.status === "live").length : 0,
      finished: tournamentIsLive ? matches.filter((m) => m.status === "finished").length : 0,
    };
  }, [matches, tournament.status]);

  // ── Match Assignment Actions ──
  const openAssignModal = (match: EnrichedMatch) => {
    setEditingMatch(match);
    setAssignUmpireId(match.assignment?.umpireId || (umpires[0]?.id ? String(umpires[0].id) : ""));
    setAssignTask(match.assignment?.task || "Lead Match Umpire & Live Scorer");
    setAssignRules(
      match.assignment?.rules ||
      `Rules for ${match.sportName} (${match.gender.toUpperCase()}): Full ICC/Standard rules apply. Report 15 minutes before toss.`
    );
  };

  const handleSaveAssignment = async () => {
    if (!editingMatch) return;
    setSavingAssignment(true);
    const chosenUmpire = umpires.find((u) => String(u.id) === assignUmpireId) || {
      id: assignUmpireId,
      name: assignUmpireId,
      email: "",
      role: "Official",
    };

    try {
      const res = await fetch("/api/admin/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: editingMatch.id,
          umpireId: String(chosenUmpire.id || assignUmpireId),
          umpireName: chosenUmpire.name,
          umpireEmail: chosenUmpire.email || "",
          task: assignTask,
          rules: assignRules,
        }),
      });

      if (res.ok) {
        setSuccessToast(`Umpire assigned for ${editingMatch.homeTeamName} vs ${editingMatch.awayTeamName}!`);
        setTimeout(() => setSuccessToast(null), 3000);
        setEditingMatch(null);
        await loadData();
      } else {
        alert("Failed to save assignment.");
      }
    } catch {
      alert("Error saving assignment.");
    } finally {
      setSavingAssignment(false);
    }
  };

  const handleUnassign = async (matchId: string) => {
    if (!confirm("Are you sure you want to unassign the umpire from this fixture?")) return;

    try {
      const res = await fetch(`/api/admin/assign?matchId=${matchId}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setSuccessToast("Umpire unassigned successfully!");
        setTimeout(() => setSuccessToast(null), 3000);
        if (editingMatch?.id === matchId) setEditingMatch(null);
        await loadData();
      } else {
        alert("Failed to unassign umpire.");
      }
    } catch {
      alert("Error unassigning umpire.");
    }
  };

  // ── Umpire Management Actions ──
  const handleAddUmpire = async () => {
    if (!newUmpireName.trim()) {
      alert("Please enter umpire name.");
      return;
    }

    setAddingUmpire(true);
    try {
      const res = await fetch("/api/admin/umpires", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newUmpireName.trim(),
          role: newUmpireRole.trim(),
          phone: newUmpirePhone.trim(),
          specialtySport: newUmpireSport.trim(),
        }),
      });

      if (res.ok) {
        const d = await res.json();
        setGeneratedCredentials(d.credentials);
        setShowAddUmpireModal(false);
        setNewUmpireName("");
        setNewUmpirePhone("");
        await loadData();
      } else {
        alert("Failed to create umpire.");
      }
    } catch {
      alert("Error creating umpire.");
    } finally {
      setAddingUmpire(false);
    }
  };

  const handleDeleteUmpire = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to remove umpire "${name}"?`)) return;

    try {
      const res = await fetch(`/api/admin/umpires?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        setSuccessToast(`Umpire ${name} removed.`);
        setTimeout(() => setSuccessToast(null), 3000);
        await loadData();
      }
    } catch {
      alert("Failed to delete umpire.");
    }
  };

  // ── Content CRUD Helpers ──
  const handleSaveRule = async () => {
    if (!editingRule?.title || !editingRule?.content) return;
    const isNew = !editingRule.id;

    const res = await fetch("/api/admin/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "rules",
        action: isNew ? "create" : "update",
        data: editingRule,
      }),
    });

    if (res.ok) {
      setSuccessToast(`Rule ${isNew ? "added" : "updated"} successfully!`);
      setTimeout(() => setSuccessToast(null), 3000);
      setIsRuleModalOpen(false);
      setEditingRule(null);
      await loadData();
    }
  };

  const handleDeleteRule = async (id: string) => {
    if (!confirm("Are you sure you want to delete this rule?")) return;
    const res = await fetch("/api/admin/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "rules",
        action: "delete",
        data: { id },
      }),
    });
    if (res.ok) {
      setSuccessToast("Rule removed.");
      setTimeout(() => setSuccessToast(null), 3000);
      await loadData();
    }
  };

  const handleSaveAnnouncement = async () => {
    if (!editingAnn?.title || !editingAnn?.summary) return;
    const isNew = !editingAnn.id;

    const res = await fetch("/api/admin/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "announcements",
        action: isNew ? "create" : "update",
        data: {
          ...editingAnn,
          date: editingAnn.date || new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
        },
      }),
    });

    if (res.ok) {
      setSuccessToast(`Announcement ${isNew ? "published" : "updated"}!`);
      setTimeout(() => setSuccessToast(null), 3000);
      setIsAnnModalOpen(false);
      setEditingAnn(null);
      await loadData();
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!confirm("Delete this announcement?")) return;
    const res = await fetch("/api/admin/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "announcements",
        action: "delete",
        data: { id },
      }),
    });
    if (res.ok) {
      setSuccessToast("Announcement deleted.");
      setTimeout(() => setSuccessToast(null), 3000);
      await loadData();
    }
  };

  const handleSaveMember = async () => {
    if (!editingMember?.name || !editingMember?.role) return;
    const isNew = !editingMember.id;

    const res = await fetch("/api/admin/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "committee",
        action: isNew ? "create" : "update",
        data: {
          ...editingMember,
          image: editingMember.image || "/Images/DCS Sports society Logo.jpg",
        },
      }),
    });

    if (res.ok) {
      setSuccessToast(`Committee member ${isNew ? "added" : "updated"}!`);
      setTimeout(() => setSuccessToast(null), 3000);
      setIsMemberModalOpen(false);
      setEditingMember(null);
      await loadData();
    }
  };

  const handleDeleteMember = async (id: string) => {
    if (!confirm("Remove this committee member?")) return;
    const res = await fetch("/api/admin/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "committee",
        action: "delete",
        data: { id },
      }),
    });
    if (res.ok) {
      setSuccessToast("Member removed.");
      setTimeout(() => setSuccessToast(null), 3000);
      await loadData();
    }
  };

  const handleSaveContact = async () => {
    const res = await fetch("/api/admin/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "contact",
        action: "update",
        data: contact,
      }),
    });
    if (res.ok) {
      setSuccessToast("Contact information & society details saved successfully!");
      setTimeout(() => setSuccessToast(null), 3000);
    }
  };

  // ── Champions CRUD Handlers ──
  const handleSaveChampion = async () => {
    if (!editingChampion?.sportId || !editingChampion?.championClassId) {
      alert("Please select a sport and champion team.");
      return;
    }
    const isNew = !editingChampion.id;
    try {
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "champions",
          action: isNew ? "create" : "update",
          data: {
            ...editingChampion,
            year: Number(editingChampion.year) || 2025,
            gender: editingChampion.gender || "male",
          },
        }),
      });
      if (res.ok) {
        setSuccessToast(isNew ? "Champion record added!" : "Champion record updated!");
        setTimeout(() => setSuccessToast(null), 3000);
        setIsChampionModalOpen(false);
        setEditingChampion(null);
        await loadData();
      } else {
        alert("Failed to save champion record.");
      }
    } catch {
      alert("Error saving champion record.");
    }
  };

  const handleDeleteChampion = async (id: string) => {
    if (!confirm("Are you sure you want to remove this champion record?")) return;
    try {
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "champions",
          action: "delete",
          data: { id },
        }),
      });
      if (res.ok) {
        setSuccessToast("Champion record removed.");
        setTimeout(() => setSuccessToast(null), 3000);
        await loadData();
      }
    } catch {
      alert("Error deleting champion record.");
    }
  };

  // ── Gallery CRUD Handlers ──
  const handleSaveGalleryItem = async () => {
    if (!editingGalleryItem?.label) {
      alert("Please provide a moment label.");
      return;
    }
    try {
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "gallery",
          action: "create",
          data: {
            label: editingGalleryItem.label,
            sport: editingGalleryItem.sport || "cricket",
            color: editingGalleryItem.color || "#1A6FBF",
          },
        }),
      });
      if (res.ok) {
        setSuccessToast("Moment photo added to gallery!");
        setTimeout(() => setSuccessToast(null), 3000);
        setIsGalleryModalOpen(false);
        setEditingGalleryItem(null);
        await loadData();
      }
    } catch {
      alert("Error saving gallery item.");
    }
  };

  const handleDeleteGalleryItem = async (id: string) => {
    if (!confirm("Remove this tournament moment?")) return;
    try {
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "gallery",
          action: "delete",
          data: { id },
        }),
      });
      if (res.ok) {
        setSuccessToast("Moment removed from gallery.");
        setTimeout(() => setSuccessToast(null), 3000);
        await loadData();
      }
    } catch {
      alert("Error removing gallery item.");
    }
  };

  // ── Tournament Schedule & Pool Actions ──
  const handleGenerateSchedule = async () => {
    if (!confirm(`Generate a ${tournament.days}-day schedule from the saved tournament settings? All finals will be scheduled on Day ${tournament.days}, and no other matches will be placed on that day.`)) return;
    if (!(await handleSaveTournament())) return;
    setIsGeneratingSchedule(true);
    try {
      const res = await fetch("/api/admin/schedule/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const d = await res.json();
      if (!res.ok) {
        alert(d.error || "Failed to generate schedule");
        return;
      }
      setSuccessToast(`Private draft schedule generated with ${d.count} fixtures. It will be public only after you publish the tournament live.`);
      setTimeout(() => setSuccessToast(null), 4000);
      await loadData();
      setActiveTab("matches");
    } catch (err: unknown) {
      alert("Error generating schedule: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsGeneratingSchedule(false);
    }
  };

  const handleAddClassPoolEntry = async () => {
    try {
      const res = await fetch("/api/admin/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program: newClassProgram,
          semester: Number(newClassSemester),
          section: newClassSection,
        }),
      });
      const d = await res.json();
      if (res.ok) {
        setSuccessToast(`Class ${d.class.name} added to pool!`);
        setTimeout(() => setSuccessToast(null), 3000);
        setShowAddClassModal(false);
        await loadData();
      } else {
        alert(d.error || "Failed to add class");
      }
    } catch (e: unknown) {
      alert((e instanceof Error ? e.message : String(e)) || "Failed to add class");
    }
  };

  const handleDeleteClassPoolEntry = async (id: string, name: string) => {
    if (!confirm(`Delete class ${name} from pool?`)) return;
    try {
      const res = await fetch("/api/admin/classes", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        setSuccessToast(`Class removed from pool.`);
        setTimeout(() => setSuccessToast(null), 3000);
        await loadData();
      }
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : String(e));
    }
  };

  const handleAddClassRep = async () => {
    if (!newRepName.trim() || !newRepClassId) {
      alert("Representative name and class are required.");
      return;
    }
    try {
      const res = await fetch("/api/admin/reps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newRepName.trim(),
          classId: newRepClassId,
          sportIds: newRepSports,
        }),
      });
      const d = await res.json();
      if (res.ok) {
        setGeneratedRepCredentials({
          name: d.rep.name,
          email: d.rep.email,
          password: d.rep.password,
          classId: d.rep.classId,
        });
        setShowAddRepModal(false);
        setNewRepName("");
        await loadData();
      } else {
        alert(d.error || "Failed to add representative");
      }
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : String(e));
    }
  };

  const handleDeleteClassRep = async (id: string, name: string) => {
    if (!confirm(`Revoke representative account for ${name}?`)) return;
    try {
      const res = await fetch("/api/admin/reps", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        setSuccessToast(`Representative account revoked.`);
        setTimeout(() => setSuccessToast(null), 3000);
        await loadData();
      }
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : String(e));
    }
  };

  // ── Squads Actions ──
  const currentSelectedTeamId = `${selectedSquadClass}-${selectedSquadGender === "male" ? "m" : "f"}`;
  const activeSquad = useMemo(() => {
    return squads.find((s) => s.teamId === currentSelectedTeamId && s.sportId === selectedSquadSport) || null;
  }, [squads, currentSelectedTeamId, selectedSquadSport]);

  const handleCreateSquad = async () => {
    const res = await fetch("/api/admin/squads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_squad",
        teamId: currentSelectedTeamId,
        sportId: selectedSquadSport,
        squad: {
          captain: newSquadCaptain || "Captain TBD",
          viceCaptain: newSquadViceCaptain || "",
          manager: newSquadManager || "",
          players: [],
        },
      }),
    });

    if (res.ok) {
      setSuccessToast(`Squad created for ${currentSelectedTeamId.toUpperCase()} in ${selectedSquadSport}!`);
      setTimeout(() => setSuccessToast(null), 3000);
      setShowAddSquadModal(false);
      setNewSquadCaptain("");
      setNewSquadViceCaptain("");
      setNewSquadManager("");
      await loadData();
    }
  };

  const handleDeleteSquad = async (teamId: string, sportId: string) => {
    if (!confirm(`Are you sure you want to delete squad ${teamId} in ${sportId}?`)) return;

    const res = await fetch(`/api/admin/squads?teamId=${teamId}&sportId=${sportId}`, {
      method: "DELETE",
    });

    if (res.ok) {
      setSuccessToast("Squad deleted.");
      setTimeout(() => setSuccessToast(null), 3000);
      await loadData();
    }
  };

  const handleAddPlayer = async () => {
    if (!showAddPlayerModal || !newPlayerName.trim() || !newPlayerRollNo.trim()) return;

    const res = await fetch("/api/admin/squads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_player",
        teamId: showAddPlayerModal.teamId,
        sportId: showAddPlayerModal.sportId,
        player: {
          name: newPlayerName.trim(),
          rollNo: newPlayerRollNo.trim(),
          position: newPlayerPosition.trim(),
        },
      }),
    });

    if (res.ok) {
      setSuccessToast(`Player ${newPlayerName} added to roster!`);
      setTimeout(() => setSuccessToast(null), 3000);
      setShowAddPlayerModal(null);
      setNewPlayerName("");
      setNewPlayerRollNo("");
      await loadData();
    }
  };

  const handleRemovePlayer = async (teamId: string, sportId: string, rollNo: string, playerName: string) => {
    if (!confirm(`Remove player ${playerName} (${rollNo}) from roster?`)) return;

    const res = await fetch("/api/admin/squads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "remove_player",
        teamId,
        sportId,
        playerRollNo: rollNo,
      }),
    });

    if (res.ok) {
      setSuccessToast(`Player ${playerName} removed.`);
      setTimeout(() => setSuccessToast(null), 3000);
      await loadData();
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-amber-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-300 font-medium">Loading DCS Admin Control Center...</p>
        </div>
      </div>
    );
  }

      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 pb-20">
          {/* Top Banner / Hero Header */}
          <div className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md sticky top-0 z-30">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Image
                  src="/Images/DCS Sports society Logo.jpg"
                  alt="DCS Sports Society"
                  width={44}
                  height={44}
                  className="rounded-xl object-cover ring-2 ring-amber-400/40"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-xl font-black text-white tracking-tight">DCS Sports Gala</h1>
                    <span className="px-2.5 py-0.5 text-xs font-black rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      ADMIN COMMAND CENTER
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">NTU Faisalabad · Complete Tournament & Society Control</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Link
                  href="/scorer"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-600/30 transition-all flex items-center gap-1.5"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Umpire Panel View
                </Link>
                <Link
                  href="/"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 transition-all"
                >
                  Public Portal
                </Link>
              </div>
            </div>
          </div>

          <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
            {/* Toast */}
            {successToast && (
              <div className="mb-6 p-4 rounded-xl bg-emerald-950/90 border border-emerald-500/40 text-emerald-200 text-sm flex items-center justify-between shadow-2xl">
                <div className="flex items-center gap-2">
                  <span className="text-lg">✓</span>
                  <span>{successToast}</span>
                </div>
                <button onClick={() => setSuccessToast(null)} className="text-emerald-400 hover:text-white">✕</button>
              </div>
            )}

            {/* Generated Credentials Popup Alert */}
            {generatedCredentials && (
              <div className="mb-8 p-6 rounded-2xl bg-gradient-to-r from-amber-500/20 via-slate-900 to-amber-500/20 border-2 border-amber-400 shadow-2xl relative">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-amber-400 text-slate-950 uppercase tracking-wider">
                      🎉 New Umpire Registered & Credentials Generated!
                    </span>
                    <h3 className="text-lg font-black text-white mt-2">
                      Official Account for {generatedCredentials.name}
                    </h3>
                    <p className="text-xs text-slate-300 mt-1">
                      Share these login credentials with the umpire. They can login at <code className="bg-slate-950 px-1.5 py-0.5 rounded text-amber-300">/auth/login</code> and immediately manage their assigned fixtures in the Umpire Console.
                    </p>
                  </div>
                  <button
                    onClick={() => setGeneratedCredentials(null)}
                    className="text-slate-400 hover:text-white text-lg font-bold"
                  >
                    ✕
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-950/90 p-4 rounded-xl border border-slate-800">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Generated Email ID:
                    </span>
                    <div className="font-mono text-sm font-bold text-amber-300 flex items-center justify-between">
                      <span>{generatedCredentials.email}</span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(generatedCredentials.email);
                          alert("Email copied!");
                        }}
                        className="text-xs bg-slate-800 px-2 py-1 rounded hover:bg-slate-700 text-slate-200"
                      >
                        Copy Email
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Generated Secure Password:
                    </span>
                    <div className="font-mono text-sm font-bold text-emerald-400 flex items-center justify-between">
                      <span>{generatedCredentials.password}</span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(generatedCredentials.password);
                          alert("Password copied!");
                        }}
                        className="text-xs bg-slate-800 px-2 py-1 rounded hover:bg-slate-700 text-slate-200"
                      >
                        Copy Password
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <button
                    onClick={() => {
                      const txt = `NTU DCS Sports Gala - Umpire Credentials:\nName: ${generatedCredentials.name}\nEmail: ${generatedCredentials.email}\nPassword: ${generatedCredentials.password}\nLogin URL: http://localhost:3000/auth/login`;
                      navigator.clipboard.writeText(txt);
                      alert("Full credentials text copied to clipboard!");
                    }}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs shadow-md transition-all active:scale-95"
                  >
                    📋 Copy All Login Details
                  </button>
                </div>
              </div>
            )}

            {/* Generated Class Rep Credentials Popup Alert */}
            {generatedRepCredentials && (
              <div className="mb-8 p-6 rounded-2xl bg-gradient-to-r from-blue-500/20 via-slate-900 to-blue-500/20 border-2 border-blue-400 shadow-2xl relative">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-blue-400 text-slate-950 uppercase tracking-wider">
                      🎉 Class Representative Account Created!
                    </span>
                    <h3 className="text-lg font-black text-white mt-2">
                      Representative Account for {generatedRepCredentials.name} ({generatedRepCredentials.classId.toUpperCase()})
                    </h3>
                    <p className="text-xs text-slate-300 mt-1">
                      Share these login credentials with the Class Representative. They can login at <code className="bg-slate-950 px-1.5 py-0.5 rounded text-blue-300">/auth/login</code> and will be taken directly to their Class Squads portal.
                    </p>
                  </div>
                  <button
                    onClick={() => setGeneratedRepCredentials(null)}
                    className="text-slate-400 hover:text-white text-lg font-bold"
                  >
                    ✕
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-950/90 p-4 rounded-xl border border-slate-800">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Generated Rep Email ID:
                    </span>
                    <div className="font-mono text-sm font-bold text-blue-300 flex items-center justify-between">
                      <span>{generatedRepCredentials.email}</span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(generatedRepCredentials.email);
                          alert("Rep Email copied!");
                        }}
                        className="text-xs bg-slate-800 px-2 py-1 rounded hover:bg-slate-700 text-slate-200"
                      >
                        Copy Email
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Generated Secure Password:
                    </span>
                    <div className="font-mono text-sm font-bold text-blue-300 flex items-center justify-between">
                      <span>{generatedRepCredentials.password}</span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(generatedRepCredentials.password);
                          alert("Rep Password copied!");
                        }}
                        className="text-xs bg-slate-800 px-2 py-1 rounded hover:bg-slate-700 text-slate-200"
                      >
                        Copy Password
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <button
                    onClick={() => {
                      const txt = `NTU DCS Sports Gala - Class Rep Credentials:\nName: ${generatedRepCredentials.name}\nClass: ${generatedRepCredentials.classId.toUpperCase()}\nEmail: ${generatedRepCredentials.email}\nPassword: ${generatedRepCredentials.password}\nLogin URL: http://localhost:3000/auth/login`;
                      navigator.clipboard.writeText(txt);
                      alert("Full rep credentials text copied to clipboard!");
                    }}
                    className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-slate-950 font-bold rounded-xl text-xs shadow-md transition-all active:scale-95"
                  >
                    📋 Copy All Login Details
                  </button>
                </div>
              </div>
            )}

            {/* ── TOURNAMENT CONTROL CENTER CARD (Admin Live / Coming Soon Switcher) ── */}
            <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-slate-800 border-2 border-slate-700/80 rounded-3xl p-5 sm:p-6 mb-8 shadow-xl">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🏆</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Tournament Control Center
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider ${tournament.status === "live"
                              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                              : tournament.status === "upcoming"
                                ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                                : "bg-slate-700 text-slate-300"
                            }`}
                        >
                          {tournament.status === "live"
                            ? "🟢 LIVE (Schedule Visible to Students)"
                            : tournament.status === "upcoming"
                              ? "🟡 UPCOMING (Students See 'Coming Soon')"
                              : "⚪ COMPLETED"}
                        </span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-black text-white mt-1">
                        {tournament.name}
                      </h2>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 pl-9">
                    <span>📅 <strong className="text-slate-200">{tournament.startDate} to {tournament.endDate}</strong></span>
                    <span>⏰ <strong className="text-slate-200">{formatTournamentTime(tournament.dayStartTime)} – {formatTournamentTime(tournament.dayEndTime)} daily</strong></span>
                    <span>📍 <strong className="text-slate-200">{tournament.venue}</strong></span>
                    <span>🎓 <strong className="text-slate-200">Session: {tournament.session}</strong></span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pl-9 md:pl-0">
                  {tournament.status === "live" ? (
                    <button
                      disabled={savingTournament}
                      onClick={() => handleSaveTournament("upcoming")}
                      className="px-4 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-bold rounded-xl text-xs transition-all shadow-sm active:scale-95 flex items-center gap-2"
                    >
                      <span>⏳</span>
                      <span>Set to Coming Soon</span>
                    </button>
                  ) : (
                    <button
                    disabled={savingTournament || matches.length === 0}
                      title={matches.length === 0 ? "Generate a current schedule before publishing the tournament." : undefined}
                      onClick={() => handleSaveTournament("live")}
                      className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold rounded-xl text-xs transition-all shadow-lg active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 flex items-center gap-2"
                    >
                      <span>🚀</span>
                      <span>Make Tournament Live Now</span>
                    </button>
                  )}

                  <button
                    onClick={() => setActiveTab("tournament")}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold rounded-xl text-xs transition-all shadow-sm"
                  >
                    ⚙️ Tournament Settings
                  </button>
                </div>
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 shadow-lg">
                <p className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  {tournament.status === "live" ? "Total Fixtures" : "Draft Fixtures"}
                </p>
                <p className="text-3xl font-extrabold text-white mt-1">{stats.total}</p>
                <p className="text-xs text-slate-500 mt-1">
                  {tournament.status === "live" ? "Across configured sports" : "Private until the tournament is live"}
                </p>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 shadow-lg">
                <p className="text-xs uppercase tracking-wider text-amber-400 font-semibold">Umpires Assigned</p>
                <p className="text-3xl font-extrabold text-amber-300 mt-1">{stats.assigned}</p>
                <p className="text-xs text-slate-500 mt-1">{stats.total - stats.assigned} unassigned</p>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 shadow-lg">
                <p className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">Live Broadcasts</p>
                <p className="text-3xl font-extrabold text-emerald-300 mt-1 flex items-center gap-2">
                  {stats.live}
                  {stats.live > 0 && <span className="w-3 h-3 rounded-full bg-emerald-500 animate-ping" />}
                </p>
                <p className="text-xs text-slate-500 mt-1">Simultaneous active games</p>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 shadow-lg">
                <p className="text-xs uppercase tracking-wider text-sky-400 font-semibold">Completed</p>
                <p className="text-3xl font-extrabold text-sky-300 mt-1">{stats.finished}</p>
                <p className="text-xs text-slate-500 mt-1">With winner/loser saved</p>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex gap-2 overflow-x-auto border-b border-slate-800 mb-6 pb-2 scrollbar-thin">
              <button
                onClick={() => setActiveTab("tournament")}
                className={`px-4 py-2 font-bold text-xs uppercase tracking-wider rounded-xl transition-all whitespace-nowrap ${activeTab === "tournament"
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
              >
                🏆 Tournament Status
              </button>
              <button
                onClick={() => setActiveTab("classes")}
                className={`px-4 py-2 font-bold text-xs uppercase tracking-wider rounded-xl transition-all whitespace-nowrap ${activeTab === "classes"
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
              >
                🏛️ Class Pool ({classPool.length})
              </button>
              <button
                onClick={() => setActiveTab("reps")}
                className={`px-4 py-2 font-bold text-xs uppercase tracking-wider rounded-xl transition-all whitespace-nowrap ${activeTab === "reps"
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
              >
                👤 Class Reps ({classReps.length})
              </button>
              <button
                onClick={() => setActiveTab("matches")}
                className={`px-4 py-2 font-bold text-xs uppercase tracking-wider rounded-xl transition-all whitespace-nowrap ${activeTab === "matches"
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
              >
                {tournament.status === "live" ? "Matches & Assignments" : "Draft Schedule & Assignments"} ({matches.length})
              </button>
              <button
                onClick={() => setActiveTab("umpires")}
                className={`px-4 py-2 font-bold text-xs uppercase tracking-wider rounded-xl transition-all whitespace-nowrap ${activeTab === "umpires"
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
              >
                Umpires & Scorers ({umpires.length})
              </button>
              <button
                onClick={() => setActiveTab("rules")}
                className={`px-4 py-2 font-bold text-xs uppercase tracking-wider rounded-xl transition-all whitespace-nowrap ${activeTab === "rules"
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
              >
                Rules & Directives ({rules.length})
              </button>
              <button
                onClick={() => setActiveTab("announcements")}
                className={`px-4 py-2 font-bold text-xs uppercase tracking-wider rounded-xl transition-all whitespace-nowrap ${activeTab === "announcements"
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
              >
                Announcements ({announcements.length})
              </button>
              <button
                onClick={() => setActiveTab("committee")}
                className={`px-4 py-2 font-bold text-xs uppercase tracking-wider rounded-xl transition-all whitespace-nowrap ${activeTab === "committee"
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
              >
                About & Committee ({committee.length})
              </button>
              <button
                onClick={() => setActiveTab("contact")}
                className={`px-4 py-2 font-bold text-xs uppercase tracking-wider rounded-xl transition-all whitespace-nowrap ${activeTab === "contact"
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
              >
                Contact Details
              </button>
              <button
                onClick={() => setActiveTab("squads")}
                className={`px-4 py-2 font-bold text-xs uppercase tracking-wider rounded-xl transition-all whitespace-nowrap ${activeTab === "squads"
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
              >
                Squads & Rosters ({squads.length})
              </button>
              <button
                onClick={() => setActiveTab("champions")}
                className={`px-4 py-2 font-bold text-xs uppercase tracking-wider rounded-xl transition-all whitespace-nowrap ${activeTab === "champions"
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
              >
                🏆 Champions & Roll of Honour ({champions.length})
              </button>
              <button
                onClick={() => setActiveTab("gallery")}
                className={`px-4 py-2 font-bold text-xs uppercase tracking-wider rounded-xl transition-all whitespace-nowrap ${activeTab === "gallery"
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
              >
                📸 Gala Moments & Photos ({gallery.length})
              </button>
            </div>

            {/* ── TAB 0: TOURNAMENT LIFE CYCLE & CONFIGURATION ── */}
            {activeTab === "tournament" && (
              <div className="space-y-6">
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-6">
                    <div>
                      <h3 className="text-xl font-bold text-white flex items-center gap-2">
                        <span>🏆</span> Tournament Life Cycle & Public Visibility
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Control tournament edition details and whether the schedule is published live to students or displayed as Coming Soon.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        disabled={savingTournament || (tournament.status !== "live" && matches.length === 0)}
                        title={matches.length === 0 ? "Generate a current schedule before publishing the tournament." : undefined}
                        onClick={() => handleSaveTournament(tournament.status === "live" ? "upcoming" : "live")}
                        className={`px-4 py-2 rounded-xl text-xs font-bold transition shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${tournament.status === "live"
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30"
                            : "bg-emerald-500 text-slate-950 hover:bg-emerald-400 font-extrabold"
                          }`}
                      >
                        {tournament.status === "live" ? "⏳ Set to Coming Soon" : "🚀 Launch & Go Live Now"}
                      </button>
                    </div>
                  </div>

                  {/* Dynamic Schedule Engine Card */}
                  <div className="bg-gradient-to-r from-amber-500/15 via-slate-950 to-amber-500/15 border-2 border-amber-400/50 rounded-2xl p-5 mb-6 shadow-xl">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400 text-slate-950">
                          ⚡ Dynamic Tournament Engine
                        </span>
                        <h4 className="text-base font-black text-white mt-1.5 flex items-center gap-2">
                          Generate Clash-Free Single-Elimination Schedule
                        </h4>
                        <p className="text-xs text-slate-300 mt-1 max-w-xl leading-relaxed">
                          Builds fixtures from the saved tournament days and each day&apos;s configured time window, then schedules the finals on the configured final day. The draft remains private until you publish the tournament live.
                        </p>
                      </div>
                      <button
                        disabled={isGeneratingSchedule}
                        onClick={handleGenerateSchedule}
                        className="px-6 py-3 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black rounded-xl text-xs shadow-lg transition-all active:scale-95 disabled:opacity-50 whitespace-nowrap flex items-center gap-2"
                      >
                        <span>⚡</span>
                        <span>{isGeneratingSchedule ? "Generating Schedule..." : "Generate Dynamic Schedule Now"}</span>
                      </button>
                    </div>
                  </div>

                  {/* Status Radio / Buttons */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    <div
                      onClick={() => setTournament({ ...tournament, status: "upcoming" })}
                      className={`cursor-pointer rounded-2xl p-4 border transition-all ${tournament.status === "upcoming"
                          ? "bg-amber-500/10 border-amber-400/80 shadow-md ring-1 ring-amber-400"
                          : "bg-slate-950/60 border-slate-800 hover:border-slate-700"
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xl">⏳</span>
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                          Default Draft State
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-white mt-3">Upcoming / Coming Soon</h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Students visiting the portal see a prominent &ldquo;Tournament Coming Soon&rdquo; notice with dates. Public schedule is locked until launch.
                      </p>
                    </div>

                    <div
                      onClick={() => setTournament({ ...tournament, status: "live" })}
                      className={`cursor-pointer rounded-2xl p-4 border transition-all ${tournament.status === "live"
                          ? "bg-emerald-500/10 border-emerald-400/80 shadow-md ring-1 ring-emerald-400"
                          : "bg-slate-950/60 border-slate-800 hover:border-slate-700"
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xl">🟢</span>
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                          Active
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-white mt-3">Live & Publicly Active</h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Full match schedule, real-time court scoring, umpire calls, and live broadcasts are live and accessible to all students.
                      </p>
                    </div>

                    <div
                      onClick={() => setTournament({ ...tournament, status: "completed" })}
                      className={`cursor-pointer rounded-2xl p-4 border transition-all ${tournament.status === "completed"
                          ? "bg-sky-500/10 border-sky-400/80 shadow-md ring-1 ring-sky-400"
                          : "bg-slate-950/60 border-slate-800 hover:border-slate-700"
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xl">🏆</span>
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300">
                          Concluded
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-white mt-3">Tournament Concluded</h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Gala has concluded. Final results, hall of fame, and trophy winners are permanently archived.
                      </p>
                    </div>
                  </div>

                  {/* Tournament Config Form */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Tournament Name
                      </label>
                      <input
                        type="text"
                        value={tournament.name}
                        onChange={(e) => setTournament({ ...tournament, name: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                        placeholder="e.g. NTU DCS Annual Sports Gala 2026"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Academic Session / Cohort
                      </label>
                      <input
                        type="text"
                        value={tournament.session}
                        onChange={(e) => setTournament({ ...tournament, session: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                        placeholder="e.g. Fall 2026 / 2026-2027"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Tournament Start Date
                      </label>
                      <input
                        type="date"
                        value={tournament.startDate}
                        onChange={(e) => setTournament({
                          ...tournament,
                          startDate: e.target.value,
                          endDate: getTournamentEndDate(e.target.value, tournament.days),
                        })}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Number of Tournament Days
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={30}
                        value={tournament.days}
                        onChange={(e) => {
                          const days = Number(e.target.value);
                          if (!Number.isInteger(days) || days < 2 || days > 30) return;
                          setTournament({
                            ...tournament,
                            days,
                            endDate: getTournamentEndDate(tournament.startDate, days),
                            dayTimings: Array.from({ length: days }, (_, index) => ({
                              day: index + 1,
                              startTime: tournament.dayTimings[index]?.startTime ?? tournament.dayStartTime,
                              endTime: tournament.dayTimings[index]?.endTime ?? tournament.dayEndTime,
                            })),
                          });
                        }}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                      <p className="mt-1 text-xs text-slate-500">
                        Day {tournament.days} is reserved for finals.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Tournament End Date (Finals Day)
                      </label>
                      <input
                        type="date"
                        value={getTournamentEndDate(tournament.startDate, tournament.days)}
                        readOnly
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <fieldset className="md:col-span-2 rounded-xl border border-slate-700 p-4">
                      <legend className="px-2 text-xs font-semibold text-slate-300">
                        Daily tournament windows
                      </legend>
                      <div className="space-y-3">
                        {tournament.dayTimings.map((timing, index) => (
                          <div
                            key={timing.day}
                            className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_1fr] sm:items-center"
                          >
                            <span className="text-sm font-semibold text-slate-200">
                              Day {timing.day}
                            </span>
                            <label className="text-xs text-slate-400">
                              Start time
                              <input
                                type="time"
                                value={timing.startTime}
                                onChange={(event) => {
                                  const dayTimings = [...tournament.dayTimings];
                                  dayTimings[index] = { ...timing, startTime: event.target.value };
                                  setTournament({ ...tournament, dayTimings });
                                }}
                                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                              />
                            </label>
                            <label className="text-xs text-slate-400">
                              End time
                              <input
                                type="time"
                                value={timing.endTime}
                                onChange={(event) => {
                                  const dayTimings = [...tournament.dayTimings];
                                  dayTimings[index] = { ...timing, endTime: event.target.value };
                                  setTournament({ ...tournament, dayTimings });
                                }}
                                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                              />
                            </label>
                          </div>
                        ))}
                      </div>
                      <p className="mt-3 text-xs text-slate-500">
                        Schedule generation uses each day&apos;s configured window. Matches that cannot fit cause generation to fail instead of being forced into an invalid slot.
                      </p>
                    </fieldset>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Main Venue
                      </label>
                      <input
                        type="text"
                        value={tournament.venue}
                        onChange={(e) => setTournament({ ...tournament, venue: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                        placeholder="e.g. NTU Main Sports Complex & Grounds"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Public Announcement Notice (Shown on Student Header & Schedule)
                      </label>
                      <input
                        type="text"
                        value={tournament.announcementNotice}
                        onChange={(e) => setTournament({ ...tournament, announcementNotice: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                        placeholder="e.g. Official schedule and brackets are finalized. Report to grounds 15 mins before match."
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Tournament Overview & Description
                      </label>
                      <textarea
                        rows={2}
                        value={tournament.description}
                        onChange={(e) => setTournament({ ...tournament, description: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                        placeholder="Describe tournament sports, student cohorts, clash-free scheduling rules..."
                      />
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5">
                    <div className="text-xs text-slate-400">
                      Status changes take effect immediately across all student pages.
                    </div>
                    <button
                      disabled={savingTournament}
                      onClick={() => handleSaveTournament()}
                      className="px-6 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold rounded-xl text-sm shadow-md transition-all active:scale-95 disabled:opacity-50"
                    >
                      {savingTournament ? "Saving..." : "💾 Save Tournament Settings"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB: CLASS POOL MANAGEMENT ── */}
            {activeTab === "classes" && (
              <div className="space-y-6">
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-6">
                    <div>
                      <h3 className="text-xl font-bold text-white flex items-center gap-2">
                        <span>🏛️</span> Department Class Pool ({classPool.length})
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Manage departmental cohorts eligible for tournament participation. Selected pool classes will compete in sports brackets.
                      </p>
                    </div>
                    <button
                      onClick={() => setShowAddClassModal(true)}
                      className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl text-xs shadow-md transition-all active:scale-95 flex items-center gap-2 whitespace-nowrap"
                    >
                      <span>+</span>
                      <span>Add Class to Pool</span>
                    </button>
                  </div>

                  {/* Class Pool Cards Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                    {classPool.map((c) => (
                      <div
                        key={c.id}
                        className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 transition flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-800 text-amber-300">
                              {c.program}
                            </span>
                            <button
                              onClick={() => handleDeleteClassPoolEntry(c.id, c.name)}
                              className="text-slate-500 hover:text-red-400 text-xs font-bold"
                              title="Remove from pool"
                            >
                              ✕
                            </button>
                          </div>
                          <h4 className="font-extrabold text-sm text-white">{c.name}</h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Sem {c.semester} · Sec {c.section}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Add Class Modal */}
                {showAddClassModal && (
                  <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 w-full max-w-md shadow-2xl">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-bold text-white">Add Class to Department Pool</h3>
                        <button
                          onClick={() => setShowAddClassModal(false)}
                          className="text-slate-400 hover:text-white"
                        >
                          ✕
                        </button>
                      </div>

                      <div className="space-y-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">
                            Degree Program
                          </label>
                          <select
                            value={newClassProgram}
                            onChange={(e) => setNewClassProgram(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                          >
                            <option value="BSCS">BSCS (Computer Science)</option>
                            <option value="SE">SE (Software Engineering)</option>
                            <option value="AI">AI (Artificial Intelligence)</option>
                            <option value="CET">CET (Computational Engineering)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">
                            Semester (Number)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={8}
                            value={newClassSemester}
                            onChange={(e) => setNewClassSemester(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">
                            Section Letter
                          </label>
                          <input
                            type="text"
                            maxLength={2}
                            value={newClassSection}
                            onChange={(e) => setNewClassSection(e.target.value.toUpperCase())}
                            className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                            placeholder="e.g. A, B, C, D, E"
                          />
                        </div>
                      </div>

                      <div className="mt-6 flex justify-end gap-3">
                        <button
                          onClick={() => setShowAddClassModal(false)}
                          className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleAddClassPoolEntry}
                          className="px-5 py-2 bg-amber-400 text-slate-950 rounded-xl text-xs font-bold hover:bg-amber-300"
                        >
                          Add Class
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── TAB: CLASS REPRESENTATIVES ── */}
            {activeTab === "reps" && (
              <div className="space-y-6">
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-6">
                    <div>
                      <h3 className="text-xl font-bold text-white flex items-center gap-2">
                        <span>👤</span> Class Representatives & Squad Managers ({classReps.length})
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Create representative accounts with automatically generated login credentials. Reps submit team rosters for their cohort.
                      </p>
                    </div>
                    <button
                      onClick={() => setShowAddRepModal(true)}
                      className="px-5 py-2.5 bg-blue-500 hover:bg-blue-400 text-slate-950 font-bold rounded-xl text-xs shadow-md transition-all active:scale-95 flex items-center gap-2 whitespace-nowrap"
                    >
                      <span>+</span>
                      <span>Register Class Rep</span>
                    </button>
                  </div>

                  {/* Class Reps Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-slate-300">
                      <thead className="text-[11px] uppercase tracking-wider bg-slate-950 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-3 px-4">Representative</th>
                          <th className="py-3 px-4">Assigned Class</th>
                          <th className="py-3 px-4">Login Email ID</th>
                          <th className="py-3 px-4">Password</th>
                          <th className="py-3 px-4">Allowed Sports</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {classReps.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="text-center py-12 text-slate-500">
                              No class representatives registered yet. Click &quot;Register Class Rep&quot; to create one.
                            </td>
                          </tr>
                        ) : (
                          classReps.map((rep) => (
                            <tr key={rep.id} className="hover:bg-slate-800/40">
                              <td className="py-3.5 px-4 font-bold text-white">
                                {rep.name}
                              </td>
                              <td className="py-3.5 px-4">
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                                  {rep.classId.toUpperCase()}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 font-mono text-xs text-amber-300">
                                {rep.email}
                              </td>
                              <td className="py-3.5 px-4 font-mono text-xs text-slate-300">
                                {rep.password}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="flex flex-wrap gap-1">
                                  {rep.sportIds.map((s) => (
                                    <span
                                      key={s}
                                      className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 font-medium capitalize"
                                    >
                                      {s}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-right">
                                <button
                                  onClick={() => {
                                    const text = `Representative: ${rep.name}\nClass: ${rep.classId.toUpperCase()}\nEmail: ${rep.email}\nPassword: ${rep.password}\nLogin URL: http://localhost:3000/auth/login`;
                                    navigator.clipboard.writeText(text);
                                    alert(`Login details for ${rep.name} copied to clipboard!`);
                                  }}
                                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg mr-2"
                                  title="Copy login info"
                                >
                                  📋 Copy
                                </button>
                                <button
                                  onClick={() => handleDeleteClassRep(rep.id, rep.name)}
                                  className="px-2.5 py-1 bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-medium rounded-lg"
                                  title="Revoke account"
                                >
                                  Revoke
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Add Class Rep Modal */}
                {showAddRepModal && (
                  <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 w-full max-w-lg shadow-2xl">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-bold text-white">Register Class Representative</h3>
                        <button
                          onClick={() => setShowAddRepModal(false)}
                          className="text-slate-400 hover:text-white"
                        >
                          ✕
                        </button>
                      </div>

                      <div className="space-y-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">
                            Representative Full Name *
                          </label>
                          <input
                            type="text"
                            value={newRepName}
                            onChange={(e) => setNewRepName(e.target.value)}
                            placeholder="e.g. Hamza Tariq"
                            className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-blue-400"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">
                            Assigned Class *
                          </label>
                          <select
                            value={newRepClassId}
                            onChange={(e) => setNewRepClassId(e.target.value)}
                            className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-blue-400"
                            required
                          >
                            <option value="">-- Select Class from Pool --</option>
                            {classPool.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} ({c.id})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-2">
                            Authorized Sports (Squad management permissions)
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            {["cricket", "football", "basketball", "badminton", "tugofwar", "tabletennis"].map((sp) => {
                              const checked = newRepSports.includes(sp);
                              return (
                                <label
                                  key={sp}
                                  className={`flex items-center gap-2 p-2 rounded-xl border text-xs cursor-pointer capitalize ${checked
                                      ? "bg-blue-500/10 border-blue-400 text-blue-200"
                                      : "bg-slate-950 border-slate-800 text-slate-400"
                                    }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      if (checked) {
                                        setNewRepSports(newRepSports.filter((s) => s !== sp));
                                      } else {
                                        setNewRepSports([...newRepSports, sp]);
                                      }
                                    }}
                                  />
                                  <span>{sp}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <div className="mt-6 flex justify-end gap-3">
                        <button
                          onClick={() => setShowAddRepModal(false)}
                          className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleAddClassRep}
                          className="px-5 py-2 bg-blue-500 text-slate-950 rounded-xl text-xs font-bold hover:bg-blue-400"
                        >
                          Generate Account & Password
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            {activeTab === "matches" && (
              <div>
                {tournament.status !== "live" && (
                  <div className="mb-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-5 py-4">
                    <p className="text-sm font-bold text-amber-300">Private draft schedule — not published</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      Admins can prepare fixtures and assign officials here. Students and public pages will not see any schedule or results until you publish this tournament live.
                    </p>
                  </div>
                )}
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 mb-6 flex flex-wrap gap-4 items-center justify-between">
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="text"
                      placeholder="Search teams, venue, match ID..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 w-64"
                    />

                    <select
                      value={selectedSport}
                      onChange={(e) => setSelectedSport(e.target.value)}
                      className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="all">All Sports</option>
                      {sportsList.map((sp) => (
                        <option key={sp} value={sp}>{sp}</option>
                      ))}
                    </select>

                    <select
                      value={selectedDay}
                      onChange={(e) => setSelectedDay(e.target.value)}
                      className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="all">All Days</option>
                      {Array.from({ length: tournament.days }, (_, index) => (
                        <option key={index + 1} value={String(index + 1)}>Day {index + 1}</option>
                      ))}
                    </select>
                  </div>

                  <div className="text-xs text-slate-400">
                    Showing <strong className="text-white">{filteredMatches.length}</strong> fixtures
                  </div>
                </div>

                <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-950/80 text-xs font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-800">
                          <th className="py-3.5 px-4">Match / Sport</th>
                          <th className="py-3.5 px-4">Teams</th>
                          <th className="py-3.5 px-4">Schedule</th>
                          <th className="py-3.5 px-4">Venue</th>
                          <th className="py-3.5 px-4">Assigned Umpire</th>
                          <th className="py-3.5 px-4">Status & Score</th>
                          <th className="py-3.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {filteredMatches.length === 0 && (
                          <tr>
                            <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-400">
                              {matches.length === 0 ? (
                                <div>
                                  <p>No current schedule has been generated for these tournament settings.</p>
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab("tournament")}
                                    className="mt-3 font-bold text-amber-300 hover:text-amber-200"
                                  >
                                    Configure the tournament and generate its schedule
                                  </button>
                                </div>
                              ) : (
                                "No fixtures match the selected filters."
                              )}
                            </td>
                          </tr>
                        )}
                        {filteredMatches.slice(0, 50).map((m) => {
                          const isAssigned = !!m.assignment?.umpireName;
                          return (
                            <tr key={m.id} className="hover:bg-slate-800/40 transition-colors">
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-white flex items-center gap-2">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full"
                                    style={{ backgroundColor: m.sportColor || "#1A6FBF" }}
                                  />
                                  {m.sportName}
                                </div>
                                <div className="text-xs text-slate-500 font-mono mt-0.5">
                                  {m.roundName} · {m.gender.toUpperCase()}
                                </div>
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="font-semibold text-slate-200">
                                  {m.homeTeamName}
                                  <span className="text-amber-400 text-xs font-bold mx-1.5">vs</span>
                                  {m.awayTeamName}
                                </div>
                                {m.winner && (
                                  <div className="text-xs text-amber-300 font-bold mt-0.5">
                                    🏆 Winner: {m.winner}
                                  </div>
                                )}
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="text-slate-200 font-medium">Day {m.day}</div>
                                <div className="text-xs text-slate-400">{m.startTimeFormatted}</div>
                              </td>

                              <td className="py-3.5 px-4 text-slate-300">{m.venueName}</td>

                              <td className="py-3.5 px-4">
                                {isAssigned ? (
                                  <div>
                                    <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                                      <span>👤</span>
                                      {m.assignment?.umpireName}
                                    </div>
                                    <div className="text-xs text-slate-400 truncate max-w-[180px]">
                                      {m.assignment?.task}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-950/60 text-red-400 border border-red-800/40">
                                    Unassigned
                                  </span>
                                )}
                              </td>

                              <td className="py-3.5 px-4">
                                {m.status === "live" ? (
                                  <div>
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                      LIVE
                                    </span>
                                    <div className="text-xs font-mono text-emerald-300 mt-1 font-bold">
                                      {m.liveState?.homeScore ?? 0} - {m.liveState?.awayScore ?? 0}
                                    </div>
                                  </div>
                                ) : m.status === "finished" ? (
                                  <div>
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-slate-800 text-slate-300">
                                      Finished
                                    </span>
                                    <div className="text-xs font-mono text-slate-400 mt-0.5">
                                      {m.score ? `${m.score.home} - ${m.score.away}` : "Recorded"}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-sky-950/60 text-sky-400 border border-sky-800/40">
                                    Scheduled
                                  </span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => openAssignModal(m)}
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition-all shadow-md active:scale-95"
                                  >
                                    {isAssigned ? "Edit" : "Assign"}
                                  </button>
                                  {/* Flaw Solved: Instant Unassign Button */}
                                  {isAssigned && (
                                    <button
                                      onClick={() => handleUnassign(m.id)}
                                      title="Unassign umpire from match"
                                      className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-red-950/80 hover:bg-red-900 text-red-300 border border-red-800/60 transition-all active:scale-95"
                                    >
                                      Unassign
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB 2: UMPIRES & SCORERS MANAGEMENT ── */}
            {activeTab === "umpires" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 p-5 rounded-2xl border border-slate-800">
                  <div>
                    <h2 className="text-lg font-bold text-white">Registered Match Umpires & Scorers</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Adding an umpire automatically generates official email login credentials and a secure password.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowAddUmpireModal(true)}
                    className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all active:scale-95"
                  >
                    <span>➕</span>
                    <span>Add Umpire (Auto-Gen Credentials)</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {umpires.map((u) => {
                    const assignedMatches = matches.filter(
                      (m) =>
                        m.assignment?.umpireEmail?.toLowerCase() === u.email.toLowerCase() ||
                        m.assignment?.umpireName?.toLowerCase() === u.name.toLowerCase()
                    );

                    return (
                      <div key={u.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <div className="w-10 h-10 rounded-full bg-amber-500/20 text-amber-300 font-bold flex items-center justify-center border border-amber-500/30 text-base">
                              {u.name.charAt(0)}
                            </div>
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-800 text-amber-400 border border-slate-700">
                              {u.role}
                            </span>
                          </div>

                          <h3 className="font-bold text-white text-base">{u.name}</h3>

                          <div className="mt-3 space-y-1.5 text-xs text-slate-300 bg-slate-950/80 p-3 rounded-xl border border-slate-800/80 font-mono">
                            <div>
                              <span className="text-slate-500 font-sans block text-[10px] uppercase font-bold">Email ID:</span>
                              <span className="text-amber-300 select-all">{u.email}</span>
                            </div>
                            {u.password && (
                              <div className="pt-1.5 border-t border-slate-800/80">
                                <span className="text-slate-500 font-sans block text-[10px] uppercase font-bold">Password:</span>
                                <span className="text-emerald-400 select-all font-bold">{u.password}</span>
                              </div>
                            )}
                            {u.phone && (
                              <div className="pt-1.5 border-t border-slate-800/80 text-[11px] text-slate-400 font-sans">
                                📞 {u.phone}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
                          <span className="text-slate-400">
                            Assigned: <strong className="text-white">{assignedMatches.length}</strong> matches
                          </span>
                          <button
                            onClick={() => handleDeleteUmpire(String(u.id), u.name)}
                            className="px-2.5 py-1 text-xs text-red-400 hover:text-red-300 hover:bg-red-950/50 rounded-lg transition-all"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── TAB 3: TOURNAMENT RULES & REGULATIONS ── */}
            {activeTab === "rules" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 p-5 rounded-2xl border border-slate-800">
                  <div>
                    <h2 className="text-lg font-bold text-white">Tournament Ground Rules & Sport Directives</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Rules and directives added here immediately reflect on the user platform and umpire consoles.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setEditingRule({ category: "General Rules", title: "", content: "" });
                      setIsRuleModalOpen(true);
                    }}
                    className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all active:scale-95"
                  >
                    <span>➕</span>
                    <span>Add New Rule / Directive</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {rules.map((r) => (
                    <div key={r.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/20">
                            {r.category} {r.sportId ? `· ${r.sportId.toUpperCase()}` : ""}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                setEditingRule(r);
                                setIsRuleModalOpen(true);
                              }}
                              className="text-xs text-slate-400 hover:text-amber-300"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteRule(r.id)}
                              className="text-xs text-red-400 hover:text-red-300"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                        <h3 className="font-bold text-white text-base mt-1">{r.title}</h3>
                        <p className="text-xs text-slate-300 mt-2 leading-relaxed whitespace-pre-wrap">{r.content}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ── TAB 4: ANNOUNCEMENTS & NOTICES ── */}
            {activeTab === "announcements" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 p-5 rounded-2xl border border-slate-800">
                  <div>
                    <h2 className="text-lg font-bold text-white">Public Announcements & Notice Board</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Announcements published here appear immediately on the normal user homepage and notice board.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setEditingAnn({ title: "", summary: "", category: "General", priority: "normal" });
                      setIsAnnModalOpen(true);
                    }}
                    className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all active:scale-95"
                  >
                    <span>➕</span>
                    <span>Post Announcement</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {announcements.map((a) => (
                    <div key={a.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-wrap items-center justify-between gap-4">
                      <div className="flex-1 min-w-[280px]">
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider bg-slate-800 text-amber-300">
                            {a.category || "General"}
                          </span>
                          {a.priority === "high" && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-red-950 text-red-400 border border-red-800/40">
                              Urgent
                            </span>
                          )}
                          <span className="text-xs text-slate-500 font-mono">{a.date}</span>
                        </div>
                        <h3 className="font-bold text-white text-base">{a.title}</h3>
                        <p className="text-xs text-slate-300 mt-1">{a.summary}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            setEditingAnn(a);
                            setIsAnnModalOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDeleteAnnouncement(a.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-950/80 hover:bg-red-900 text-red-300"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ── TAB 5: ABOUT & COMMITTEE MEMBERS ── */}
            {activeTab === "committee" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 p-5 rounded-2xl border border-slate-800">
                  <div>
                    <h2 className="text-lg font-bold text-white">Executive Committee Members & Society Info</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Update student leadership team and about info displayed on the public About page.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setEditingMember({ name: "", role: "", image: "", department: "Department of Computer Science" });
                      setIsMemberModalOpen(true);
                    }}
                    className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all active:scale-95"
                  >
                    <span>➕</span>
                    <span>Add Committee Member</span>
                  </button>
                </div>

                {/* Society About Mission Description Card */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
                  <h3 className="font-bold text-white text-sm mb-2">Society Mission & About Description</h3>
                  <textarea
                    rows={3}
                    value={contact.aboutDescription}
                    onChange={(e) => setContact({ ...contact, aboutDescription: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                  <div className="mt-3 flex justify-end">
                    <button
                      onClick={handleSaveContact}
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs"
                    >
                      Save Society Description
                    </button>
                  </div>
                </div>

                {/* Committee Members Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
                  {committee.map((m) => (
                    <div key={m.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex items-center gap-4">
                      <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-950 relative flex-shrink-0 border border-slate-700">
                        <Image
                          src={m.image || "/Images/DCS Sports society Logo.jpg"}
                          alt={m.name}
                          fill
                          className="object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-white text-sm truncate">{m.name}</h4>
                        <p className="text-xs text-amber-300 font-semibold truncate">{m.role}</p>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">{m.department || "DCS NTU"}</p>
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            onClick={() => {
                              setEditingMember(m);
                              setIsMemberModalOpen(true);
                            }}
                            className="text-[11px] font-bold text-slate-400 hover:text-white"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeleteMember(m.id)}
                            className="text-[11px] font-bold text-red-400 hover:text-red-300"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ── TAB 6: CONTACT DETAILS ── */}
            {activeTab === "contact" && (
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl max-w-3xl">
                <h2 className="text-lg font-black text-white mb-1">Official Society Contact Details</h2>
                <p className="text-xs text-slate-400 mb-6">
                  These details are published on the public user platform and contact page.
                </p>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      Official Email Address
                    </label>
                    <input
                      type="email"
                      value={contact.email}
                      onChange={(e) => setContact({ ...contact, email: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        WhatsApp Helpline Number
                      </label>
                      <input
                        type="text"
                        value={contact.whatsapp}
                        onChange={(e) => setContact({ ...contact, whatsapp: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Instagram Handle
                      </label>
                      <input
                        type="text"
                        value={contact.instagram}
                        onChange={(e) => setContact({ ...contact, instagram: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Phone / Extension
                      </label>
                      <input
                        type="text"
                        value={contact.phone}
                        onChange={(e) => setContact({ ...contact, phone: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Office Timings
                      </label>
                      <input
                        type="text"
                        value={contact.timings}
                        onChange={(e) => setContact({ ...contact, timings: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      Physical Office Desk Location
                    </label>
                    <textarea
                      rows={2}
                      value={contact.office}
                      onChange={(e) => setContact({ ...contact, office: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="pt-4 flex justify-end">
                    <button
                      onClick={handleSaveContact}
                      className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs shadow-lg transition-all active:scale-95"
                    >
                      Save & Publish Contact Details
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB 7: SQUADS & PLAYER ROSTERS ── */}
            {activeTab === "squads" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 p-5 rounded-2xl border border-slate-800">
                  <div>
                    <h2 className="text-lg font-bold text-white">Class Squads & Player Management</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Admin can add or remove complete team squads, and add or remove individual playing squad members.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowAddSquadModal(true)}
                    className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all active:scale-95"
                  >
                    <span>➕</span>
                    <span>Add Squad for Selected Team</span>
                  </button>
                </div>

                {/* Selector Toolbar */}
                <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800 flex flex-wrap gap-4 items-center">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Sport</label>
                    <select
                      value={selectedSquadSport}
                      onChange={(e) => setSelectedSquadSport(e.target.value)}
                      className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    >
                      {sportsListArray.map((sp) => (
                        <option key={sp.id} value={sp.id}>{sp.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Gender</label>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setSelectedSquadGender("male")}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold ${selectedSquadGender === "male"
                            ? "bg-amber-400 text-slate-950"
                            : "bg-slate-950 text-slate-400"
                          }`}
                      >
                        Men
                      </button>
                      <button
                        onClick={() => setSelectedSquadGender("female")}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold ${selectedSquadGender === "female"
                            ? "bg-amber-400 text-slate-950"
                            : "bg-slate-950 text-slate-400"
                          }`}
                      >
                        Women
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Class</label>
                    <select
                      value={selectedSquadClass}
                      onChange={(e) => setSelectedSquadClass(e.target.value)}
                      className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    >
                      {classesList.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="ml-auto text-xs text-slate-400 self-end pb-2">
                    Viewing Squad: <strong className="text-amber-300 uppercase">{currentSelectedTeamId}</strong>
                  </div>
                </div>

                {/* Active Squad Card & Roster */}
                {activeSquad ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
                    <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-800">
                      <div>
                        <h3 className="text-xl font-black text-white">
                          {selectedSquadClass.toUpperCase()} ({selectedSquadGender === "male" ? "Men" : "Women"}) — {selectedSquadSport.toUpperCase()}
                        </h3>
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-300">
                          <span>Captain: <strong className="text-amber-300">{activeSquad.captain}</strong></span>
                          {activeSquad.viceCaptain && <span>Vice-Captain: <strong className="text-slate-200">{activeSquad.viceCaptain}</strong></span>}
                          {activeSquad.manager && <span>Manager: <strong className="text-slate-200">{activeSquad.manager}</strong></span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setShowAddPlayerModal({ teamId: currentSelectedTeamId, sportId: selectedSquadSport })}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md"
                        >
                          <span>➕</span>
                          <span>Add Player</span>
                        </button>
                        <button
                          onClick={() => handleDeleteSquad(currentSelectedTeamId, selectedSquadSport)}
                          className="px-3.5 py-2 bg-red-950 hover:bg-red-900 text-red-300 border border-red-800/40 font-bold rounded-xl text-xs"
                        >
                          Delete Entire Squad
                        </button>
                      </div>
                    </div>

                    {/* Players Table */}
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                      Registered Squad Players ({activeSquad.players?.length || 0})
                    </h4>

                    {(!activeSquad.players || activeSquad.players.length === 0) ? (
                      <p className="text-xs text-slate-500 italic p-4 bg-slate-950 rounded-xl">No players in this roster yet. Click &quot;Add Player&quot; above.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm border-collapse">
                          <thead>
                            <tr className="bg-slate-950 text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-800">
                              <th className="py-2.5 px-4">#</th>
                              <th className="py-2.5 px-4">Player Name</th>
                              <th className="py-2.5 px-4">Roll Number</th>
                              <th className="py-2.5 px-4">Playing Role</th>
                              <th className="py-2.5 px-4 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/60">
                            {activeSquad.players.map((p, idx) => (
                              <tr key={p.rollNo || idx} className="hover:bg-slate-800/40">
                                <td className="py-2.5 px-4 font-mono text-slate-500">{idx + 1}</td>
                                <td className="py-2.5 px-4 font-bold text-white">{p.name}</td>
                                <td className="py-2.5 px-4 font-mono text-amber-300 text-xs">{p.rollNo}</td>
                                <td className="py-2.5 px-4 text-slate-300 text-xs">{p.position || "Player"}</td>
                                <td className="py-2.5 px-4 text-right">
                                  <button
                                    onClick={() => handleRemovePlayer(currentSelectedTeamId, selectedSquadSport, p.rollNo, p.name)}
                                    className="px-2.5 py-1 text-xs text-red-400 hover:text-red-300 hover:bg-red-950/60 rounded-lg transition-all"
                                  >
                                    Remove
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center">
                    <p className="text-slate-400 text-sm mb-4">
                      No squad roster exists for <strong className="text-white">{currentSelectedTeamId.toUpperCase()}</strong> in <strong className="text-amber-300">{selectedSquadSport.toUpperCase()}</strong>.
                    </p>
                    <button
                      onClick={() => setShowAddSquadModal(true)}
                      className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs"
                    >
                      Create Squad for {currentSelectedTeamId.toUpperCase()}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ── TAB 8: CHAMPIONS & ROLL OF HONOUR ── */}
            {activeTab === "champions" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 p-5 rounded-2xl border border-slate-800">
                  <div>
                    <h2 className="text-lg font-bold text-white">🏆 Hall of Fame & Tournament Champions</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Record official departmental champions, runner-ups, and championship final scores for each sport and academic season.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setEditingChampion({
                        year: 2025,
                        sportId: "cricket",
                        gender: "male",
                        championClassId: "bscs-5a",
                        runnerUpClassId: "se-5a",
                        scoreSummary: "Won by 4 wickets (Chased 128 in 9.2 overs)",
                      });
                      setIsChampionModalOpen(true);
                    }}
                    className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all active:scale-95"
                  >
                    <span>➕</span>
                    <span>Add Champion Record</span>
                  </button>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="bg-slate-950 text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-800">
                          <th className="py-3 px-4">Season</th>
                          <th className="py-3 px-4">Sport</th>
                          <th className="py-3 px-4">Gender</th>
                          <th className="py-3 px-4">Champion Class</th>
                          <th className="py-3 px-4">Runner-Up Class</th>
                          <th className="py-3 px-4">Final Match Summary</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {champions.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="p-8 text-center text-slate-500 italic">
                              No champion records stored. Click &quot;Add Champion Record&quot; to inaugurate the Hall of Fame.
                            </td>
                          </tr>
                        ) : (
                          champions.map((c) => (
                            <tr key={c.id} className="hover:bg-slate-800/40">
                              <td className="py-3 px-4 font-mono font-bold text-amber-300">{c.year}</td>
                              <td className="py-3 px-4 uppercase font-bold text-white text-xs">{c.sportId}</td>
                              <td className="py-3 px-4">
                                <span className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${c.gender === "male" ? "bg-sky-950 text-sky-400 border border-sky-800" : "bg-pink-950 text-pink-400 border border-pink-800"}`}>
                                  {c.gender}
                                </span>
                              </td>
                              <td className="py-3 px-4 font-black text-emerald-400 uppercase">{c.championClassId}</td>
                              <td className="py-3 px-4 font-semibold text-slate-300 uppercase">{c.runnerUpClassId || "–"}</td>
                              <td className="py-3 px-4 text-xs text-slate-400 max-w-xs truncate">{c.scoreSummary || "Official Winner"}</td>
                              <td className="py-3 px-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => {
                                      setEditingChampion(c);
                                      setIsChampionModalOpen(true);
                                    }}
                                    className="px-2.5 py-1 text-xs font-semibold text-amber-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    onClick={() => handleDeleteChampion(c.id)}
                                    className="px-2.5 py-1 text-xs font-semibold text-red-400 hover:text-red-300 hover:bg-red-950/60 rounded-lg"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB 9: GALA MOMENTS & PHOTOS ── */}
            {activeTab === "gallery" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 p-5 rounded-2xl border border-slate-800">
                  <div>
                    <h2 className="text-lg font-bold text-white">📸 Gala Moments & Tournament Gallery</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Manage sports gala photos, award ceremonies, and athlete moments featured on the public portal.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setEditingGalleryItem({
                        label: "Cricket Championship Final Celebration",
                        sport: "cricket",
                        color: "#1A6FBF",
                      });
                      setIsGalleryModalOpen(true);
                    }}
                    className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all active:scale-95"
                  >
                    <span>➕</span>
                    <span>Add Gala Moment</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {gallery.map((g) => (
                    <div key={g.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col justify-between space-y-3">
                      <div
                        className="h-32 rounded-xl flex items-center justify-center font-bold text-slate-900 text-center p-3 text-sm shadow-inner"
                        style={{ backgroundColor: g.color || "#38bdf8" }}
                      >
                        📸 {g.label}
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold tracking-wider text-amber-400 block mb-1">
                          {g.sport}
                        </span>
                        <h3 className="font-bold text-white text-sm">{g.label}</h3>
                      </div>
                      <div className="pt-2 border-t border-slate-800/80 flex justify-end">
                        <button
                          onClick={() => handleDeleteGalleryItem(g.id)}
                          className="text-xs text-red-400 hover:text-red-300 hover:underline"
                        >
                          Delete Moment
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </main>

          {/* ── MODALS ── */}

          {/* MODAL: CHAMPION RECORD */}
          {isChampionModalOpen && editingChampion && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
                <h2 className="text-lg font-black text-white mb-1">
                  {editingChampion.id ? "Edit Champion Record" : "Add Tournament Champion"}
                </h2>
                <p className="text-xs text-slate-400 mb-5">
                  Honors recorded will instantly appear in the public Hall of Fame.
                </p>

                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                        Season Year *
                      </label>
                      <input
                        type="number"
                        value={editingChampion.year || 2025}
                        onChange={(e) => setEditingChampion({ ...editingChampion, year: Number(e.target.value) })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                        Gender *
                      </label>
                      <select
                        value={editingChampion.gender || "male"}
                        onChange={(e) => setEditingChampion({ ...editingChampion, gender: e.target.value as "male" | "female" })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      >
                        <option value="male">Men</option>
                        <option value="female">Women</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Sport *
                    </label>
                    <select
                      value={editingChampion.sportId || "cricket"}
                      onChange={(e) => setEditingChampion({ ...editingChampion, sportId: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="cricket">Cricket</option>
                      <option value="football">Football</option>
                      <option value="basketball">Basketball</option>
                      <option value="badminton">Badminton</option>
                      <option value="tugofwar">Tug of War</option>
                      <option value="tabletennis">Table Tennis</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                        Champion Class *
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. BSCS 5A"
                        value={editingChampion.championClassId || ""}
                        onChange={(e) => setEditingChampion({ ...editingChampion, championClassId: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                        Runner-Up Class
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. SE 5A"
                        value={editingChampion.runnerUpClassId || ""}
                        onChange={(e) => setEditingChampion({ ...editingChampion, runnerUpClassId: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Final Match Summary
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Won by 4 wickets / 2-1 on penalties"
                      value={editingChampion.scoreSummary || ""}
                      onChange={(e) => setEditingChampion({ ...editingChampion, scoreSummary: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 mt-6">
                  <button
                    onClick={() => setIsChampionModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveChampion}
                    className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg"
                  >
                    Save Champion Record
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODAL: GALLERY MOMENT */}
          {isGalleryModalOpen && editingGalleryItem && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
                <h2 className="text-lg font-black text-white mb-1">Add Gala Photo Moment</h2>
                <p className="text-xs text-slate-400 mb-5">
                  Highlight unforgettable tournament memories on the student portal.
                </p>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Moment Label / Title *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Cricket Championship Winning Moment"
                      value={editingGalleryItem.label || ""}
                      onChange={(e) => setEditingGalleryItem({ ...editingGalleryItem, label: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Associated Sport
                    </label>
                    <select
                      value={editingGalleryItem.sport || "cricket"}
                      onChange={(e) => setEditingGalleryItem({ ...editingGalleryItem, sport: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="cricket">Cricket</option>
                      <option value="football">Football</option>
                      <option value="basketball">Basketball</option>
                      <option value="badminton">Badminton</option>
                      <option value="tugofwar">Tug of War</option>
                      <option value="tabletennis">Table Tennis</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Accent Card Color
                    </label>
                    <input
                      type="color"
                      value={editingGalleryItem.color || "#1A6FBF"}
                      onChange={(e) => setEditingGalleryItem({ ...editingGalleryItem, color: e.target.value })}
                      className="w-full h-10 px-2 py-1 bg-slate-950 border border-slate-700 rounded-xl cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 mt-6">
                  <button
                    onClick={() => setIsGalleryModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveGalleryItem}
                    className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg"
                  >
                    Save Moment
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 1. MATCH ASSIGNMENT MODAL (Includes Unassign Option) */}
          {editingMatch && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative">
                <h2 className="text-lg font-bold text-white mb-1">Assign Official / Umpire</h2>
                <p className="text-xs text-slate-400 mb-5">
                  {editingMatch.sportName} · {editingMatch.homeTeamName} vs {editingMatch.awayTeamName} (Day {editingMatch.day}, {editingMatch.startTimeFormatted})
                </p>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                      Select Official / Umpire
                    </label>
                    <select
                      value={assignUmpireId}
                      onChange={(e) => setAssignUmpireId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    >
                      {umpires.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.role}) — {u.email}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                      Assigned Duty / Task
                    </label>
                    <input
                      type="text"
                      value={assignTask}
                      onChange={(e) => setAssignTask(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                      Specific Match Rules & Ground Directives
                    </label>
                    <textarea
                      rows={3}
                      value={assignRules}
                      onChange={(e) => setAssignRules(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between mt-6 pt-4 border-t border-slate-800">
                  {editingMatch.assignment?.umpireName ? (
                    <button
                      type="button"
                      onClick={() => handleUnassign(editingMatch.id)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-red-400 bg-red-950/60 border border-red-800/40 hover:bg-red-900/60"
                    >
                      Unassign Umpire
                    </button>
                  ) : <div />}

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setEditingMatch(null)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSaveAssignment}
                      disabled={savingAssignment}
                      className="px-5 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all shadow-lg disabled:opacity-50"
                    >
                      {savingAssignment ? "Saving..." : "Confirm Assignment"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. ADD UMPIRE MODAL */}
          {showAddUmpireModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
                <h2 className="text-lg font-black text-white mb-1">Add New Match Umpire / Scorer</h2>
                <p className="text-xs text-slate-400 mb-5">
                  The system will automatically generate an official email ID and a secure password for this umpire.
                </p>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      Umpire Full Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Asad Ullah Khan"
                      value={newUmpireName}
                      onChange={(e) => setNewUmpireName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      Designation / Role
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Lead Cricket Umpire, Field Referee"
                      value={newUmpireRole}
                      onChange={(e) => setNewUmpireRole(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Specialty Sport
                      </label>
                      <select
                        value={newUmpireSport}
                        onChange={(e) => setNewUmpireSport(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      >
                        <option value="Cricket">Cricket</option>
                        <option value="Football">Football</option>
                        <option value="Badminton">Badminton</option>
                        <option value="Basketball">Basketball</option>
                        <option value="Table Tennis">Table Tennis</option>
                        <option value="All Sports">All Sports</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Phone / WhatsApp
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 0300-1234567"
                        value={newUmpirePhone}
                        onChange={(e) => setNewUmpirePhone(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 mt-6">
                  <button
                    onClick={() => setShowAddUmpireModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAddUmpire}
                    disabled={addingUmpire}
                    className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg disabled:opacity-50"
                  >
                    {addingUmpire ? "Generating..." : "Generate & Register Umpire"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3. RULES MODAL */}
          {isRuleModalOpen && editingRule && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative">
                <h2 className="text-lg font-black text-white mb-1">
                  {editingRule.id ? "Edit Rule / Directive" : "Add New Tournament Rule"}
                </h2>

                <div className="space-y-4 mt-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Category
                    </label>
                    <select
                      value={editingRule.category || "General Rules"}
                      onChange={(e) => setEditingRule({ ...editingRule, category: e.target.value as TournamentRule["category"] })}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="General Rules">General Rules</option>
                      <option value="Sport Directives">Sport Directives</option>
                      <option value="Code of Conduct">Code of Conduct</option>
                      <option value="Eligibility">Eligibility</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Rule Title
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Reporting Time & Walkovers"
                      value={editingRule.title || ""}
                      onChange={(e) => setEditingRule({ ...editingRule, title: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Content / Details
                    </label>
                    <textarea
                      rows={4}
                      placeholder="Full text of the rule or ground directive..."
                      value={editingRule.content || ""}
                      onChange={(e) => setEditingRule({ ...editingRule, content: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 mt-6">
                  <button
                    onClick={() => setIsRuleModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveRule}
                    className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg"
                  >
                    Save Rule
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4. ANNOUNCEMENTS MODAL */}
          {isAnnModalOpen && editingAnn && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative">
                <h2 className="text-lg font-black text-white mb-1">
                  {editingAnn.id ? "Edit Announcement" : "Create Announcement"}
                </h2>

                <div className="space-y-4 mt-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Title
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Schedule Change for Day 2"
                      value={editingAnn.title || ""}
                      onChange={(e) => setEditingAnn({ ...editingAnn, title: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                        Category
                      </label>
                      <input
                        type="text"
                        placeholder="General / Urgent / Match Update"
                        value={editingAnn.category || ""}
                        onChange={(e) => setEditingAnn({ ...editingAnn, category: e.target.value })}
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                        Priority
                      </label>
                      <select
                        value={editingAnn.priority || "normal"}
                        onChange={(e) => setEditingAnn({ ...editingAnn, priority: e.target.value as "normal" | "high" })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      >
                        <option value="normal">Normal</option>
                        <option value="high">High (Urgent Banner)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Summary / Message
                    </label>
                    <textarea
                      rows={3}
                      placeholder="One or two sentences explaining the announcement..."
                      value={editingAnn.summary || ""}
                      onChange={(e) => setEditingAnn({ ...editingAnn, summary: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 mt-6">
                  <button
                    onClick={() => setIsAnnModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveAnnouncement}
                    className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg"
                  >
                    Publish Announcement
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 5. COMMITTEE MEMBER MODAL */}
          {isMemberModalOpen && editingMember && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
                <h2 className="text-lg font-black text-white mb-1">
                  {editingMember.id ? "Edit Committee Member" : "Add Committee Member"}
                </h2>

                <div className="space-y-4 mt-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Talha Mehmood"
                      value={editingMember.name || ""}
                      onChange={(e) => setEditingMember({ ...editingMember, name: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Role / Title
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. President, Vice President, General Secretary"
                      value={editingMember.role || ""}
                      onChange={(e) => setEditingMember({ ...editingMember, role: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Photo / Image URL
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. /Images/Team/President.jpg"
                      value={editingMember.image || ""}
                      onChange={(e) => setEditingMember({ ...editingMember, image: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 mt-6">
                  <button
                    onClick={() => setIsMemberModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveMember}
                    className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg"
                  >
                    Save Member
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 6. CREATE SQUAD MODAL */}
          {showAddSquadModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
                <h2 className="text-lg font-black text-white mb-1">Create New Squad</h2>
                <p className="text-xs text-slate-400 mb-5">
                  Creating squad for <strong className="text-amber-300 uppercase">{currentSelectedTeamId}</strong> in <strong className="text-white uppercase">{selectedSquadSport}</strong>.
                </p>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Captain Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Muhammad Ahmad"
                      value={newSquadCaptain}
                      onChange={(e) => setNewSquadCaptain(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Vice-Captain Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Hamza Ali"
                      value={newSquadViceCaptain}
                      onChange={(e) => setNewSquadViceCaptain(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Team Manager
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Prof. / Student Manager"
                      value={newSquadManager}
                      onChange={(e) => setNewSquadManager(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 mt-6">
                  <button
                    onClick={() => setShowAddSquadModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleCreateSquad}
                    className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg"
                  >
                    Create Squad
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 7. ADD PLAYER MODAL */}
          {showAddPlayerModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
                <h2 className="text-lg font-black text-white mb-1">Add Player to Roster</h2>
                <p className="text-xs text-slate-400 mb-5">
                  Squad: <strong className="text-amber-300 uppercase">{showAddPlayerModal.teamId}</strong> ({showAddPlayerModal.sportId})
                </p>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Player Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Abdullah Sadiq"
                      value={newPlayerName}
                      onChange={(e) => setNewPlayerName(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Student Roll Number *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 23-NTU-CS-1045"
                      value={newPlayerRollNo}
                      onChange={(e) => setNewPlayerRollNo(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Position / Specialty
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Opening Batsman, Striker, Goalkeeper"
                      value={newPlayerPosition}
                      onChange={(e) => setNewPlayerPosition(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 mt-6">
                  <button
                    onClick={() => setShowAddPlayerModal(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAddPlayer}
                    className="px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg"
                  >
                    Add Player to Roster
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }
