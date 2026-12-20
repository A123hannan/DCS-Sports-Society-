"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useState,
  useMemo,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { VideoUploadField } from "@/components/admin/VideoUploadField";
import { HeadManagement } from "@/components/admin/HeadManagement";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import {
  adaptSportScheduleForDays,
  getTournamentEventDatesInRange,
} from "@/lib/tournament-dates";

async function getApiErrorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("json")) {
    try {
      const result: unknown = await response.json();
      if (
        typeof result === "object" &&
        result !== null &&
        "error" in result &&
        typeof result.error === "string"
      ) {
        return result.error;
      }
    } catch {
      return `${fallback} (${response.status}): the server returned invalid JSON.`;
    }
    return `${fallback} (${response.status}).`;
  }

  return `${fallback} (${response.status}): expected a JSON response but received ${contentType || "an unknown content type"
    }.`;
}

interface EnrichedMatch {
  id: string;
  sportId: string;
  sportName: string;
  sportColor: string;
  gender: string;
  roundName: string;
  round?: number;
  homeTeamId?: string | { match?: string; team?: string } | null;
  awayTeamId?: string | { match?: string; team?: string } | null;
  homeTeamName: string;
  awayTeamName: string;
  venueId?: string;
  venueName: string;
  day: number;
  startMinutes?: number;
  endMinutes?: number;
  startTimeFormatted: string;
  endTimeFormatted?: string;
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
  scheduleLaunchAt?: string;
  updatedAt?: string;
}

interface TournamentListItem {
  id: string;
  name: string;
  session: string;
  status: "draft" | "registration" | "live" | "completed";
  startDate: string;
  days: number;
  sports?: TournamentSport[];
}

interface TournamentSport {
  sportId: string;
  name: string;
  maleEnabled: boolean;
  femaleEnabled: boolean;
  matchDurationMinutes: number;
  bufferMinutes: number;
  maxOvers?: number;
  halvesMinutes?: number;
  venues: {
    male: Array<{ id: string; name: string }>;
    female: Array<{ id: string; name: string }>;
  };
  dayTimings?: Array<{ day: number; startMinutes: number; endMinutes: number }>;
  genderScheduleMode?: "time_blocks" | "split_days";
  genderDayTimings?: {
    male?: Array<{ day: number; startMinutes: number; endMinutes: number }>;
    female?: Array<{ day: number; startMinutes: number; endMinutes: number }>;
  };
  genderDayAssignments?: {
    male?: number[];
    female?: number[];
  };
  classIds?: { male?: string[]; female?: string[] };
  usePreliminaryGroups?: boolean;
  preliminaryGroups?: Partial<Record<"male" | "female", string[][]>>;
}

interface TournamentRule {
  id: string;
  category:
  "General Rules" | "Sport Directives" | "Code of Conduct" | "Eligibility";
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
  phone?: string;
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
  captainPhone?: string;
  viceCaptain?: string;
  viceCaptainPhone?: string;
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
  videoUrl?: string;
  mediaType?: "photo" | "video";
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

function formatTournamentTime(time: string): string {
  const [hourText, minute] = time.split(":");
  const hour = Number(hourText);
  const period = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${minute} ${period}`;
}

function parseTimeInputToMinutes(value: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

function sanitizeDayTimingsList(
  timings?: TournamentSport["dayTimings"]
): TournamentSport["dayTimings"] {
  if (!timings) return undefined;
  return timings
    .filter(
      (item) =>
        Number.isInteger(item.day) &&
        Number.isFinite(item.startMinutes) &&
        Number.isFinite(item.endMinutes)
    )
    .sort((a, b) => a.day - b.day);
}

function buildSplitDaysPreset(
  totalDays: number,
  pattern: "2w_2m" | "1w_3m" | "alt"
): { female: number[]; male: number[] } {
  const female: number[] = [];
  const male: number[] = [];
  const prelim = Math.max(1, totalDays - 1);
  for (let d = 1; d <= prelim; d++) {
    const idx = d - 1;
    if (pattern === "2w_2m") {
      if (idx % 4 < 2) female.push(d);
      else male.push(d);
    } else if (pattern === "1w_3m") {
      if (idx % 4 === 0) female.push(d);
      else male.push(d);
    } else {
      if (idx % 2 === 0) female.push(d);
      else male.push(d);
    }
  }
  if (female.length === 0 && prelim >= 1) female.push(1);
  if (male.length === 0 && prelim >= 2) male.push(2);
  if (!female.includes(totalDays)) female.push(totalDays);
  if (!male.includes(totalDays)) male.push(totalDays);
  return { female, male };
}

function includeGenderBlocksInSportHours(
  sport: TournamentSport
): TournamentSport {
  const genderTimings = sport.genderDayTimings;
  const cleanBaseDayTimings = sanitizeDayTimingsList(sport.dayTimings);
  if (sport.genderScheduleMode === "split_days" || !genderTimings) {
    return { ...sport, dayTimings: cleanBaseDayTimings };
  }

  const cleanFemale = sanitizeDayTimingsList(genderTimings.female);
  const cleanMale = sanitizeDayTimingsList(genderTimings.male);

  const days = new Set([
    ...(cleanFemale ?? []).map((timing) => timing.day),
    ...(cleanMale ?? []).map((timing) => timing.day),
  ]);
  const dayTimings = [...(cleanBaseDayTimings ?? [])];
  for (const day of days) {
    const blocks = [
      cleanFemale?.find((timing) => timing.day === day),
      cleanMale?.find((timing) => timing.day === day),
    ].filter(
      (timing): timing is NonNullable<typeof timing> => timing !== undefined
    );
    if (blocks.length === 0) continue;

    const dayIndex = dayTimings.findIndex((timing) => timing.day === day);
    const current = dayIndex >= 0 ? dayTimings[dayIndex] : null;
    const starts = blocks.map((timing) => timing.startMinutes);
    const ends = blocks.map((timing) => timing.endMinutes);
    const expanded = {
      day,
      startMinutes: Math.min(
        current?.startMinutes ?? Math.min(...starts),
        ...starts
      ),
      endMinutes: Math.max(current?.endMinutes ?? Math.max(...ends), ...ends),
    };
    if (dayIndex >= 0) dayTimings[dayIndex] = expanded;
    else dayTimings.push(expanded);
  }

  return {
    ...sport,
    dayTimings: dayTimings.sort((a, b) => a.day - b.day),
    genderDayTimings: {
      ...(cleanMale ? { male: cleanMale } : {}),
      ...(cleanFemale ? { female: cleanFemale } : {}),
    },
  };
}

export default function AdminDashboard() {
  const router = useRouter();
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [operationNotice, setOperationNotice] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    message: string;
    resolve: (confirmed: boolean) => void;
  } | null>(null);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const isSearching = search !== deferredSearch;
  const isOperationPending = pendingRequestCount > 0;
  const fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    setPendingRequestCount((count) => count + 1);
    try {
      return await globalThis.fetch(input, init);
    } finally {
      setPendingRequestCount((count) => Math.max(0, count - 1));
    }
  };
  const requestConfirmation = (message: string): Promise<boolean> =>
    new Promise((resolve) => setConfirmation({ message, resolve }));
  const resolveConfirmation = (confirmed: boolean) => {
    confirmation?.resolve(confirmed);
    setConfirmation(null);
  };
  const showAdminNotice = (message: string) => setOperationNotice(message);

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
  const [classesList, setClassesList] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [sportsListArray, setSportsListArray] = useState<
    Array<{ id: string; name: string }>
  >([]);

  // Champions & Moments Gallery State
  const [champions, setChampions] = useState<StoredChampion[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [editingChampion, setEditingChampion] =
    useState<Partial<StoredChampion> | null>(null);
  const [championPhoto, setChampionPhoto] = useState<File | null>(null);
  const [isChampionModalOpen, setIsChampionModalOpen] = useState(false);
  const [editingGalleryItem, setEditingGalleryItem] =
    useState<Partial<GalleryItem> | null>(null);
  const [galleryPhoto, setGalleryPhoto] = useState<File | null>(null);
  const [galleryVideo, setGalleryVideo] = useState<File | null>(null);
  const [isGalleryModalOpen, setIsGalleryModalOpen] = useState(false);
  const [committeePhoto, setCommitteePhoto] = useState<File | null>(null);
  const [savingContentPhoto, setSavingContentPhoto] = useState(false);

  // Class Pool & Class Reps State
  const [classPool, setClassPool] = useState<ClassPoolEntry[]>([]);
  const [classReps, setClassReps] = useState<ClassRepItem[]>([]);
  const [isGeneratingSchedule, setIsGeneratingSchedule] = useState<
    "schedule1" | "schedule2" | "schedule3" | null
  >(null);

  // Sport Gender Divisions & Daily Hours State
  const [tournamentSports, setTournamentSports] = useState<TournamentSport[]>(
    []
  );
  const [savingSports, setSavingSports] = useState(false);
  const [expandedSportTiming, setExpandedSportTiming] = useState<Set<string>>(
    new Set()
  );
  const [expandedClassPools, setExpandedClassPools] = useState<Set<string>>(
    new Set()
  );
  const updateSportTiming = (
    sportId: string,
    day: number,
    field: "startMinutes" | "endMinutes",
    value: number,
    fallback: { startMinutes: number; endMinutes: number }
  ) => {
    if (!Number.isFinite(value)) return;
    setTournamentSports((current) =>
      current.map((sport) => {
        if (sport.sportId !== sportId) return sport;
        const timings = [...(sanitizeDayTimingsList(sport.dayTimings) ?? [])];
        const timingIndex = timings.findIndex((timing) => timing.day === day);
        const timing =
          timingIndex >= 0 ? timings[timingIndex] : { day, ...fallback };
        const updatedTiming = { ...timing, [field]: value };
        if (
          !Number.isFinite(updatedTiming.startMinutes) ||
          !Number.isFinite(updatedTiming.endMinutes)
        ) {
          return sport;
        }
        if (timingIndex >= 0) timings[timingIndex] = updatedTiming;
        else timings.push(updatedTiming);
        return {
          ...sport,
          dayTimings: timings.sort((a, b) => a.day - b.day),
        };
      })
    );
  };
  const updateSportGenderTiming = (
    sportId: string,
    gender: "male" | "female",
    day: number,
    field: "startMinutes" | "endMinutes",
    value: number,
    fallback: { startMinutes: number; endMinutes: number }
  ) => {
    if (!Number.isFinite(value)) return;
    setTournamentSports((current) =>
      current.map((sport) => {
        if (sport.sportId !== sportId) return sport;
        const timings = [
          ...(sanitizeDayTimingsList(sport.genderDayTimings?.[gender]) ?? []),
        ];
        const timingIndex = timings.findIndex((timing) => timing.day === day);
        const timing =
          timingIndex >= 0 ? timings[timingIndex] : { day, ...fallback };
        const updatedTiming = { ...timing, [field]: value };
        if (
          !Number.isFinite(updatedTiming.startMinutes) ||
          !Number.isFinite(updatedTiming.endMinutes)
        ) {
          return sport;
        }
        if (timingIndex >= 0) timings[timingIndex] = updatedTiming;
        else timings.push(updatedTiming);
        const genderDayTimings = {
          ...sport.genderDayTimings,
          [gender]: timings.sort((a, b) => a.day - b.day),
        };
        const femaleTiming = genderDayTimings.female?.find(
          (item) => item.day === day
        );
        const maleTiming = genderDayTimings.male?.find(
          (item) => item.day === day
        );
        const sportDayTimings = [
          ...(sanitizeDayTimingsList(sport.dayTimings) ?? []),
        ];
        const sportTimingIndex = sportDayTimings.findIndex(
          (item) => item.day === day
        );
        const sportTiming =
          sportTimingIndex >= 0 ? sportDayTimings[sportTimingIndex] : null;
        const blockStarts = [
          femaleTiming?.startMinutes,
          maleTiming?.startMinutes,
        ].filter((start): start is number => Number.isFinite(start));
        const blockEnds = [
          femaleTiming?.endMinutes,
          maleTiming?.endMinutes,
        ].filter((end): end is number => Number.isFinite(end));
        if (blockStarts.length === 0 || blockEnds.length === 0) return sport;
        const expandedSportTiming = {
          day,
          startMinutes: Math.min(
            sportTiming?.startMinutes ?? Math.min(...blockStarts),
            ...blockStarts
          ),
          endMinutes: Math.max(
            sportTiming?.endMinutes ?? Math.max(...blockEnds),
            ...blockEnds
          ),
        };
        if (sportTimingIndex >= 0) {
          sportDayTimings[sportTimingIndex] = expandedSportTiming;
        } else {
          sportDayTimings.push(expandedSportTiming);
        }
        return {
          ...sport,
          dayTimings: sportDayTimings.sort((a, b) => a.day - b.day),
          genderDayTimings,
        };
      })
    );
  };

  // ── Edit Fixture Modal State ──
  interface FixtureEdit {
    matchId: string;
    day: number;
    gender: string;
    startTime: string;
    endTime: string;
    venueId: string;
    homeTeamId: string;
    awayTeamId: string;
    status: "scheduled" | "live" | "finished" | "postponed";
    winner: string;
    homeScore: string;
    awayScore: string;
    scoreNote: string;
  }
  const [editingFixture, setEditingFixture] = useState<FixtureEdit | null>(
    null
  );
  const [savingFixture, setSavingFixture] = useState(false);

  // New Class Modal
  const [showAddClassModal, setShowAddClassModal] = useState(false);
  const [newClassProgram, setNewClassProgram] = useState("BSCS");
  const [customProgramName, setCustomProgramName] = useState("");
  const [newClassSemester, setNewClassSemester] = useState(1);
  const [newClassSection, setNewClassSection] = useState("A");

  const distinctPrograms = useMemo(() => {
    const defaultPrograms = ["BSCS", "BSSE", "BSAI", "BSCET", "BSDA"];
    const poolPrograms = classPool
      .map((c) => c.program?.toUpperCase().trim())
      .filter(Boolean);
    return Array.from(new Set([...defaultPrograms, ...poolPrograms]));
  }, [classPool]);

  // New Rep Modal
  const [showAddRepModal, setShowAddRepModal] = useState(false);
  const [newRepName, setNewRepName] = useState("");
  const [newRepClassId, setNewRepClassId] = useState("");
  const [newRepSports, setNewRepSports] = useState<string[]>([
    "cricket",
    "football",
    "basketball",
    "badminton",
    "tugofwar",
    "tabletennis",
  ]);
  const [generatedRepCredentials, setGeneratedRepCredentials] = useState<{
    name: string;
    email: string;
    password: string;
    classId: string;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [adminLoadError, setAdminLoadError] = useState<string | null>(null);
  const [selectedSport, setSelectedSport] = useState("all");
  const [selectedDay, setSelectedDay] = useState("all");
  const [selectedGender, setSelectedGender] = useState<
    "all" | "male" | "female"
  >("all");

  const [tournament, setTournament] = useState<TournamentConfig>({
    id: "tourn-2026",
    name: "NTU DCS Annual Sports Gala 2026",
    session: "Fall 2026",
    edition: "Department of Computer Science Sports Gala",
    status: "upcoming",
    startDate: "2026-10-20",
    endDate: "2026-10-27",
    days: 6,
    dayStartTime: "10:00",
    dayEndTime: "16:20",
    dayTimings: Array.from({ length: 6 }, (_, index) => ({
      day: index + 1,
      startTime: "10:00",
      endTime: "16:20",
    })),
    timing: "10:00 AM – 4:20 PM daily",
    venue: "NTU Main Sports Complex & Grounds",
    description:
      "Cricket, football, basketball, badminton, tug of war and table tennis for all departmental classes.",
    announcementNotice:
      "Official schedule and fixtures will be published live once inaugurated by the Admin.",
  });
  const [savingTournament, setSavingTournament] = useState(false);
  const [tournaments, setTournaments] = useState<TournamentListItem[]>([]);
  const [showCreateTournament, setShowCreateTournament] = useState(false);
  const [newTournamentName, setNewTournamentName] = useState("");
  const [newTournamentSession, setNewTournamentSession] = useState("");
  const [newTournamentStartDate, setNewTournamentStartDate] = useState("");
  const [newTournamentEndDate, setNewTournamentEndDate] = useState("");
  const [showTournamentLaunchModal, setShowTournamentLaunchModal] =
    useState(false);
  const [scheduledLaunchAt, setScheduledLaunchAt] = useState("");
  const [customScheduleFile, setCustomScheduleFile] = useState<File | null>(null);
  const [customScheduleSportId, setCustomScheduleSportId] = useState("");
  const [customScheduleGender, setCustomScheduleGender] = useState<"male" | "female">("male");
  const [customTemplates, setCustomTemplates] = useState<Array<{
    id: string;
    sportId: string;
    gender: "male" | "female";
    fileName: string;
    matchDurationMinutes: number;
    slotMinutes: number;
    tournamentDays: number;
    matches: unknown[];
  }>>([]);

  type TabType =
    | "tournament"
    | "classes"
    | "reps"
    | "matches"
    | "umpires"
    | "heads"
    | "rules"
    | "announcements"
    | "committee"
    | "contact"
    | "squads"
    | "champions"
    | "gallery";
  const [activeTab, setActiveTab] = useState<TabType>("tournament");
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const updateTournamentDateRange = (startDate: string, endDate: string) => {
    const days = getTournamentEventDatesInRange(startDate, endDate).length;
    const timingCount = Math.min(days, 30);
    const prevDays = tournament.days;
    setTournament((current) => ({
      ...current,
      startDate,
      endDate,
      days,
      dayTimings: Array.from({ length: timingCount }, (_, index) => ({
        day: index + 1,
        startTime:
          current.dayTimings[index]?.startTime ??
          current.dayTimings[current.dayTimings.length - 1]?.startTime ??
          current.dayStartTime,
        endTime:
          current.dayTimings[index]?.endTime ??
          current.dayTimings[current.dayTimings.length - 1]?.endTime ??
          current.dayEndTime,
      })),
    }));
    if (timingCount >= 2) {
      setTournamentSports((current) =>
        current.map((sport) =>
          adaptSportScheduleForDays(sport, timingCount, prevDays, classPool.length)
        )
      );
    }
  };

  const readApiJson = async <T extends Record<string, unknown>>(
    res: Response,
    fallbackError: string
  ): Promise<T & { error?: string }> => {
    const raw = await res.text();
    if (!raw) {
      return (res.ok ? {} : { error: `${fallbackError} (HTTP ${res.status})` }) as T & {
        error?: string;
      };
    }
    try {
      return JSON.parse(raw) as T & { error?: string };
    } catch {
      return {
        error: `${fallbackError} (HTTP ${res.status})`,
      } as T & { error?: string };
    }
  };

  const handleSaveTournament = async (
    newStatus?: "upcoming" | "live" | "completed"
  ): Promise<boolean> => {
    if (tournament.days < 2 || tournament.days > 30) {
      showAdminNotice(
        "Choose a date range containing between 2 and 30 weekdays."
      );
      return false;
    }
    setSavingTournament(true);
    try {
      const payload = {
        ...tournament,
        ...(newStatus
          ? { status: newStatus, scheduleLaunchAt: "" }
          : {}),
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
      const data = await readApiJson<{
        ok?: boolean;
        tournament?: TournamentConfig;
        scheduleInvalidated?: boolean;
      }>(res, "Failed to update tournament");
      if (res.ok && data.ok && data.tournament) {
        setTournament(data.tournament);
        if (data.scheduleInvalidated) {
          // The old fixtures no longer match the saved tournament calendar.
          // Keep the tournament itself, but remove stale fixtures from the UI.
          setMatches([]);
        }
        if (newStatus === "live") {
          setShowTournamentLaunchModal(false);
        }
        router.refresh();
        window.dispatchEvent(new Event("tournament-status-changed"));
        // Reload the persisted fixtures after publishing so the admin panel
        // immediately switches from Draft Fixtures to the live fixture count.
        await loadData();
        const tournamentsRes = await fetch("/api/admin/tournament?all=true");
        if (tournamentsRes.ok) {
          const tournamentsData = await tournamentsRes.json();
          setTournaments(tournamentsData.tournaments || []);
        }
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
        showAdminNotice(data.error || "Failed to update tournament");
        return false;
      }
    } catch {
      showAdminNotice("Error updating tournament");
      return false;
    } finally {
      setSavingTournament(false);
    }
  };

  const handleLaunchNow = async () => {
    if (savingTournament || isGeneratingSchedule) return;
    setIsGeneratingSchedule("schedule2");
    try {
      // Persist the latest calendar and sport divisions before generating.
      // A calendar edit intentionally invalidates the previous fixtures.
      if (!(await handleSaveSports())) return;
      if (!(await handleSaveTournament())) return;

      const generateRes = await fetch("/api/admin/schedule/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ strategy: "schedule2" }),
      });
      const generated = await readApiJson<{
        success?: boolean;
        count?: number;
        error?: string;
      }>(generateRes, "Failed to generate the tournament schedule.");

      if (!generateRes.ok || !generated.success || !generated.count) {
        showAdminNotice(
          generated.error ||
            "The schedule could not be generated. Your tournament remains saved as a private draft."
        );
        return;
      }

      // The API verifies the persisted fingerprint and only then changes the
      // tournament to Live. The existing draft remains intact if this fails.
      await handleSaveTournament("live");
    } catch (error) {
      showAdminNotice(
        error instanceof Error
          ? error.message
          : "Could not generate and publish the tournament schedule."
      );
    } finally {
      setIsGeneratingSchedule(null);
    }
  };

  const handleScheduleTournamentLaunch = async () => {
    const launchTime = Date.parse(`${scheduledLaunchAt}:00+05:00`);
    if (!scheduledLaunchAt || !Number.isFinite(launchTime)) {
      showAdminNotice("Choose a valid launch date and time in Pakistan time.");
      return;
    }
    if (launchTime <= Date.now()) {
      showAdminNotice("Choose a future launch time, or use Launch Now.");
      return;
    }

    setSavingTournament(true);
    try {
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "tournament",
          action: "update",
          data: {
            status: "upcoming",
            scheduleLaunchAt: scheduledLaunchAt,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showAdminNotice(data.error || "Failed to schedule tournament launch.");
        return;
      }

      setTournament(data.tournament);
      setShowTournamentLaunchModal(false);
      router.refresh();
      window.dispatchEvent(new Event("tournament-status-changed"));
      setSuccessToast("Tournament launch scheduled successfully.");
      setTimeout(() => setSuccessToast(null), 3500);
    } catch {
      showAdminNotice("Error scheduling tournament launch.");
    } finally {
      setSavingTournament(false);
    }
  };

  const handleCancelScheduledTournamentLaunch = async () => {
    if (
      !(await requestConfirmation(
        "Cancel the scheduled tournament launch? The countdown and automatic publishing will stop."
      ))
    ) {
      return;
    }

    setSavingTournament(true);
    try {
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "tournament",
          action: "update",
          data: {
            status: "upcoming",
            scheduleLaunchAt: "",
          },
        }),
      });
      const data = await readApiJson<{
        ok?: boolean;
        tournament?: TournamentConfig;
        error?: string;
      }>(res, "Failed to cancel scheduled tournament launch.");
      if (!res.ok || !data.ok) {
        showAdminNotice(data.error || "Failed to cancel the scheduled tournament launch.");
        return;
      }

      setTournament(data.tournament ?? { ...tournament, scheduleLaunchAt: "" });
      setScheduledLaunchAt("");
      router.refresh();
      window.dispatchEvent(new Event("tournament-status-changed"));
      setSuccessToast("Scheduled tournament launch cancelled.");
      setTimeout(() => setSuccessToast(null), 3500);
    } catch {
      showAdminNotice("Error cancelling the scheduled tournament launch.");
    } finally {
      setSavingTournament(false);
    }
  };

  const handleCreateTournament = async () => {
    try {
      const res = await fetch("/api/admin/tournament", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newTournamentName,
          session: newTournamentSession,
          startDate: newTournamentStartDate,
          endDate: newTournamentEndDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showAdminNotice(data.error || "Failed to create tournament.");
        return;
      }
      setNewTournamentName("");
      setNewTournamentSession("");
      setNewTournamentStartDate("");
      setNewTournamentEndDate("");
      setShowCreateTournament(false);
      setSuccessToast(
        "Tournament draft created. Make it current to configure and publish it."
      );
      const tournamentsRes = await fetch("/api/admin/tournament?all=true");
      if (tournamentsRes.ok) {
        const tournamentsData = await tournamentsRes.json();
        setTournaments(tournamentsData.tournaments || []);
      }
    } catch {
      showAdminNotice("Could not create the tournament. Please try again.");
    }
  };

  const handleMakeTournamentCurrent = async (id: string) => {
    try {
      const res = await fetch("/api/admin/tournament", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, activate: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        showAdminNotice(data.error || "Could not make the tournament current.");
        return;
      }
      setTournament(data.config);
      setMatches([]);
      setSuccessToast(
        "Tournament is now current. Generate and validate its schedule before launching it live."
      );
      const tournamentsRes = await fetch("/api/admin/tournament?all=true");
      if (tournamentsRes.ok) {
        const tournamentsData = await tournamentsRes.json();
        setTournaments(tournamentsData.tournaments || []);
      }
    } catch {
      showAdminNotice(
        "Could not switch the current tournament. Please try again."
      );
    }
  };

  const handleDeleteTournament = async (item: TournamentListItem) => {
    const confirmed = await requestConfirmation(
      `Permanently delete "${item.name}"? This removes its schedule, scores, assignments, and class representative accounts not shared with another tournament. Shared class and squad records and general portal content are preserved. This cannot be undone.`
    );
    if (!confirmed) return;

    try {
      const res = await fetch("/api/admin/tournament", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        showAdminNotice(data.error || "Could not delete the tournament.");
        return;
      }
      if (data.config) setTournament(data.config);
      setMatches([]);
      setSuccessToast(
        `Tournament deleted. ${data.deletedRepresentatives || 0} unshared class representative account(s) removed.`
      );
      const tournamentsRes = await fetch("/api/admin/tournament?all=true");
      if (tournamentsRes.ok) {
        const tournamentsData = await tournamentsRes.json();
        setTournaments(tournamentsData.tournaments || []);
      }
      const repsRes = await fetch("/api/admin/reps");
      if (repsRes.ok) {
        const repsData = await repsRes.json();
        setClassReps(repsData.reps || []);
      }
    } catch {
      showAdminNotice("Could not delete the tournament. Please try again.");
    }
  };

  // ── Match Assignment Modal ──
  const [editingMatch, setEditingMatch] = useState<EnrichedMatch | null>(null);
  const [assignUmpireId, setAssignUmpireId] = useState("");
  const [assignTask, setAssignTask] = useState(
    "Lead Match Umpire & Live Scorer"
  );
  const [assignRules, setAssignRules] = useState(
    "Standard DCS Gala Rules: 10 overs / 30 mins limit. Strict punctuality."
  );
  const [savingAssignment, setSavingAssignment] = useState(false);
  const [selectedMatchIds, setSelectedMatchIds] = useState<string[]>([]);
  const [bulkUmpireId, setBulkUmpireId] = useState("");
  const [savingBulkAssignment, setSavingBulkAssignment] = useState(false);

  // ── Add Umpire State ──
  const [showAddUmpireModal, setShowAddUmpireModal] = useState(false);
  const [newUmpireName, setNewUmpireName] = useState("");
  const [newUmpireRole, setNewUmpireRole] = useState(
    "Official Umpire & Live Scorer"
  );
  const [newUmpirePhone, setNewUmpirePhone] = useState("");
  const [newUmpireSport, setNewUmpireSport] = useState("Cricket");
  const [generatedCredentials, setGeneratedCredentials] = useState<{
    name: string;
    email: string;
    password: string;
    role: string;
  } | null>(null);
  const [addingUmpire, setAddingUmpire] = useState(false);

  // ── Rules Modal ──
  const [editingRule, setEditingRule] =
    useState<Partial<TournamentRule> | null>(null);
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);

  // ── Announcements Modal ──
  const [editingAnn, setEditingAnn] =
    useState<Partial<StoredAnnouncement> | null>(null);
  const [isAnnModalOpen, setIsAnnModalOpen] = useState(false);

  // ── Committee Modal ──
  const [editingMember, setEditingMember] =
    useState<Partial<StoredCommitteeMember> | null>(null);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);

  // ── Squads State ──
  const [selectedSquadSport, setSelectedSquadSport] = useState("cricket");
  const [selectedSquadGender, setSelectedSquadGender] = useState<
    "male" | "female"
  >("male");
  const [selectedSquadClass, setSelectedSquadClass] = useState("bscs-3a");
  const [,] = useState<string | null>(null); // reserved for future accordion

  const [showAddSquadModal, setShowAddSquadModal] = useState(false);
  const [newSquadCaptain, setNewSquadCaptain] = useState("");
  const [newSquadViceCaptain, setNewSquadViceCaptain] = useState("");
  const [newSquadManager, setNewSquadManager] = useState("");

  const [showAddPlayerModal, setShowAddPlayerModal] = useState<{
    teamId: string;
    sportId: string;
  } | null>(null);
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
  const loadData = useCallback(async () => {
    try {
      const [
        matchesRes,
        umpiresRes,
        contentRes,
        tournamentsRes,
        poolRes,
        repsRes,
        squadsRes,
        customTemplatesRes,
      ] = await Promise.all([
        fetch("/api/admin/matches?all=true", { cache: "no-store" }),
        fetch("/api/admin/umpires", { cache: "no-store" }),
        fetch("/api/admin/content", { cache: "no-store" }),
        fetch("/api/admin/tournament?all=true", { cache: "no-store" }),
        fetch("/api/admin/classes", { cache: "no-store" }),
        fetch("/api/admin/reps", { cache: "no-store" }),
        fetch("/api/admin/squads", { cache: "no-store" }),
        fetch("/api/admin/schedule/custom-import", { cache: "no-store" }),
      ]);
      const responses = [
        matchesRes,
        umpiresRes,
        contentRes,
        tournamentsRes,
        poolRes,
        repsRes,
        squadsRes,
        customTemplatesRes,
      ];
      const failedResponse = responses.find((response) => !response.ok);
      if (failedResponse) {
        throw new Error(
          await getApiErrorMessage(failedResponse, "Admin data request failed")
        );
      }

      const [
        matchesData,
        umpiresData,
        contentData,
        tournamentsData,
        poolData,
        repsData,
        squadsData,
      ] = await Promise.all(responses.map((response) => response.json()));
      const nextMatches: EnrichedMatch[] = matchesData.matches || [];
      setMatches(nextMatches);
      setSelectedMatchIds((selected) =>
        selected.filter((matchId) =>
          nextMatches.some(
            (match) => match.id === matchId && match.status === "scheduled"
          )
        )
      );
      setUmpires(umpiresData.umpires || []);
      if (contentData.data) {
        setRules(contentData.data.rules || []);
        setAnnouncements(contentData.data.announcements || []);
        setCommittee(contentData.data.committee || []);
        if (contentData.data.contact) setContact(contentData.data.contact);
        if (contentData.data.tournament)
          setTournament(contentData.data.tournament);
        if (contentData.data.champions)
          setChampions(contentData.data.champions);
        if (contentData.data.gallery) setGallery(contentData.data.gallery);
      }
      setTournaments(tournamentsData.tournaments || []);
      const tournamentList = (tournamentsData.tournaments ||
        []) as TournamentListItem[];
      const currentTournament =
        tournamentList.find(
          (item) => item.id === contentData.data?.tournament?.id
        ) ??
        tournamentList.find(
          (item) => item.status === "live" || item.status === "registration"
        ) ??
        tournamentList[0];
      const availableClassIds = (poolData.classes || []).map(
        (entry: ClassPoolEntry) => entry.id
      );
      const availableClassIdSet = new Set(availableClassIds);
      setTournamentSports(
        (currentTournament?.sports ?? []).map((sport) => ({
          ...sport,
          dayTimings: sanitizeDayTimingsList(sport.dayTimings),
          genderScheduleMode: sport.genderScheduleMode ?? "time_blocks",
          genderDayAssignments: sport.genderDayAssignments,
          genderDayTimings: sport.genderDayTimings
            ? {
              ...(sport.genderDayTimings.male
                ? { male: sanitizeDayTimingsList(sport.genderDayTimings.male) }
                : {}),
              ...(sport.genderDayTimings.female
                ? {
                  female: sanitizeDayTimingsList(
                    sport.genderDayTimings.female
                  ),
                }
                : {}),
            }
            : undefined,
          classIds: {
            male: (sport.classIds?.male ?? availableClassIds).filter(
              (id: string) => availableClassIdSet.has(id)
            ),
            female: (sport.classIds?.female ?? availableClassIds).filter(
              (id: string) => availableClassIdSet.has(id)
            ),
          },
        }))
      );
      setClassPool(poolData.classes || []);
      setClassReps(repsData.reps || []);
      setSquads(squadsData.squads || []);
      if (squadsData.classes) setClassesList(squadsData.classes);
      if (squadsData.sports) setSportsListArray(squadsData.sports);
      setAdminLoadError(null);
    } catch (err) {
      console.error("Failed to load admin data:", err);
      setAdminLoadError(
        err instanceof Error ? err.message : "Failed to load admin data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const sportsList = useMemo(() => {
    const set = new Set(matches.map((m) => m.sportName));
    return Array.from(set);
  }, [matches]);

  const filteredMatches = useMemo(() => {
    return matches
      .filter((m) => {
        const matchText =
          `${m.homeTeamName} vs ${m.awayTeamName} ${m.sportName} ${m.venueName} ${m.id}`.toLowerCase();
        const matchesSearch =
          !deferredSearch || matchText.includes(deferredSearch.toLowerCase());
        const matchesSport =
          selectedSport === "all" || m.sportName === selectedSport;
        const matchesDay =
          selectedDay === "all" || String(m.day) === selectedDay;
        const matchesGender =
          selectedGender === "all" || m.gender === selectedGender;
        return matchesSearch && matchesSport && matchesDay && matchesGender;
      })
      .sort(
        (a, b) =>
          a.day - b.day ||
          (a.startMinutes ?? 0) - (b.startMinutes ?? 0) ||
          a.id.localeCompare(b.id)
      );
  }, [matches, deferredSearch, selectedSport, selectedDay, selectedGender]);

  const selectableFilteredMatchIds = useMemo(
    () =>
      filteredMatches
        .filter((match) => match.status === "scheduled")
        .map((match) => match.id),
    [filteredMatches]
  );
  const allFilteredMatchesSelected =
    selectableFilteredMatchIds.length > 0 &&
    selectableFilteredMatchIds.every((matchId) =>
      selectedMatchIds.includes(matchId)
    );

  const editableTeamOptions = useMemo(() => {
    if (!editingFixture) return [];
    const target = matches.find((match) => match.id === editingFixture.matchId);
    if (
      !target ||
      typeof target.homeTeamId !== "string" ||
      typeof target.awayTeamId !== "string" ||
      target.status !== "scheduled" ||
      target.winner
    ) {
      return [];
    }

    const suffix = target.gender === "male" ? "-m" : "-f";
    const availableTeamIds = new Set(
      matches
        .filter(
          (match) =>
            match.id !== target.id &&
            match.sportId === target.sportId &&
            match.gender === target.gender &&
            match.round === target.round &&
            typeof match.homeTeamId === "string" &&
            typeof match.awayTeamId === "string" &&
            match.status === "scheduled" &&
            !match.winner
        )
        .flatMap((match) => [match.homeTeamId, match.awayTeamId])
        .filter((team): team is string => typeof team === "string")
    );
    if (typeof target.homeTeamId === "string")
      availableTeamIds.add(target.homeTeamId);
    if (typeof target.awayTeamId === "string")
      availableTeamIds.add(target.awayTeamId);

    return classPool.filter((entry) =>
      availableTeamIds.has(`${entry.id}${suffix}`)
    );
  }, [editingFixture, matches, classPool]);

  const stats = useMemo(() => {
    const tournamentIsLive = tournament.status === "live";
    return {
      total: matches.length,
      assigned: matches.filter((m) => m.assignment?.umpireName).length,
      live: tournamentIsLive
        ? matches.filter((m) => m.status === "live").length
        : 0,
      finished: tournamentIsLive
        ? matches.filter((m) => m.status === "finished").length
        : 0,
    };
  }, [matches, tournament.status]);

  // ── Match Assignment Actions ──
  const getSportDefaultRules = (
    sportId: string,
    sportName: string,
    gender: string
  ) => {
    const g = gender.toUpperCase();
    const sid = sportId.toLowerCase();
    if (sid.includes("cricket"))
      return `Rules for ${sportName} (${g}): Full ICC T10/T20 rules apply. ${sid.includes("female") || g === "FEMALE" ? "Women's" : "Men's"} match. Max 10 overs. Report 15 minutes before toss.`;
    if (sid.includes("football") || sid.includes("soccer"))
      return `Rules for ${sportName} (${g}): Two 15-minute halves (30 min total). Standard FIFA rules. No offside in gala format. Report 10 minutes before kickoff.`;
    if (sid.includes("basketball"))
      return `Rules for ${sportName} (${g}): Four 8-minute quarters (32 min total). 2-point and 3-point shots apply. Standard FIBA rules. Report 10 minutes before tip-off.`;
    if (sid.includes("badminton"))
      return `Rules for ${sportName} (${g}): Best of 3 sets, 21 points each. Standard BWF rules. Shuttle provided. Report 10 minutes before match.`;
    if (
      sid.includes("tabletennis") ||
      sid.includes("table tennis") ||
      sid.includes("tt")
    )
      return `Rules for ${sportName} (${g}): Best of 5 games, 11 points each. Standard ITTF rules. Ball and table provided. Report 10 minutes before match.`;
    if (sid.includes("tugofwar") || sid.includes("tug"))
      return `Rules for ${sportName} (${g}): Best of 3 pulls. Standard Tug of War rules apply. Report 10 minutes before event.`;
    if (sid.includes("volleyball"))
      return `Rules for ${sportName} (${g}): Best of 3 sets, 25 points each. Standard FIVB rules. Report 10 minutes before match.`;
    return `Rules for ${sportName} (${g}): Standard DCS Sports Gala rules apply. Duration strictly enforced. Report 10 minutes before start.`;
  };

  const openAssignModal = (match: EnrichedMatch) => {
    setEditingMatch(match);
    setAssignUmpireId(
      match.assignment?.umpireId ||
      (umpires[0]?.id ? String(umpires[0].id) : "")
    );
    setAssignTask(match.assignment?.task || "Lead Match Umpire & Live Scorer");
    setAssignRules(
      match.assignment?.rules ||
      getSportDefaultRules(match.sportId, match.sportName, match.gender)
    );
  };

  const handleSaveAssignment = async () => {
    if (!editingMatch) return;
    const chosenUmpire = umpires.find((u) => String(u.id) === assignUmpireId);
    if (!chosenUmpire) {
      showAdminNotice("Select a registered umpire.");
      return;
    }
    setSavingAssignment(true);

    try {
      const res = await fetch("/api/admin/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: editingMatch.id,
          umpireId: String(chosenUmpire.id),
          task: assignTask,
          rules: assignRules,
        }),
      });

      if (res.ok) {
        setSuccessToast(
          `Umpire assigned for ${editingMatch.homeTeamName} vs ${editingMatch.awayTeamName}!`
        );
        setTimeout(() => setSuccessToast(null), 3000);
        setEditingMatch(null);
        await loadData();
      } else {
        showAdminNotice(await getApiErrorMessage(res, "Failed to save assignment."));
      }
    } catch {
      showAdminNotice("Error saving assignment.");
    } finally {
      setSavingAssignment(false);
    }
  };

  const handleBulkAssignUmpire = async () => {
    if (!selectedMatchIds.length || !bulkUmpireId) {
      showAdminNotice("Select at least one scheduled match and an umpire.");
      return;
    }
    setSavingBulkAssignment(true);
    try {
      const response = await fetch("/api/admin/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchIds: selectedMatchIds,
          umpireId: bulkUmpireId,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        showAdminNotice(
          result.error || "Could not assign the umpire to these matches."
        );
        return;
      }
      const umpire = umpires.find((item) => String(item.id) === bulkUmpireId);
      setSuccessToast(
        `${umpire?.name || "Umpire"} assigned to ${result.count} match${result.count === 1 ? "" : "es"}.`
      );
      setTimeout(() => setSuccessToast(null), 3000);
      setSelectedMatchIds([]);
      await loadData();
    } catch (error) {
      showAdminNotice(
        error instanceof Error
          ? error.message
          : "Could not assign the umpire to these matches."
      );
    } finally {
      setSavingBulkAssignment(false);
    }
  };

  const handleUnassign = async (matchId: string) => {
    if (
      !(await requestConfirmation(
        "Are you sure you want to unassign the umpire from this fixture?"
      ))
    )
      return;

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
        showAdminNotice(await getApiErrorMessage(res, "Failed to unassign umpire."));
      }
    } catch {
      showAdminNotice("Error unassigning umpire.");
    }
  };

  // ── Umpire Management Actions ──
  const handleAddUmpire = async () => {
    if (!newUmpireName.trim()) {
      showAdminNotice("Please enter umpire name.");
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
        showAdminNotice(await getApiErrorMessage(res, "Failed to create umpire."));
      }
    } catch {
      showAdminNotice("Error creating umpire.");
    } finally {
      setAddingUmpire(false);
    }
  };

  const handleDeleteUmpire = async (id: string, name: string) => {
    if (
      !(await requestConfirmation(
        `Are you sure you want to remove umpire "${name}"?`
      ))
    )
      return;

    try {
      const res = await fetch(`/api/admin/umpires?id=${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setSuccessToast(`Umpire ${name} removed.`);
        setTimeout(() => setSuccessToast(null), 3000);
        await loadData();
      } else {
        showAdminNotice(await getApiErrorMessage(res, "Failed to delete umpire."));
      }
    } catch {
      showAdminNotice("Failed to delete umpire.");
    }
  };

  // ── Content CRUD Helpers ──
  const uploadAdminMedia = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.set("file", file);
    const response = await fetch("/api/admin/media", {
      method: "POST",
      body: formData,
    });
    const result = await response.json();
    if (!response.ok || typeof result.url !== "string") {
      throw new Error(result.error || "Could not upload the selected media.");
    }
    return result.url;
  };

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
    } else {
      showAdminNotice(await getApiErrorMessage(res, "Failed to save rule."));
    }
  };

  const handleDeleteRule = async (id: string) => {
    if (
      !(await requestConfirmation("Are you sure you want to delete this rule?"))
    )
      return;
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
    } else {
      showAdminNotice(await getApiErrorMessage(res, "Failed to delete rule."));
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
          date:
            editingAnn.date ||
            new Date().toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            }),
        },
      }),
    });

    if (res.ok) {
      setSuccessToast(`Announcement ${isNew ? "published" : "updated"}!`);
      setTimeout(() => setSuccessToast(null), 3000);
      setIsAnnModalOpen(false);
      setEditingAnn(null);
      await loadData();
    } else {
      showAdminNotice(await getApiErrorMessage(res, "Failed to save announcement."));
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!(await requestConfirmation("Delete this announcement?"))) return;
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
    } else {
      showAdminNotice(await getApiErrorMessage(res, "Failed to delete announcement."));
    }
  };

  const handleSaveMember = async () => {
    if (!editingMember?.name || !editingMember?.role) return;
    if (!editingMember.email?.trim() || !editingMember.phone?.trim()) {
      showAdminNotice(
        "Add a contact email and phone number for this committee member."
      );
      return;
    }
    const isNew = !editingMember.id;

    setSavingContentPhoto(true);
    try {
      const image = committeePhoto
        ? await uploadAdminMedia(committeePhoto)
        : editingMember.image || "/Images/DCS Sports society Logo.jpg";
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "committee",
          action: isNew ? "create" : "update",
          data: { ...editingMember, image },
        }),
      });
      const result = await res.json();
      if (!res.ok)
        throw new Error(result.error || "Failed to save committee member.");
      setSuccessToast(`Committee member ${isNew ? "added" : "updated"}!`);
      setTimeout(() => setSuccessToast(null), 3000);
      setIsMemberModalOpen(false);
      setEditingMember(null);
      setCommitteePhoto(null);
      await loadData();
    } catch (error) {
      showAdminNotice(
        error instanceof Error
          ? error.message
          : "Error saving committee member."
      );
    } finally {
      setSavingContentPhoto(false);
    }
  };

  const handleDeleteMember = async (id: string) => {
    if (!(await requestConfirmation("Remove this committee member?"))) return;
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
    } else {
      showAdminNotice(await getApiErrorMessage(res, "Failed to remove committee member."));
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
      setSuccessToast(
        "Contact information & society details saved successfully!"
      );
      setTimeout(() => setSuccessToast(null), 3000);
    } else {
      showAdminNotice(await getApiErrorMessage(res, "Failed to save contact details."));
    }
  };

  // ── Champions CRUD Handlers ──
  const handleSaveChampion = async () => {
    if (!editingChampion?.sportId || !editingChampion?.championClassId) {
      showAdminNotice("Please select a sport and champion team.");
      return;
    }
    const isNew = !editingChampion.id;
    setSavingContentPhoto(true);
    try {
      const photoUrl = championPhoto
        ? await uploadAdminMedia(championPhoto)
        : isNew
          ? undefined
          : editingChampion.photoUrl || undefined;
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
            photoUrl,
          },
        }),
      });
      if (res.ok) {
        setSuccessToast(
          isNew ? "Champion record added!" : "Champion record updated!"
        );
        setTimeout(() => setSuccessToast(null), 3000);
        setIsChampionModalOpen(false);
        setEditingChampion(null);
        setChampionPhoto(null);
        await loadData();
        router.refresh();
      } else {
        const result = await res.json();
        showAdminNotice(result.error || "Failed to save champion record.");
      }
    } catch (error) {
      showAdminNotice(
        error instanceof Error ? error.message : "Error saving champion record."
      );
    } finally {
      setSavingContentPhoto(false);
    }
  };

  const handleDeleteChampion = async (id: string) => {
    if (
      !(await requestConfirmation(
        "Are you sure you want to remove this champion record?"
      ))
    )
      return;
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
        router.refresh();
      } else {
        showAdminNotice(
          await getApiErrorMessage(res, "Failed to delete champion record.")
        );
      }
    } catch (error) {
      showAdminNotice(
        error instanceof Error ? error.message : "Error deleting champion record."
      );
    }
  };

  // ── Gallery CRUD Handlers ──
  const handleSaveGalleryItem = async () => {
    if (!editingGalleryItem?.label) {
      showAdminNotice("Please provide a moment label.");
      return;
    }
    const mediaType = editingGalleryItem.mediaType || "photo";
    const selectedFile = mediaType === "video" ? galleryVideo : galleryPhoto;
    const existingMediaUrl = mediaType === "video"
      ? editingGalleryItem.videoUrl
      : editingGalleryItem.photoUrl;
    if (!selectedFile && !existingMediaUrl) {
      showAdminNotice(`Please choose a ${mediaType} for this gallery moment.`);
      return;
    }
    setSavingContentPhoto(true);
    try {
      const mediaUrl = selectedFile
        ? await uploadAdminMedia(selectedFile)
        : existingMediaUrl;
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
            photoUrl: mediaType === "photo" ? mediaUrl : undefined,
            videoUrl: mediaType === "video" ? mediaUrl : undefined,
          },
        }),
      });
      if (res.ok) {
        setSuccessToast("Moment added to gallery!");
        setTimeout(() => setSuccessToast(null), 3000);
        setIsGalleryModalOpen(false);
        setEditingGalleryItem(null);
        setGalleryPhoto(null);
        setGalleryVideo(null);
        await loadData();
      } else {
        const result = await res.json();
        showAdminNotice(result.error || "Failed to save gallery moment.");
      }
    } catch (error) {
      showAdminNotice(
        error instanceof Error ? error.message : "Error saving gallery item."
      );
    } finally {
      setSavingContentPhoto(false);
    }
  };

  const handleDeleteGalleryItem = async (id: string) => {
    if (!(await requestConfirmation("Remove this tournament moment?"))) return;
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
      } else {
        showAdminNotice(await getApiErrorMessage(res, "Error removing gallery item."));
      }
    } catch {
      showAdminNotice("Error removing gallery item.");
    }
  };

  // ── Sport Gender Divisions ──
  const handleSaveSports = async (): Promise<boolean> => {
    if (tournamentSports.length === 0) {
      showAdminNotice(
        "No sport configuration is available for the current tournament."
      );
      return false;
    }
    const invalidDivision = tournamentSports.find(
      (sport) =>
        (sport.maleEnabled &&
          (sport.classIds?.male?.length ?? classPool.length) < 2) ||
        (sport.femaleEnabled &&
          (sport.classIds?.female?.length ?? classPool.length) < 2)
    );
    if (invalidDivision) {
      showAdminNotice(
        `${invalidDivision.name} needs at least two classes in each enabled gender pool.`
      );
      return false;
    }
    const sportsToSave = tournamentSports.map(includeGenderBlocksInSportHours);
    setTournamentSports(sportsToSave);
    setSavingSports(true);
    try {
      const currentTournament = tournaments.find(
        (item) => item.id === tournament.id
      );
      if (!currentTournament) {
        showAdminNotice(
          "The current tournament was not found. Make a tournament current first."
        );
        return false;
      }
      const res = await fetch("/api/admin/tournament", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: currentTournament.id,
          sports: sportsToSave,
        }),
      });
      const data = await readApiJson<Record<string, unknown>>(
        res,
        "Failed to save sport settings."
      );
      if (res.ok) {
        setSuccessToast(
          "Sport gender divisions saved! Regenerate the schedule to apply changes."
        );
        setTimeout(() => setSuccessToast(null), 4000);
        return true;
      } else {
        showAdminNotice(data.error || "Failed to save sport settings.");
        return false;
      }
    } catch {
      showAdminNotice("Error saving sport settings.");
      return false;
    } finally {
      setSavingSports(false);
    }
  };

  // ── Edit Match Fixture ──
  const openEditFixture = (m: EnrichedMatch) => {
    const startParts = m.startTimeFormatted?.match(/(\d+):(\d+)\s*(AM|PM)/i);
    let startTime = "09:00";
    if (startParts) {
      let h = Number(startParts[1]);
      const min = startParts[2];
      const period = startParts[3].toUpperCase();
      if (period === "PM" && h !== 12) h += 12;
      if (period === "AM" && h === 12) h = 0;
      startTime = `${String(h).padStart(2, "0")}:${min}`;
    }
    if (typeof m.startMinutes === "number") {
      startTime = `${String(Math.floor(m.startMinutes / 60)).padStart(2, "0")}:${String(m.startMinutes % 60).padStart(2, "0")}`;
    }
    const [hh, mm] = startTime.split(":").map(Number);
    const configuredDuration = tournamentSports.find(
      (sport) => sport.sportId === m.sportId
    )?.matchDurationMinutes;
    const existingDuration =
      typeof m.startMinutes === "number" && typeof m.endMinutes === "number"
        ? m.endMinutes - m.startMinutes
        : undefined;
    const duration = configuredDuration ?? existingDuration ?? 30;
    const endTotal = hh * 60 + mm + duration;
    const endTime = `${String(Math.floor(endTotal / 60)).padStart(2, "0")}:${String(endTotal % 60).padStart(2, "0")}`;
    setEditingFixture({
      matchId: m.id,
      day: m.day,
      gender: m.gender,
      startTime,
      endTime,
      venueId: m.venueId || "",
      homeTeamId: typeof m.homeTeamId === "string" ? m.homeTeamId : "",
      awayTeamId: typeof m.awayTeamId === "string" ? m.awayTeamId : "",
      status:
        m.status === "live" ||
          m.status === "finished" ||
          m.status === "scheduled"
          ? m.status
          : "scheduled",
      winner: m.winner || "",
      homeScore: String(m.score?.home ?? ""),
      awayScore: String(m.score?.away ?? ""),
      scoreNote: m.score?.note || "",
    });
  };

  const handleSaveFixture = async () => {
    if (!editingFixture) return;
    setSavingFixture(true);
    try {
      const res = await fetch("/api/admin/matches", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: editingFixture.matchId,
          day: editingFixture.day,
          startTime: editingFixture.startTime,
          endTime: editingFixture.endTime,
          venueId: editingFixture.venueId,
          home: editingFixture.homeTeamId || undefined,
          away: editingFixture.awayTeamId || undefined,
          status: editingFixture.status,
          winner: editingFixture.winner || null,
          score:
            editingFixture.homeScore !== "" || editingFixture.awayScore !== ""
              ? {
                home: Number(editingFixture.homeScore) || 0,
                away: Number(editingFixture.awayScore) || 0,
                note: editingFixture.scoreNote || undefined,
              }
              : undefined,
        }),
      });
      const data = await readApiJson<Record<string, unknown>>(
        res,
        "Failed to save sport settings."
      );
      if (res.ok) {
        setSuccessToast("Fixture updated successfully!");
        setTimeout(() => setSuccessToast(null), 3000);
        setEditingFixture(null);
        await loadData();
      } else {
        showAdminNotice(data.error || "Failed to update fixture.");
      }
    } catch {
      showAdminNotice("Error updating fixture.");
    } finally {
      setSavingFixture(false);
    }
  };

  // ── Tournament Schedule & Pool Actions ──
  const handleImportCustomSchedule = async () => {
    if (!customScheduleFile || !customScheduleSportId) {
      showAdminNotice("Choose a sport and PDF file for the custom schedule.");
      return;
    }
    setIsGeneratingSchedule("schedule3");
    try {
      const formData = new FormData();
      formData.set("file", customScheduleFile);
      formData.set("sportId", customScheduleSportId);
      formData.set("gender", customScheduleGender);
      const res = await fetch("/api/admin/schedule/custom-import", {
        method: "POST",
        body: formData,
      });
      const data = await readApiJson<{
        ok?: boolean;
        template?: (typeof customTemplates)[number];
        matchCount?: number;
        tournamentDays?: number;
        error?: string;
      }>(res, "Failed to import custom schedule.");
      if (!res.ok || !data.ok) {
        showAdminNotice(data.error || "Failed to import the custom schedule.");
        return;
      }
      if (data.template) {
        const importedTemplate = data.template;
        setCustomTemplates((current) => [
          ...current.filter((template) => template.id !== importedTemplate.id),
          importedTemplate,
        ]);
      }
      setCustomScheduleFile(null);
      setSuccessToast(
        `Custom schedule imported: ${data.matchCount ?? 0} matches across ${data.tournamentDays ?? 1} day(s).`
      );
      setTimeout(() => setSuccessToast(null), 5000);
    } catch (error) {
      showAdminNotice(error instanceof Error ? error.message : "Failed to import custom schedule.");
    } finally {
      setIsGeneratingSchedule(null);
    }
  };

  const handleRemoveCustomSchedule = async (templateId: string) => {
    if (!(await requestConfirmation("Remove this uploaded custom schedule template?"))) return;
    try {
      const res = await fetch(
        `/api/admin/schedule/custom-import?id=${encodeURIComponent(templateId)}`,
        { method: "DELETE" }
      );
      const data = await readApiJson<{ ok?: boolean; error?: string }>(
        res,
        "Failed to remove custom schedule."
      );
      if (!res.ok || !data.ok) {
        showAdminNotice(data.error || "Failed to remove custom schedule.");
        return;
      }
      setCustomTemplates((current) =>
        current.filter((template) => template.id !== templateId)
      );
      setSuccessToast("Custom schedule removed.");
      setTimeout(() => setSuccessToast(null), 3000);
    } catch (error) {
      showAdminNotice(error instanceof Error ? error.message : "Failed to remove custom schedule.");
    }
  };

  const handleGenerateSchedule = async (
    strategy: "schedule1" | "schedule2" | "schedule3"
  ) => {
    if (strategy === "schedule3" && customTemplates.length === 0) {
      showAdminNotice(
        "Schedule 3 needs at least one uploaded custom PDF before it can generate. Select the sport and upload the PDF first."
      );
      return;
    }
    const strategyLabel =
      strategy === "schedule1"
        ? "Schedule 1"
        : strategy === "schedule2"
          ? "Schedule 2"
          : "Schedule 3";
    const dailyTargetNote =
      "Schedule 2 targets at least 5 and no more than 8 matches per sport per preliminary day (male and female combined), when fixture volume and capacity allow.";
    const confirmMessage =
      strategy === "schedule3"
        ? `Generate Schedule 3 using ${customTemplates.length} uploaded custom sport schedule${customTemplates.length === 1 ? "" : "s"} and automatically place every remaining sport and gender around them? All matches must keep at least 60 minutes of team rest and no class clashes.`
        : strategy === "schedule2"
        ? `Generate a ${tournament.days}-day Schedule 2 from the saved class pool, sport hours, and gender divisions? Schedule 2 finishes each round completely before starting the next (never mixed), maximizes total matches (e.g. 2–4 matches per team + Top 8/Top 4 playoffs, Round-Robin, or 2-Loss Double Elimination), avoids class clashes with ~45-minute rest gaps, and schedules finals on Day ${tournament.days}.${tournament.days <= 5 ? " Semifinals and other knockout matches may also be placed on the final day." : " No other matches are placed on the final day."} ${dailyTargetNote}`
        : `Generate a ${tournament.days}-day ${strategyLabel} from the saved tournament settings?${tournament.days <= 5 ? ` Finals and other knockout rounds may be scheduled on Day ${tournament.days}.` : ` All finals will be scheduled on Day ${tournament.days}, and no other matches will be placed on that day.`} ${dailyTargetNote}`;
    if (!(await requestConfirmation(confirmMessage))) return;
    setIsGeneratingSchedule(strategy);
    try {
      if (!(await handleSaveTournament())) return;
      if (!(await handleSaveSports())) return;
      let res = await fetch("/api/admin/schedule/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ strategy }),
      });
      if (res.status === 404 && strategy === "schedule3") {
        res = await fetch("/api/admin/schedule3", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ strategy }),
        });
      }
      const d = await readApiJson<{
        count?: number;
        summary?: {
          divisions?: Array<{ sportName: string; gender: string; format: string }>;
        };
      }>(res, "Failed to generate schedule");
      if (!res.ok) {
        showAdminNotice(d.error || "Failed to generate schedule");
        return;
      }
      const formatSummary =
        strategy === "schedule2" && d.summary?.divisions?.length
          ? ` Formats: ${d.summary.divisions
            .map((div: { sportName: string; gender: string; format: string }) =>
              `${div.sportName} (${div.gender === "male" ? "M" : "W"}: ${div.format.replace(/_/g, " ")})`
            )
            .slice(0, 4)
            .join(", ")}${d.summary.divisions.length > 4 ? "…" : ""}.`
          : "";
      setSuccessToast(
        `${strategyLabel} generated ${d.count} fixtures as a private draft.${formatSummary} It will be public only after you publish the tournament live.`
      );
      setTimeout(() => setSuccessToast(null), 5000);
      await loadData();
      setActiveTab("matches");
    } catch (err: unknown) {
      showAdminNotice(
        "Error generating schedule: " +
        (err instanceof Error ? err.message : String(err))
      );
    } finally {
      setIsGeneratingSchedule(null);
    }
  };

  const handleAddClassPoolEntry = async () => {
    try {
      const selectedProg =
        newClassProgram === "OTHER" ? customProgramName : newClassProgram;
      const cleanProg = selectedProg.trim().toUpperCase();
      if (!cleanProg) {
        showAdminNotice(
          "Please select or enter a degree program (e.g. BSCS, BSSE, BSIT)."
        );
        return;
      }
      const cleanSection = newClassSection.trim().toUpperCase();
      if (!cleanSection) {
        showAdminNotice("Please enter a section letter (e.g. A, B).");
        return;
      }
      const semNum = Number(newClassSemester);
      if (!semNum || semNum < 1 || semNum > 12) {
        showAdminNotice(
          "Please enter a valid semester number between 1 and 12."
        );
        return;
      }

      const res = await fetch("/api/admin/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program: cleanProg,
          semester: semNum,
          section: cleanSection,
        }),
      });
      const d = await res.json();
      if (res.ok) {
        setSuccessToast(`Class ${d.class.name} added to pool!`);
        setTimeout(() => setSuccessToast(null), 3000);
        setShowAddClassModal(false);
        setCustomProgramName("");
        await loadData();
      } else {
        showAdminNotice(d.error || "Failed to add class");
      }
    } catch (e: unknown) {
      showAdminNotice(
        (e instanceof Error ? e.message : String(e)) || "Failed to add class"
      );
    }
  };

  const handleDeleteClassPoolEntry = async (id: string, name: string) => {
    if (!(await requestConfirmation(`Delete class ${name} from pool?`))) return;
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
      } else {
        showAdminNotice(
          await getApiErrorMessage(res, "Failed to delete class")
        );
      }
    } catch (e: unknown) {
      showAdminNotice(e instanceof Error ? e.message : String(e));
    }
  };

  const handleAddClassRep = async () => {
    if (!newRepName.trim() || !newRepClassId) {
      showAdminNotice("Representative name and class are required.");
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
        showAdminNotice(d.error || "Failed to add representative");
      }
    } catch (e: unknown) {
      showAdminNotice(e instanceof Error ? e.message : String(e));
    }
  };

  const handleDeleteClassRep = async (id: string, name: string) => {
    if (
      !(await requestConfirmation(`Revoke representative account for ${name}?`))
    )
      return;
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
      } else {
        showAdminNotice(await getApiErrorMessage(res, "Failed to revoke representative."));
      }
    } catch (e: unknown) {
      showAdminNotice(e instanceof Error ? e.message : String(e));
    }
  };

  const copyTextToClipboard = async (text: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setSuccessToast(successMessage);
      setTimeout(() => setSuccessToast(null), 3000);
    } catch {
      showAdminNotice(
        "Could not copy to the clipboard. Check browser clipboard permissions and try again."
      );
    }
  };

  // ── Squads Actions ──
  const currentSelectedTeamId = `${selectedSquadClass}-${selectedSquadGender === "male" ? "m" : "f"}`;
  const activeSquad = useMemo(() => {
    return (
      squads.find(
        (s) =>
          s.teamId === currentSelectedTeamId && s.sportId === selectedSquadSport
      ) || null
    );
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
      setSuccessToast(
        `Squad created for ${currentSelectedTeamId.toUpperCase()} in ${selectedSquadSport}!`
      );
      setTimeout(() => setSuccessToast(null), 3000);
      setShowAddSquadModal(false);
      setNewSquadCaptain("");
      setNewSquadViceCaptain("");
      setNewSquadManager("");
      await loadData();
    } else {
      showAdminNotice(await getApiErrorMessage(res, "Failed to create squad."));
    }
  };

  const handleDeleteSquad = async (teamId: string, sportId: string) => {
    if (
      !(await requestConfirmation(
        `Are you sure you want to delete squad ${teamId} in ${sportId}?`
      ))
    )
      return;

    const res = await fetch(
      `/api/admin/squads?teamId=${teamId}&sportId=${sportId}`,
      {
        method: "DELETE",
      }
    );

    if (res.ok) {
      setSuccessToast("Squad deleted.");
      setTimeout(() => setSuccessToast(null), 3000);
      await loadData();
    } else {
      showAdminNotice(await getApiErrorMessage(res, "Failed to delete squad."));
    }
  };

  const handleAddPlayer = async () => {
    if (!showAddPlayerModal || !newPlayerName.trim() || !newPlayerRollNo.trim())
      return;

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
    } else {
      showAdminNotice(await getApiErrorMessage(res, "Failed to add player."));
    }
  };

  const handleRemovePlayer = async (
    teamId: string,
    sportId: string,
    rollNo: string,
    playerName: string
  ) => {
    if (
      !(await requestConfirmation(
        `Remove player ${playerName} (${rollNo}) from roster?`
      ))
    )
      return;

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
    } else {
      showAdminNotice(await getApiErrorMessage(res, "Failed to remove player."));
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-amber-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-300 font-medium">
            Loading DCS Admin Control Center...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-dashboard min-h-screen w-full min-w-0 overflow-x-clip bg-slate-950 text-slate-100 pb-20">
      <fieldset
        disabled={isOperationPending || isSearching || Boolean(confirmation)}
        aria-busy={isOperationPending || isSearching}
        className="admin-controls"
      >
        {/* Top Banner / Hero Header */}
        <div className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md sticky top-0 z-30">
          <div className="mx-auto flex min-w-0 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
            <div className="flex min-w-0 items-center gap-3">
              <Image
                src="/Images/DCS Sports society Logo.jpg"
                alt="DCS Sports Society"
                width={40}
                height={40}
                className="rounded-xl object-cover ring-2 ring-amber-400/40 shrink-0 sm:w-11 sm:h-11"
              />
              <div className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                  <h1 className="text-base sm:text-xl font-black tracking-tight text-white truncate">
                    DCS Sports Gala
                  </h1>
                  <span className="rounded-full border border-amber-500/30 bg-amber-500/20 px-2 py-0.5 text-[9px] sm:text-[10px] font-black text-amber-300">
                    ADMIN COMMAND CENTER
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                  NTU Faisalabad · Tournament & Society Control
                </p>
              </div>
            </div>

            <div className="flex min-w-0 items-center gap-2 w-full sm:w-auto">
              <Link
                href="/scorer"
                className="flex-1 sm:flex-none justify-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-600/30 transition-all flex items-center gap-1.5 text-center"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Umpire Panel View
              </Link>
              <Link
                href="/"
                className="flex-1 sm:flex-none justify-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 transition-all text-center"
              >
                Public Portal
              </Link>
            </div>
          </div>
        </div>

        <main className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
          {/* Toast */}
          {adminLoadError && (
            <p
              role="alert"
              className="mb-6 rounded-xl border border-red-800 bg-red-950/60 p-4 text-sm text-red-200"
            >
              Admin data could not be fully loaded: {adminLoadError}
            </p>
          )}
          {successToast && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-950/90 border border-emerald-500/40 text-emerald-200 text-sm flex items-center justify-between shadow-2xl">
              <div className="flex items-center gap-2">
                <span className="text-lg">✓</span>
                <span>{successToast}</span>
              </div>
              <button
                onClick={() => setSuccessToast(null)}
                className="text-emerald-400 hover:text-white"
              >
                ✕
              </button>
            </div>
          )}
          {isSearching && (
            <div
              role="status"
              className="mb-4 flex items-center gap-2 text-xs text-slate-300"
            >
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
              Updating fixture search…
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
                    Share these login credentials with the umpire. They can
                    login at{" "}
                    <code className="bg-slate-950 px-1.5 py-0.5 rounded text-amber-300">
                      /auth/login
                    </code>{" "}
                    and immediately manage their assigned fixtures in the Umpire
                    Console.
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
                        navigator.clipboard.writeText(
                          generatedCredentials.email
                        );
                        showAdminNotice("Email copied!");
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
                        navigator.clipboard.writeText(
                          generatedCredentials.password
                        );
                        showAdminNotice("Password copied!");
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
                    showAdminNotice(
                      "Full credentials text copied to clipboard!"
                    );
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
                    Representative Account for {generatedRepCredentials.name} (
                    {generatedRepCredentials.classId.toUpperCase()})
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">
                    Share these login credentials with the Class Representative.
                    They can login at{" "}
                    <code className="bg-slate-950 px-1.5 py-0.5 rounded text-blue-300">
                      /auth/login
                    </code>{" "}
                    and will be taken directly to their Class Squads portal.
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
                        navigator.clipboard.writeText(
                          generatedRepCredentials.email
                        );
                        showAdminNotice("Rep Email copied!");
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
                        navigator.clipboard.writeText(
                          generatedRepCredentials.password
                        );
                        showAdminNotice("Rep Password copied!");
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
                    showAdminNotice(
                      "Full rep credentials text copied to clipboard!"
                    );
                  }}
                  className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-slate-950 font-bold rounded-xl text-xs shadow-md transition-all active:scale-95"
                >
                  📋 Copy All Login Details
                </button>
              </div>
            </div>
          )}

          {/* ── TOURNAMENT CONTROL CENTER CARD (Admin Live / Coming Soon Switcher) ── */}
          <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-slate-800 border-2 border-slate-700/80 rounded-2xl sm:rounded-3xl p-4 sm:p-6 mb-6 sm:mb-8 shadow-xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <span className="text-2xl mt-0.5">🏆</span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Tournament Control Center
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider ${tournament.status === "live"
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          : tournament.status === "upcoming"
                            ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                            : "bg-slate-700 text-slate-300"
                          }`}
                      >
                        {tournament.status === "live"
                          ? "🟢 LIVE (Visible to Students)"
                          : tournament.status === "upcoming"
                            ? "🟡 UPCOMING ('Coming Soon')"
                            : "⚪ COMPLETED"}
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-2xl font-black text-white leading-tight">
                      {tournament.name}
                    </h2>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-400 pl-0 sm:pl-9">
                  <span>
                    📅{" "}
                    <strong className="text-slate-200">
                      {tournament.startDate} to {tournament.endDate}
                    </strong>
                  </span>
                  <span>
                    ⏰{" "}
                    <strong className="text-slate-200">
                      {formatTournamentTime(tournament.dayStartTime)} –{" "}
                      {formatTournamentTime(tournament.dayEndTime)} daily
                    </strong>
                  </span>
                  <span>
                    📍{" "}
                    <strong className="text-slate-200">
                      {tournament.venue}
                    </strong>
                  </span>
                  <span>
                    🎓{" "}
                    <strong className="text-slate-200">
                      Session: {tournament.session}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
                {tournament.status === "live" ? (
                  <button
                    disabled={savingTournament}
                    onClick={() => handleSaveTournament("upcoming")}
                    className="w-full sm:w-auto justify-center px-4 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-bold rounded-xl text-xs transition-all shadow-sm active:scale-95 flex items-center gap-2 text-center"
                  >
                    <span>⏳</span>
                    <span>Set to Coming Soon</span>
                  </button>
                ) : (
                  <button
                    disabled={savingTournament || isGeneratingSchedule !== null}
                    title="Generate the latest Schedule 2 fixtures, validate them, and publish the tournament."
                    onClick={handleLaunchNow}
                    className="w-full sm:w-auto justify-center px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold rounded-xl text-xs transition-all shadow-lg active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 flex items-center gap-2 text-center"
                  >
                    <span>🚀</span>
                    <span>Launch Now</span>
                  </button>
                )}

                <button
                  onClick={() => setActiveTab("tournament")}
                  className="w-full sm:w-auto justify-center px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold rounded-xl text-xs transition-all shadow-sm text-center"
                >
                  ⚙️ Tournament Settings
                </button>
              </div>
            </div>
          </div>

          {showTournamentLaunchModal && (
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                  setShowTournamentLaunchModal(false);
                }
              }}
            >
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="tournament-launch-title"
                className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:p-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2
                      id="tournament-launch-title"
                      className="text-lg font-bold text-white"
                    >
                      Launch tournament
                    </h2>
                    <p className="mt-1 text-sm text-slate-400">
                      Schedule the public launch in Pakistan time, or publish
                      the schedule immediately.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTournamentLaunchModal(false)}
                    aria-label="Close launch options"
                    className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    ✕
                  </button>
                </div>

                <label
                  htmlFor="scheduled-launch-at"
                  className="mt-5 block text-xs font-semibold text-slate-200"
                >
                  Scheduled launch date &amp; time (Pakistan time)
                  <input
                    id="scheduled-launch-at"
                    type="datetime-local"
                    value={scheduledLaunchAt}
                    onChange={(event) =>
                      setScheduledLaunchAt(event.target.value)
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </label>
                <p className="mt-2 text-xs text-slate-400">
                  Choose a future time to publish automatically. Use Launch Now
                  for an immediate launch.
                </p>

                {tournament.scheduleLaunchAt && (
                  <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3">
                    <p className="text-xs font-bold text-amber-200">
                      Current countdown:{" "}
                      {new Date(`${tournament.scheduleLaunchAt}:00+05:00`).toLocaleString(
                        "en-PK",
                        {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "Asia/Karachi",
                        }
                      )}
                    </p>
                    <p className="mt-1 text-[11px] text-amber-100/70">
                      Cancel this launch to stop automatic publishing.
                    </p>
                  </div>
                )}

                {matches.length === 0 && (
                  <p className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
                    Generate and validate the tournament schedule before
                    scheduling or launching it.
                  </p>
                )}

                <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setShowTournamentLaunchModal(false)}
                    className="min-h-10 rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  {tournament.scheduleLaunchAt && (
                    <button
                      type="button"
                      disabled={savingTournament}
                      onClick={handleCancelScheduledTournamentLaunch}
                      className="min-h-10 rounded-xl border border-red-400/40 bg-red-400/10 px-4 py-2 text-xs font-bold text-red-200 hover:bg-red-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Cancel Scheduled Launch
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={savingTournament || !scheduledLaunchAt}
                    onClick={handleScheduleTournamentLaunch}
                    className="min-h-10 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Schedule Launch
                  </button>
                  <button
                    type="button"
                    disabled={savingTournament || matches.length === 0}
                    onClick={() => handleSaveTournament("live")}
                    className="min-h-10 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {savingTournament ? "Publishing..." : "Launch Now"}
                  </button>
                </div>
              </section>
            </div>
          )}

          {/* Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4 mb-6 sm:mb-8">
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl sm:rounded-2xl p-3 sm:p-4 shadow-lg">
              <p className="text-[10px] sm:text-xs uppercase tracking-wider text-slate-400 font-semibold truncate">
                {tournament.status === "live"
                  ? "Total Fixtures"
                  : "Draft Fixtures"}
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-white mt-0.5 sm:mt-1">
                {stats.total}
              </p>
              <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 sm:mt-1 truncate">
                {tournament.status === "live"
                  ? "Across sports"
                  : "Private draft"}
              </p>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl sm:rounded-2xl p-3 sm:p-4 shadow-lg">
              <p className="text-[10px] sm:text-xs uppercase tracking-wider text-amber-400 font-semibold truncate">
                Umpires Assigned
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-amber-300 mt-0.5 sm:mt-1">
                {stats.assigned}
              </p>
              <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 sm:mt-1 truncate">
                {stats.total - stats.assigned} unassigned
              </p>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl sm:rounded-2xl p-3 sm:p-4 shadow-lg">
              <p className="text-[10px] sm:text-xs uppercase tracking-wider text-emerald-400 font-semibold truncate">
                Live Broadcasts
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-emerald-300 mt-0.5 sm:mt-1 flex items-center gap-1.5 sm:gap-2">
                {stats.live}
                {stats.live > 0 && (
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                )}
              </p>
              <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 sm:mt-1 truncate">
                Active games
              </p>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl sm:rounded-2xl p-3 sm:p-4 shadow-lg">
              <p className="text-[10px] sm:text-xs uppercase tracking-wider text-sky-400 font-semibold truncate">
                Completed
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-sky-300 mt-0.5 sm:mt-1">
                {stats.finished}
              </p>
              <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 sm:mt-1 truncate">
                With results
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="mb-6 relative">
            {/* Scroll fade indicator */}
            <div className="absolute right-0 top-0 bottom-2.5 w-8 bg-gradient-to-l from-slate-950 to-transparent pointer-events-none z-10 rounded-r-xl" />
            <div
              className="flex min-w-0 overflow-x-auto gap-1.5 border-b border-slate-800 pb-2.5 px-4 sm:px-6 scroll-smooth"
              style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
            >
              {(
                [
                  { id: "tournament", label: "🏆 Tournament", badge: null },
                  {
                    id: "classes",
                    label: "🏛️ Class Pool",
                    badge: classPool.length,
                  },
                  {
                    id: "reps",
                    label: "👤 Class Reps",
                    badge: classReps.length,
                  },
                  {
                    id: "matches",
                    label:
                      tournament.status === "live" ? "⚔️ Matches" : "📋 Draft",
                    badge: matches.length,
                  },
                  { id: "umpires", label: "⚖️ Umpires", badge: umpires.length },
                  { id: "heads", label: "👑 Sport Heads", badge: null },
                  { id: "rules", label: "📜 Rules", badge: rules.length },
                  {
                    id: "announcements",
                    label: "📢 Notices",
                    badge: announcements.length,
                  },
                  {
                    id: "committee",
                    label: "🤝 Committee",
                    badge: committee.length,
                  },
                  { id: "contact", label: "📞 Contact", badge: null },
                  { id: "squads", label: "👥 Squads", badge: squads.length },
                  {
                    id: "champions",
                    label: "🥇 Champions",
                    badge: champions.length,
                  },
                  { id: "gallery", label: "📸 Gallery", badge: gallery.length },
                ] as { id: TabType; label: string; badge: number | null }[]
              ).map(({ id, label, badge }) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`min-h-10 shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-[11px] font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 ${activeTab === id
                    ? "bg-amber-400 text-slate-950 shadow-md"
                    : "bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800"
                    }`}
                >
                  {label}
                  {badge !== null && badge >= 0 && (
                    <span
                      className={`inline-flex items-center justify-center rounded-full min-w-[18px] h-[18px] px-1 text-[10px] font-extrabold leading-none ${activeTab === id
                        ? "bg-slate-950/20 text-slate-950"
                        : "bg-slate-700 text-slate-300"
                        }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* ── TAB 0: TOURNAMENT LIFE CYCLE & CONFIGURATION ── */}
          {activeTab === "tournament" && (
            <div className="space-y-6">
              <section className="rounded-3xl border border-slate-800 bg-slate-900 p-5 shadow-xl">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-white">
                      Tournament Management
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      Create drafts, switch the current tournament, or
                      permanently remove a tournament and its unshared
                      operations.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNewTournamentStartDate(tournament.startDate);
                      setNewTournamentEndDate(tournament.endDate);
                      setNewTournamentName("");
                      setNewTournamentSession("");
                      setShowCreateTournament((visible) => !visible);
                    }}
                    className="rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                  >
                    {showCreateTournament ? "Cancel" : "+ Create Tournament"}
                  </button>
                </div>

                {showCreateTournament && (
                  <div className="mb-5 grid grid-cols-1 gap-3 rounded-2xl border border-slate-700 bg-slate-950/70 p-4 sm:grid-cols-2 lg:grid-cols-5">
                    <label className="text-xs text-slate-300">
                      Tournament name
                      <input
                        required
                        value={newTournamentName}
                        onChange={(event) =>
                          setNewTournamentName(event.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                        placeholder="e.g. Spring Sports Gala"
                      />
                    </label>
                    <label className="text-xs text-slate-300">
                      Session
                      <input
                        value={newTournamentSession}
                        onChange={(event) =>
                          setNewTournamentSession(event.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                        placeholder="e.g. Spring 2027"
                      />
                    </label>
                    <label className="text-xs text-slate-300">
                      Start date
                      <input
                        type="date"
                        required
                        value={newTournamentStartDate}
                        onChange={(event) =>
                          setNewTournamentStartDate(event.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                      />
                    </label>
                    <label className="text-xs text-slate-300">
                      End date
                      <input
                        type="date"
                        required
                        min={newTournamentStartDate || undefined}
                        value={newTournamentEndDate}
                        onChange={(event) =>
                          setNewTournamentEndDate(event.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                      />
                      <span className="mt-1 block text-slate-500">
                        {
                          getTournamentEventDatesInRange(
                            newTournamentStartDate,
                            newTournamentEndDate
                          ).length
                        }{" "}
                        weekdays; weekends excluded.
                      </span>
                    </label>
                    <button
                      type="button"
                      disabled={
                        !newTournamentName.trim() ||
                        getTournamentEventDatesInRange(
                          newTournamentStartDate,
                          newTournamentEndDate
                        ).length < 2 ||
                        getTournamentEventDatesInRange(
                          newTournamentStartDate,
                          newTournamentEndDate
                        ).length > 30
                      }
                      onClick={handleCreateTournament}
                      className="self-end rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Save Draft
                    </button>
                  </div>
                )}

                {tournaments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-700 p-4 text-sm text-slate-400">
                    No tournaments found.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {tournaments.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {item.session} · {item.startDate} · {item.days} days
                            · {item.status}
                            {item.id === tournament.id ? " · CURRENT" : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          {item.id !== tournament.id &&
                            item.status !== "completed" && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleMakeTournamentCurrent(item.id)
                                }
                                className="rounded-lg border border-sky-500/40 px-3 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/10"
                              >
                                Make Current
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => handleDeleteTournament(item)}
                            className="rounded-lg border border-red-500/40 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-500/10"
                          >
                            Delete
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-6">
                  <div>
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>🏆</span> Tournament Life Cycle & Public Visibility
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Control tournament edition details and whether the
                      schedule is published live to students or displayed as
                      Coming Soon.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={savingTournament}
                      title="Launch publishes the currently saved and validated tournament schedule."
                      onClick={() =>
                        handleSaveTournament(
                          tournament.status === "live" ? "upcoming" : "live"
                        )
                      }
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${tournament.status === "live"
                        ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30"
                        : "bg-emerald-500 text-slate-950 hover:bg-emerald-400 font-extrabold"
                        }`}
                    >
                      {tournament.status === "live"
                        ? "⏳ Set to Coming Soon"
                        : "🚀 Launch & Go Live Now"}
                    </button>
                  </div>
                </div>

                {/* Dynamic Schedule Engine Card */}
                <div className="bg-gradient-to-r from-amber-500/15 via-slate-950 to-amber-500/15 border-2 border-amber-400/50 rounded-2xl p-4 sm:p-5 mb-6 shadow-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400 text-slate-950">
                        ⚡ Dynamic Tournament Engine
                      </span>
                      <h4 className="text-base sm:text-lg font-black text-white mt-1.5 flex items-center gap-2">
                        Choose a Schedule Generation Method
                      </h4>
                      <p className="text-xs text-slate-300 mt-1 max-w-xl leading-relaxed">
                        Both methods use your saved class pool, sport daily
                        hours, gender divisions, and venue settings. Schedule 2
                        is built completely from scratch as a dynamic adaptive
                        engine with ~45-minute team rest gaps.
                      </p>
                    </div>
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-64">
                      <button
                        disabled={Boolean(isGeneratingSchedule)}
                        onClick={() => handleGenerateSchedule("schedule1")}
                        className="w-full justify-center rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-3 text-center text-xs font-black text-slate-950 shadow-lg transition-all hover:from-amber-300 hover:to-amber-400 active:scale-95 disabled:opacity-50"
                      >
                        {isGeneratingSchedule === "schedule1"
                          ? "Generating Schedule 1..."
                          : "Schedule 1 — Current Method"}
                      </button>
                      <button
                        disabled={Boolean(isGeneratingSchedule)}
                        onClick={() => handleGenerateSchedule("schedule2")}
                        className="w-full justify-center rounded-xl border border-cyan-300/50 bg-cyan-400/10 px-5 py-3 text-center text-xs font-black text-cyan-100 transition-all hover:bg-cyan-400/20 active:scale-95 disabled:opacity-50"
                      >
                        {isGeneratingSchedule === "schedule2"
                          ? "Generating Schedule 2..."
                          : "Schedule 2 — Adaptive Multi-Format"}
                      </button>
                      <button
                        disabled={Boolean(isGeneratingSchedule)}
                        onClick={() => handleGenerateSchedule("schedule3")}
                        className="w-full justify-center rounded-xl border border-fuchsia-300/50 bg-fuchsia-400/10 px-5 py-3 text-center text-xs font-black text-fuchsia-100 transition-all hover:bg-fuchsia-400/20 active:scale-95 disabled:opacity-50"
                      >
                        {isGeneratingSchedule === "schedule3"
                          ? "Generating Schedule 3..."
                          : "Schedule 3 — Uploaded PDF + Auto Fill"}
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
                    Schedule 1 uses fixed single-elimination knockout with
                    60-minute rest. Schedule 2 builds from scratch round by
                    round (never mixing Round 1 and Round 2), maximizes total
                    fun matches to fit your days and sport hours (such as
                    2–4 guaranteed matches per team with Top 8 or Top 4
                    playoffs, Round-Robin, or Double Elimination), and prevents
                    class clashes with ~45-minute rest gaps.
                  </p>
                </div>

                <div className="mb-6 rounded-2xl border border-fuchsia-400/30 bg-fuchsia-400/5 p-4 sm:p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div className="min-w-0">
                      <h4 className="text-sm font-black text-fuchsia-100">
                        Schedule 3 — Upload custom sport PDFs
                      </h4>
                      <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-slate-400">
                        Upload a PDF for a sport that has already been manually scheduled.
                        Schedule 3 keeps those exact fixtures and automatically schedules
                        every other sport/division around them.
                      </p>
                    </div>
                    <div className="grid w-full gap-2 md:grid-cols-[minmax(150px,1fr)_120px_minmax(220px,1.4fr)_auto] lg:w-auto lg:min-w-[720px]">
                      <label className="text-[11px] font-bold text-slate-300">
                        Sport
                        <select
                          value={customScheduleSportId}
                          onChange={(event) => setCustomScheduleSportId(event.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                        >
                          <option value="">Select sport</option>
                          {tournamentSports.map((sport) => (
                            <option key={sport.sportId} value={sport.sportId}>
                              {sport.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[11px] font-bold text-slate-300">
                        Division
                        <select
                          value={customScheduleGender}
                          onChange={(event) =>
                            setCustomScheduleGender(event.target.value as "male" | "female")
                          }
                          className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                        >
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                        </select>
                      </label>
                      <label className="text-[11px] font-bold text-slate-300">
                        Schedule PDF
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={(event) => setCustomScheduleFile(event.target.files?.[0] ?? null)}
                          className="mt-1 block w-full rounded-xl border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-fuchsia-400 file:px-2 file:py-1 file:text-[10px] file:font-black file:text-slate-950"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={Boolean(isGeneratingSchedule) || !customScheduleFile || !customScheduleSportId}
                        onClick={handleImportCustomSchedule}
                        className="h-10 self-end rounded-xl bg-fuchsia-400 px-4 text-xs font-black text-slate-950 hover:bg-fuchsia-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isGeneratingSchedule === "schedule3" ? "Importing..." : "Import PDF"}
                      </button>
                    </div>
                  </div>

                  {customTemplates.length > 0 && (
                    <div className="mt-4 space-y-2">
                      {customTemplates.map((template) => (
                        <div
                          key={template.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2"
                        >
                          <div className="min-w-0 text-xs">
                            <span className="font-bold text-slate-200">
                              {tournamentSports.find((sport) => sport.sportId === template.sportId)?.name ??
                                template.sportId}
                              {" · "}
                              {template.gender === "male" ? "Male" : "Female"}
                            </span>
                            <span className="ml-2 text-slate-400">
                              {template.fileName} · {template.matches.length} matches
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomSchedule(template.id)}
                            className="rounded-lg border border-red-400/30 px-2.5 py-1 text-[10px] font-bold text-red-300 hover:bg-red-400/10"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sport Categories, Gender Divisions & Daily Operating Hours Card */}
                <div className="rounded-2xl border border-slate-700 bg-slate-950/60 p-5 mb-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        <span>⚥</span> Sport Categories, Gender Divisions &amp;
                        Daily Hours
                      </h4>
                      <p className="text-xs text-slate-400 mt-1">
                        Toggle gender divisions and configure individual
                        starting and closing times for each sport across each
                        day of the tournament.
                      </p>
                    </div>
                    <button
                      onClick={handleSaveSports}
                      disabled={savingSports || tournamentSports.length === 0}
                      className="shrink-0 px-4 py-2 bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-bold rounded-xl text-xs transition-all active:scale-95"
                    >
                      {savingSports
                        ? "Saving..."
                        : "💾 Save Sports Configuration"}
                    </button>
                  </div>
                  {tournamentSports.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">
                      Sport settings are being loaded for the current
                      tournament. Reload this page if they do not appear.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {tournamentSports.map((sport, idx) => {
                        const sportEmojis: Record<string, string> = {
                          cricket: "🏏",
                          football: "⚽",
                          basketball: "🏀",
                          badminton: "🏸",
                          tugofwar: "🤼",
                          tabletennis: "🏓",
                          volleyball: "🏐",
                        };
                        const emoji = sportEmojis[sport.sportId] ?? "🎽";
                        const isExpanded = expandedSportTiming.has(
                          sport.sportId
                        );
                        const hasGenderTimeBlocks =
                          sport.sportId === "badminton" ||
                          sport.sportId === "tabletennis";

                        return (
                          <div
                            key={sport.sportId}
                            className="rounded-xl border border-slate-700 bg-slate-900/80 p-4 transition-all"
                          >
                            <div className="flex items-center justify-between gap-2 mb-3">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-lg">{emoji}</span>
                                <div className="min-w-0">
                                  <span className="font-bold text-sm text-white block truncate">
                                    {sport.name}
                                  </span>
                                  <span className="text-[10px] text-slate-400 block">
                                    {sport.matchDurationMinutes}m match ·{" "}
                                    {sport.bufferMinutes}m buffer
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setExpandedSportTiming((current) => {
                                    const next = new Set(current);
                                    if (isExpanded) next.delete(sport.sportId);
                                    else next.add(sport.sportId);
                                    return next;
                                  });
                                }}
                                className="text-[11px] font-bold px-2 py-1 rounded-lg border border-slate-700 bg-slate-950 text-amber-300 hover:bg-slate-800 transition flex items-center gap-1 shrink-0"
                              >
                                <span>⏰</span>
                                <span>
                                  {isExpanded
                                    ? "Hide Hours ▲"
                                    : "Daily Hours ▼"}
                                </span>
                              </button>
                            </div>

                            <div className="flex gap-2">
                              {/* Male Toggle */}
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...tournamentSports];
                                  updated[idx] = adaptSportScheduleForDays(
                                    {
                                      ...sport,
                                      maleEnabled: !sport.maleEnabled,
                                    },
                                    tournament.days,
                                    tournament.days,
                                    classPool.length
                                  );
                                  setTournamentSports(updated);
                                }}
                                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${sport.maleEnabled
                                  ? "bg-blue-500/20 border-blue-400 text-blue-300"
                                  : "bg-slate-800 border-slate-700 text-slate-500"
                                  }`}
                              >
                                <span>♂</span> Men{" "}
                                {sport.maleEnabled ? "✓" : "✗"}
                              </button>
                              {/* Female Toggle */}
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...tournamentSports];
                                  updated[idx] = adaptSportScheduleForDays(
                                    {
                                      ...sport,
                                      femaleEnabled: !sport.femaleEnabled,
                                    },
                                    tournament.days,
                                    tournament.days,
                                    classPool.length
                                  );
                                  setTournamentSports(updated);
                                }}
                                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${sport.femaleEnabled
                                  ? "bg-pink-500/20 border-pink-400 text-pink-300"
                                  : "bg-slate-800 border-slate-700 text-slate-500"
                                  }`}
                              >
                                <span>♀</span> Women{" "}
                                {sport.femaleEnabled ? "✓" : "✗"}
                              </button>
                            </div>

                            <div className="mt-3 space-y-3">
                              {(["male", "female"] as const).map((gender) => {
                                const selectedClassIds =
                                  sport.classIds?.[gender] ??
                                  classPool.map((entry) => entry.id);
                                const classPoolKey = `${sport.sportId}:${gender}`;
                                const isClassPoolCollapsed =
                                  !expandedClassPools.has(classPoolKey);
                                return (
                                  <div
                                    key={gender}
                                    className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        aria-expanded={!isClassPoolCollapsed}
                                        onClick={() => {
                                          setExpandedClassPools((current) => {
                                            const next = new Set(current);
                                            if (next.has(classPoolKey))
                                              next.delete(classPoolKey);
                                            else next.add(classPoolKey);
                                            return next;
                                          });
                                        }}
                                        className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                                      >
                                        <span className="text-[11px] font-semibold text-slate-300">
                                          {gender === "male"
                                            ? "Men's"
                                            : "Women's"}{" "}
                                          class pool
                                          <span className="ml-1 font-normal text-slate-500">
                                            ({selectedClassIds.length} selected)
                                          </span>
                                        </span>
                                        <span className="shrink-0 text-[10px] font-semibold text-sky-300">
                                          {isClassPoolCollapsed
                                            ? "Show +"
                                            : "Hide −"}
                                        </span>
                                      </button>
                                      {!isClassPoolCollapsed && (
                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            disabled={classPool.length === 0}
                                            onClick={() => {
                                              const updated = [
                                                ...tournamentSports,
                                              ];
                                              updated[idx] = {
                                                ...sport,
                                                classIds: {
                                                  male:
                                                    sport.classIds?.male ??
                                                    classPool.map(
                                                      (entry) => entry.id
                                                    ),
                                                  female:
                                                    sport.classIds?.female ??
                                                    classPool.map(
                                                      (entry) => entry.id
                                                    ),
                                                  [gender]: classPool.map(
                                                    (entry) => entry.id
                                                  ),
                                                },
                                              };
                                              setTournamentSports(updated);
                                            }}
                                            className="text-[10px] font-semibold text-sky-300 hover:text-sky-200 disabled:opacity-40"
                                          >
                                            Select all
                                          </button>
                                          <button
                                            type="button"
                                            disabled={
                                              selectedClassIds.length === 0
                                            }
                                            onClick={() => {
                                              const updated = [
                                                ...tournamentSports,
                                              ];
                                              updated[idx] = {
                                                ...sport,
                                                classIds: {
                                                  male:
                                                    sport.classIds?.male ??
                                                    classPool.map(
                                                      (entry) => entry.id
                                                    ),
                                                  female:
                                                    sport.classIds?.female ??
                                                    classPool.map(
                                                      (entry) => entry.id
                                                    ),
                                                  [gender]: [],
                                                },
                                              };
                                              setTournamentSports(updated);
                                            }}
                                            className="text-[10px] font-semibold text-slate-400 hover:text-white disabled:opacity-40"
                                          >
                                            Clear
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                    {!isClassPoolCollapsed && (
                                      <>
                                        {classPool.length === 0 ? (
                                          <p className="text-[10px] text-slate-500">
                                            Add classes to the main class pool
                                            first.
                                          </p>
                                        ) : (
                                          <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
                                            {classPool.map((entry) => {
                                              const selected =
                                                selectedClassIds.includes(
                                                  entry.id
                                                );
                                              return (
                                                <label
                                                  key={entry.id}
                                                  className={`flex min-h-9 cursor-pointer items-center gap-2 rounded-md border px-2 py-1.5 text-left text-[10px] font-medium transition ${selected
                                                    ? "border-sky-500/60 bg-sky-500/15 text-sky-100 hover:bg-sky-500/25"
                                                    : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-600 hover:bg-slate-800 hover:text-white"
                                                    }`}
                                                >
                                                  <input
                                                    type="checkbox"
                                                    checked={selected}
                                                    onChange={() => {
                                                      const nextSelection =
                                                        selected
                                                          ? selectedClassIds.filter(
                                                            (id) =>
                                                              id !== entry.id
                                                          )
                                                          : [
                                                            ...selectedClassIds,
                                                            entry.id,
                                                          ];
                                                      const updated = [
                                                        ...tournamentSports,
                                                      ];
                                                      updated[idx] = {
                                                        ...sport,
                                                        classIds: {
                                                          male:
                                                            sport.classIds
                                                              ?.male ??
                                                            classPool.map(
                                                              (item) => item.id
                                                            ),
                                                          female:
                                                            sport.classIds
                                                              ?.female ??
                                                            classPool.map(
                                                              (item) => item.id
                                                            ),
                                                          [gender]:
                                                            nextSelection,
                                                        },
                                                      };
                                                      setTournamentSports(
                                                        updated
                                                      );
                                                    }}
                                                    className="h-4 w-4 shrink-0 cursor-pointer accent-sky-400"
                                                  />
                                                  <span className="truncate">
                                                    {entry.name}
                                                  </span>
                                                </label>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                              <p className="text-[10px] text-slate-500">
                                Click a class to add or remove it from this
                                division. Selections are separate for each sport
                                and gender.
                              </p>
                              <div className="mt-3 rounded-lg border border-violet-500/30 bg-violet-500/5 p-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <p className="text-[11px] font-bold text-violet-200">
                                      Preliminary group mode
                                    </p>
                                    <p className="text-[10px] text-slate-400">
                                      When enabled, Round 1 and later preliminary rounds only pair teams inside the same group.
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const enabled = !sport.usePreliminaryGroups;
                                      const preliminaryGroups: Partial<Record<"male" | "female", string[][]>> =
                                        sport.preliminaryGroups ?? {};
                                      if (enabled) {
                                        for (const gender of ["male", "female"] as const) {
                                          const selected = sport.classIds?.[gender] ?? classPool.map((entry) => entry.id);
                                          if ((preliminaryGroups[gender]?.length ?? 0) === 0 && selected.length > 0) {
                                            const groups: string[][] = [[], [], [], []];
                                            selected.forEach((classId, index) => {
                                              groups[index % 4].push(classId);
                                            });
                                            preliminaryGroups[gender] = groups;
                                          }
                                        }
                                      }
                                      const updated = [...tournamentSports];
                                      updated[idx] = {
                                        ...sport,
                                        usePreliminaryGroups: enabled,
                                        preliminaryGroups,
                                      };
                                      setTournamentSports(updated);
                                    }}
                                    className={`rounded-lg border px-3 py-1.5 text-[10px] font-bold transition ${
                                      sport.usePreliminaryGroups
                                        ? "border-violet-400 bg-violet-400 text-slate-950"
                                        : "border-slate-700 bg-slate-950 text-slate-300 hover:border-violet-400"
                                    }`}
                                  >
                                    {sport.usePreliminaryGroups ? "✓ Fixed Groups ON" : "Use Fixed Groups"}
                                  </button>
                                </div>

                                {sport.usePreliminaryGroups && (
                                  <div className="mt-3 space-y-3">
                                    {(["male", "female"] as const).map((gender) => {
                                      const selected = sport.classIds?.[gender] ?? classPool.map((entry) => entry.id);
                                      const groups = sport.preliminaryGroups?.[gender] ?? [[], [], [], []];
                                      return (
                                        <div key={gender} className="rounded-lg border border-slate-800 bg-slate-950/50 p-2">
                                          <div className="mb-2 flex items-center justify-between gap-2">
                                            <span className="text-[10px] font-bold text-slate-300">
                                              {gender === "male" ? "Men" : "Women"} groups
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const balanced: string[][] = [[], [], [], []];
                                                selected.forEach((classId, index) => balanced[index % 4].push(classId));
                                                const updated = [...tournamentSports];
                                                updated[idx] = {
                                                  ...sport,
                                                  preliminaryGroups: {
                                                    ...sport.preliminaryGroups,
                                                    [gender]: balanced,
                                                  },
                                                };
                                                setTournamentSports(updated);
                                              }}
                                              className="text-[10px] font-bold text-violet-300 hover:text-violet-200"
                                            >
                                              Rebalance 4 groups
                                            </button>
                                          </div>
                                          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
                                            {groups.map((group, groupIndex) => (
                                              <div key={groupIndex} className="rounded-md border border-slate-800 p-2">
                                                <p className="mb-1.5 text-[10px] font-black text-slate-300">
                                                  Group {String.fromCharCode(65 + groupIndex)}
                                                </p>
                                                <div className="max-h-32 space-y-1 overflow-y-auto">
                                                  {selected.map((classId) => {
                                                    const entry = classPool.find((item) => item.id === classId);
                                                    if (!entry) return null;
                                                    const checked = group.includes(classId);
                                                    return (
                                                      <label key={classId} className="flex items-center gap-1.5 text-[9px] text-slate-300">
                                                        <input
                                                          type="checkbox"
                                                          checked={checked}
                                                          onChange={() => {
                                                            const nextGroups = (sport.preliminaryGroups?.[gender] ?? [[], [], [], []]).map(
                                                              (items, index) =>
                                                                index === groupIndex
                                                                  ? checked
                                                                    ? items.filter((id) => id !== classId)
                                                                    : [...items, classId]
                                                                  : items.filter((id) => id !== classId)
                                                            );
                                                            const updated = [...tournamentSports];
                                                            updated[idx] = {
                                                              ...sport,
                                                              preliminaryGroups: {
                                                                ...sport.preliminaryGroups,
                                                                [gender]: nextGroups,
                                                              },
                                                            };
                                                            setTournamentSports(updated);
                                                          }}
                                                          className="h-3 w-3 accent-violet-400"
                                                        />
                                                        <span className="truncate">{entry.name}</span>
                                                      </label>
                                                    );
                                                  })}
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Expanded Daily Hours for this sport */}
                            {isExpanded && hasGenderTimeBlocks && (
                              <div className="mt-3 space-y-3 border-t border-slate-800 pt-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-slate-300">
                                    Gender Scheduling Format
                                  </span>
                                  <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[10px] font-bold">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const updated = [...tournamentSports];
                                        updated[idx] = {
                                          ...sport,
                                          genderScheduleMode: "time_blocks",
                                        };
                                        setTournamentSports(updated);
                                      }}
                                      className={`rounded-md px-2 py-1 transition ${(sport.genderScheduleMode ?? "time_blocks") === "time_blocks"
                                        ? "bg-amber-400 text-slate-950"
                                        : "text-slate-400 hover:text-white"
                                        }`}
                                    >
                                      ⏱ Time Blocks
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const updated = [...tournamentSports];
                                        updated[idx] = {
                                          ...sport,
                                          genderScheduleMode: "split_days",
                                          genderDayAssignments:
                                            sport.genderDayAssignments ??
                                            buildSplitDaysPreset(
                                              tournament.days,
                                              "2w_2m"
                                            ),
                                        };
                                        setTournamentSports(updated);
                                      }}
                                      className={`rounded-md px-2 py-1 transition ${sport.genderScheduleMode === "split_days"
                                        ? "bg-emerald-400 text-slate-950"
                                        : "text-slate-400 hover:text-white"
                                        }`}
                                    >
                                      📅 Split by Days
                                    </button>
                                  </div>
                                </div>

                                {sport.genderScheduleMode === "split_days" ? (
                                  <div className="space-y-2.5 rounded-lg border border-emerald-900/50 bg-emerald-950/20 p-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                                      <span className="text-[10px] font-semibold text-emerald-300">
                                        Dedicated Gender Days (click day to toggle W / M / Both)
                                      </span>
                                      <div className="flex flex-wrap gap-1">
                                        {(
                                          [
                                            { id: "2w_2m", label: "2W · 2M (per 4d)" },
                                            { id: "1w_3m", label: "1W · 3M (per 4d)" },
                                            { id: "alt", label: "Alternating" },
                                          ] as const
                                        ).map((preset) => (
                                          <button
                                            key={preset.id}
                                            type="button"
                                            onClick={() => {
                                              const updated = [...tournamentSports];
                                              updated[idx] = {
                                                ...sport,
                                                genderScheduleMode: "split_days",
                                                genderDayAssignments:
                                                  buildSplitDaysPreset(
                                                    tournament.days,
                                                    preset.id
                                                  ),
                                              };
                                              setTournamentSports(updated);
                                            }}
                                            className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 hover:border-emerald-400 hover:text-white"
                                          >
                                            {preset.label}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {Array.from(
                                        { length: tournament.days },
                                        (_, dayIdx) => {
                                          const day = dayIdx + 1;
                                          const isFinalDay = day === tournament.days;
                                          const fDays =
                                            sport.genderDayAssignments?.female ?? [];
                                          const mDays =
                                            sport.genderDayAssignments?.male ?? [];
                                          const hasF = isFinalDay || fDays.includes(day);
                                          const hasM = isFinalDay || mDays.includes(day);
                                          const badge =
                                            hasF && hasM
                                              ? "Both"
                                              : hasF
                                                ? "Women"
                                                : "Men";
                                          const pillClass = isFinalDay
                                            ? "border-amber-500/40 bg-amber-500/15 text-amber-300 cursor-default"
                                            : hasF && hasM
                                              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                              : hasF
                                                ? "border-pink-500/40 bg-pink-500/15 text-pink-300"
                                                : "border-blue-500/40 bg-blue-500/15 text-blue-300";
                                          return (
                                            <button
                                              key={day}
                                              type="button"
                                              disabled={isFinalDay}
                                              onClick={() => {
                                                const nextF = new Set(fDays);
                                                const nextM = new Set(mDays);
                                                if (hasF && !hasM) {
                                                  nextF.delete(day);
                                                  nextM.add(day);
                                                } else if (!hasF && hasM) {
                                                  nextF.add(day);
                                                  nextM.add(day);
                                                } else {
                                                  nextF.add(day);
                                                  nextM.delete(day);
                                                }
                                                const updated = [...tournamentSports];
                                                updated[idx] = {
                                                  ...sport,
                                                  genderScheduleMode: "split_days",
                                                  genderDayAssignments: {
                                                    female: [...nextF].sort((a, b) => a - b),
                                                    male: [...nextM].sort((a, b) => a - b),
                                                  },
                                                };
                                                setTournamentSports(updated);
                                              }}
                                              className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition ${pillClass}`}
                                            >
                                              D{day}: {isFinalDay ? "Finals" : badge}
                                            </button>
                                          );
                                        }
                                      )}
                                    </div>
                                    <p className="text-[10px] text-slate-400">
                                      On dedicated days, that gender uses the full sport hours configured below.
                                    </p>
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-300">
                                      <span>Daily court/table time blocks</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const updated = [...tournamentSports];
                                          const courtDays = Array.from(
                                            { length: tournament.days },
                                            (_, index) => ({
                                              day: index + 1,
                                              startMinutes: 840,
                                              endMinutes: 960,
                                            })
                                          );
                                          updated[idx] = {
                                            ...sport,
                                            dayTimings: courtDays,
                                            genderDayTimings: {
                                              female: courtDays.map((timing) => ({
                                                ...timing,
                                                endMinutes: 900,
                                              })),
                                              male: courtDays.map((timing) => ({
                                                ...timing,
                                                startMinutes: 900,
                                              })),
                                            },
                                          };
                                          setTournamentSports(updated);
                                        }}
                                        className="text-amber-400 hover:underline text-[10px]"
                                        title="Reset to women 2:00–3:00 PM, then men 3:00–4:00 PM"
                                      >
                                        Reset to 2–4 PM
                                      </button>
                                    </div>
                                    <p className="text-[10px] text-slate-500">
                                      Sport hours expand automatically to contain
                                      both gender blocks.
                                    </p>
                                  </>
                                )}
                                {sport.genderScheduleMode !== "split_days" && (["female", "male"] as const).map((gender) => (
                                  <div
                                    key={gender}
                                    className={`rounded-lg border p-2 ${gender === "female"
                                      ? "border-pink-900/70 bg-pink-950/20"
                                      : "border-blue-900/70 bg-blue-950/20"
                                      }`}
                                  >
                                    <div className="mb-1.5 text-[10px] font-semibold text-slate-300">
                                      {gender === "female"
                                        ? "Women — first block"
                                        : "Men — after women"}
                                    </div>
                                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                                      {Array.from(
                                        { length: tournament.days },
                                        (_, dayIndex) => {
                                          const day = dayIndex + 1;
                                          const timing =
                                            sport.genderDayTimings?.[
                                              gender
                                            ]?.find((item) => item.day === day);
                                          const fallback =
                                            gender === "female"
                                              ? {
                                                startMinutes: 840,
                                                endMinutes: 900,
                                              }
                                              : {
                                                startMinutes: 900,
                                                endMinutes: 960,
                                              };
                                          const startMinutes =
                                            timing?.startMinutes ??
                                            fallback.startMinutes;
                                          const endMinutes =
                                            timing?.endMinutes ??
                                            fallback.endMinutes;
                                          const format = (minutes: number) =>
                                            `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
                                          return (
                                            <div
                                              key={day}
                                              className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-800 bg-slate-950/80 px-2 py-1 text-xs"
                                            >
                                              <span className="w-11 shrink-0 text-[11px] font-semibold text-slate-300">
                                                Day {day}
                                              </span>
                                              <div className="flex flex-1 items-center gap-1">
                                                <input
                                                  type="time"
                                                  value={format(startMinutes)}
                                                  onChange={(event) => {
                                                    const parsedMinutes =
                                                      parseTimeInputToMinutes(
                                                        event.target.value
                                                      );
                                                    if (parsedMinutes === null)
                                                      return;
                                                    updateSportGenderTiming(
                                                      sport.sportId,
                                                      gender,
                                                      day,
                                                      "startMinutes",
                                                      parsedMinutes,
                                                      {
                                                        startMinutes,
                                                        endMinutes,
                                                      }
                                                    );
                                                  }}
                                                  className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                                                />
                                                <span className="text-[10px] text-slate-500">
                                                  to
                                                </span>
                                                <input
                                                  type="time"
                                                  value={format(endMinutes)}
                                                  onChange={(event) => {
                                                    const parsedMinutes =
                                                      parseTimeInputToMinutes(
                                                        event.target.value
                                                      );
                                                    if (parsedMinutes === null)
                                                      return;
                                                    updateSportGenderTiming(
                                                      sport.sportId,
                                                      gender,
                                                      day,
                                                      "endMinutes",
                                                      parsedMinutes,
                                                      {
                                                        startMinutes,
                                                        endMinutes,
                                                      }
                                                    );
                                                  }}
                                                  className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                                                />
                                              </div>
                                            </div>
                                          );
                                        }
                                      )}
                                    </div>
                                  </div>
                                ))}
                                {sport.genderScheduleMode !== "split_days" && (
                                  <p className="text-[10px] italic text-slate-400">
                                    Women play first each day, followed by men.
                                    Both blocks must fit within 2:00–4:00 PM.
                                  </p>
                                )}
                              </div>
                            )}

                            {isExpanded && (!hasGenderTimeBlocks || sport.genderScheduleMode === "split_days") && (
                              <div className="mt-3 pt-3 border-t border-slate-800 space-y-2">
                                <div className="flex items-center justify-between text-[11px] text-slate-300 font-semibold mb-1">
                                  <span>Daily Start &amp; Close</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = [...tournamentSports];
                                      const defaultDayTimings =
                                        tournament.dayTimings.map((t) => {
                                          const [sh, sm] = (
                                            t.startTime || "10:00"
                                          )
                                            .split(":")
                                            .map(Number);
                                          const [eh, em] = (
                                            t.endTime || "16:20"
                                          )
                                            .split(":")
                                            .map(Number);
                                          return {
                                            day: t.day,
                                            startMinutes:
                                              (sh || 0) * 60 + (sm || 0),
                                            endMinutes:
                                              (eh || 0) * 60 + (em || 0),
                                          };
                                        });
                                      updated[idx] = {
                                        ...sport,
                                        dayTimings: defaultDayTimings,
                                      };
                                      setTournamentSports(updated);
                                    }}
                                    className="text-amber-400 hover:underline text-[10px]"
                                    title="Reset daily hours to match the tournament daily schedule"
                                  >
                                    Reset to tournament
                                  </button>
                                </div>

                                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                  {Array.from(
                                    { length: tournament.days },
                                    (_, dIdx) => {
                                      const dayNum = dIdx + 1;
                                      const currentTiming =
                                        sport.dayTimings?.find(
                                          (dt) => dt.day === dayNum
                                        );
                                      const tournDay =
                                        tournament.dayTimings[dIdx];
                                      const [tSh, tSm] = (
                                        tournDay?.startTime ||
                                        tournament.dayStartTime ||
                                        "10:00"
                                      )
                                        .split(":")
                                        .map(Number);
                                      const [tEh, tEm] = (
                                        tournDay?.endTime ||
                                        tournament.dayEndTime ||
                                        "16:20"
                                      )
                                        .split(":")
                                        .map(Number);

                                      const startMinutes =
                                        currentTiming?.startMinutes ??
                                        (tSh || 0) * 60 + (tSm || 0);
                                      const endMinutes =
                                        currentTiming?.endMinutes ??
                                        (tEh || 0) * 60 + (tEm || 0);

                                      const startTimeStr = `${String(Math.floor(startMinutes / 60)).padStart(2, "0")}:${String(startMinutes % 60).padStart(2, "0")}`;
                                      const endTimeStr = `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`;

                                      return (
                                        <div
                                          key={dayNum}
                                          className="flex items-center justify-between gap-1.5 bg-slate-950/80 px-2 py-1 rounded-lg border border-slate-800 text-xs"
                                        >
                                          <span className="font-semibold text-slate-300 w-11 text-[11px] shrink-0">
                                            Day {dayNum}
                                          </span>
                                          <div className="flex items-center gap-1 flex-1">
                                            <input
                                              type="time"
                                              value={startTimeStr}
                                              onChange={(e) => {
                                                const newStart =
                                                  parseTimeInputToMinutes(
                                                    e.target.value
                                                  );
                                                if (newStart === null) return;
                                                updateSportTiming(
                                                  sport.sportId,
                                                  dayNum,
                                                  "startMinutes",
                                                  newStart,
                                                  { startMinutes, endMinutes }
                                                );
                                              }}
                                              className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none focus:border-amber-400 w-full"
                                            />
                                            <span className="text-slate-500 text-[10px]">
                                              to
                                            </span>
                                            <input
                                              type="time"
                                              value={endTimeStr}
                                              onChange={(e) => {
                                                const newEnd =
                                                  parseTimeInputToMinutes(
                                                    e.target.value
                                                  );
                                                if (newEnd === null) return;
                                                updateSportTiming(
                                                  sport.sportId,
                                                  dayNum,
                                                  "endMinutes",
                                                  newEnd,
                                                  { startMinutes, endMinutes }
                                                );
                                              }}
                                              className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none focus:border-amber-400 w-full"
                                            />
                                          </div>
                                        </div>
                                      );
                                    }
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-400 italic">
                                  Matches for {sport.name} on each day will only
                                  be placed within these hours.
                                </p>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Status Radio / Buttons */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <div
                    onClick={() =>
                      setTournament({ ...tournament, status: "upcoming" })
                    }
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
                    <h4 className="text-sm font-bold text-white mt-3">
                      Upcoming / Coming Soon
                    </h4>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Students visiting the portal see a prominent
                      &ldquo;Tournament Coming Soon&rdquo; notice with dates.
                      Public schedule is locked until launch.
                    </p>
                  </div>

                  <div
                    className={`rounded-2xl p-4 border ${tournament.status === "live"
                      ? "bg-emerald-500/10 border-emerald-400/80 shadow-md ring-1 ring-emerald-400"
                      : "bg-slate-950/60 border-slate-800"
                      }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xl">🟢</span>
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                        Active
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-white mt-3">
                      Live & Publicly Active
                    </h4>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Use Launch Tournament above to schedule the public
                      launch or publish the schedule immediately.
                    </p>
                  </div>

                  <div
                    onClick={() =>
                      setTournament({ ...tournament, status: "completed" })
                    }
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
                    <h4 className="text-sm font-bold text-white mt-3">
                      Tournament Concluded
                    </h4>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Gala has concluded. Final results, hall of fame, and
                      trophy winners are permanently archived.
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
                      onChange={(e) =>
                        setTournament({ ...tournament, name: e.target.value })
                      }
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
                      onChange={(e) =>
                        setTournament({
                          ...tournament,
                          session: e.target.value,
                        })
                      }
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
                      onChange={(e) =>
                        updateTournamentDateRange(
                          e.target.value,
                          tournament.endDate
                        )
                      }
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Weekend dates are excluded from the tournament-day count.
                    </p>
                  </div>

                  <div>
                    <div className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5">
                      <p className="text-xs font-semibold text-slate-300">
                        Tournament days
                      </p>
                      <p className="mt-1 text-sm font-bold text-white">
                        {tournament.days} weekdays
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {tournament.days <= 5
                          ? `Day ${tournament.days} may include finals and other knockout matches.`
                          : `Day ${tournament.days} is reserved for finals.`}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Tournament End Date
                    </label>
                    <input
                      type="date"
                      min={tournament.startDate}
                      value={tournament.endDate}
                      onChange={(e) =>
                        updateTournamentDateRange(
                          tournament.startDate,
                          e.target.value
                        )
                      }
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                    {tournament.days < 2 || tournament.days > 30 ? (
                      <p role="alert" className="mt-1 text-xs text-red-400">
                        Select a date range containing 2–30 weekdays.
                      </p>
                    ) : null}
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
                                dayTimings[index] = {
                                  ...timing,
                                  startTime: event.target.value,
                                };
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
                                dayTimings[index] = {
                                  ...timing,
                                  endTime: event.target.value,
                                };
                                setTournament({ ...tournament, dayTimings });
                              }}
                              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                            />
                          </label>
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 text-xs text-slate-500">
                      Schedule generation uses each day&apos;s configured
                      window. Matches that cannot fit cause generation to fail
                      instead of being forced into an invalid slot.
                    </p>
                  </fieldset>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Main Venue
                    </label>
                    <input
                      type="text"
                      value={tournament.venue}
                      onChange={(e) =>
                        setTournament({ ...tournament, venue: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      placeholder="e.g. NTU Main Sports Complex & Grounds"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Public Announcement Notice (Shown on Student Header &
                      Schedule)
                    </label>
                    <input
                      type="text"
                      value={tournament.announcementNotice}
                      onChange={(e) =>
                        setTournament({
                          ...tournament,
                          announcementNotice: e.target.value,
                        })
                      }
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
                      onChange={(e) =>
                        setTournament({
                          ...tournament,
                          description: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                      placeholder="Describe tournament sports, student cohorts, clash-free scheduling rules..."
                    />
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5">
                  <div className="text-xs text-slate-400">
                    Launch the schedule from the Tournament Control Center
                    above.
                  </div>
                  <button
                    disabled={savingTournament}
                    onClick={() => handleSaveTournament()}
                    className="px-6 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold rounded-xl text-sm shadow-md transition-all active:scale-95 disabled:opacity-50"
                  >
                    {savingTournament
                      ? "Saving..."
                      : "💾 Save Tournament Settings"}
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
                      Manage departmental cohorts eligible for tournament
                      participation. Selected pool classes will compete in
                      sports brackets.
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
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                  {classPool.map((c) => (
                    <div
                      key={c.id}
                      className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 hover:border-slate-600 transition-all flex flex-col justify-between group"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-800 text-amber-300">
                            {c.program}
                          </span>
                          <button
                            onClick={() =>
                              handleDeleteClassPoolEntry(c.id, c.name)
                            }
                            className="text-slate-600 hover:text-red-400 text-sm font-bold opacity-0 group-hover:opacity-100 transition-opacity"
                            title="Remove from pool"
                          >
                            ✕
                          </button>
                        </div>
                        <h4 className="font-extrabold text-sm text-white leading-tight">
                          {c.name}
                        </h4>
                        <p className="text-[11px] text-slate-400 mt-1">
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
                      <h3 className="text-lg font-bold text-white">
                        Add Class to Department Pool
                      </h3>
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
                          onChange={(e) => {
                            setNewClassProgram(e.target.value);
                            if (e.target.value !== "OTHER") {
                              setCustomProgramName("");
                            }
                          }}
                          className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                        >
                          {distinctPrograms.map((prog) => (
                            <option key={prog} value={prog}>
                              {prog}
                            </option>
                          ))}
                          <option value="OTHER">
                            ➕ Add Custom Degree Program...
                          </option>
                        </select>

                        {newClassProgram === "OTHER" && (
                          <div className="mt-2.5">
                            <label className="block text-[11px] font-semibold text-amber-400 mb-1">
                              Enter Degree Program Code (e.g. BSIT, BBA, BST,
                              MCS):
                            </label>
                            <input
                              type="text"
                              value={customProgramName}
                              onChange={(e) =>
                                setCustomProgramName(
                                  e.target.value.toUpperCase()
                                )
                              }
                              placeholder="e.g. BSIT"
                              className="w-full px-3 py-2 bg-slate-950 border border-amber-500 rounded-xl text-sm text-white focus:outline-none focus:border-amber-300"
                              autoFocus
                            />
                          </div>
                        )}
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
                          onChange={(e) =>
                            setNewClassSemester(Number(e.target.value))
                          }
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
                          onChange={(e) =>
                            setNewClassSection(e.target.value.toUpperCase())
                          }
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
                      <span>👤</span> Class Representatives & Squad Managers (
                      {classReps.length})
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Create representative accounts with automatically
                      generated login credentials. Reps submit team rosters for
                      their cohort.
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
                          <td
                            colSpan={6}
                            className="text-center py-12 text-slate-500"
                          >
                            No class representatives registered yet. Click
                            &quot;Register Class Rep&quot; to create one.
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
                            <td className="min-w-[190px] py-3.5 px-4 text-right">
                              <div className="flex min-w-max items-center justify-end gap-2 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const text = `Representative: ${rep.name}\nClass: ${rep.classId.toUpperCase()}\nEmail: ${rep.email}\nPassword: ${rep.password}\nLogin URL: ${window.location.origin}/auth/login`;
                                    void copyTextToClipboard(
                                      text,
                                      `Login details for ${rep.name} copied.`
                                    );
                                  }}
                                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 text-xs font-bold text-sky-200 transition hover:border-sky-300/60 hover:bg-sky-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                  title="Copy representative login details"
                                >
                                  <span aria-hidden="true">▣</span>
                                  Copy details
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteClassRep(rep.id, rep.name)
                                  }
                                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 px-3 text-xs font-bold text-red-300 transition hover:border-red-400/50 hover:bg-red-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                                  title="Revoke representative account"
                                >
                                  <span aria-hidden="true">⊖</span>
                                  Revoke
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

              {/* Add Class Rep Modal */}
              {showAddRepModal && (
                <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 w-full max-w-lg shadow-2xl">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-bold text-white">
                        Register Class Representative
                      </h3>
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
                          {[
                            "cricket",
                            "football",
                            "basketball",
                            "badminton",
                            "tugofwar",
                            "tabletennis",
                          ].map((sp) => {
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
                                      setNewRepSports(
                                        newRepSports.filter((s) => s !== sp)
                                      );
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
                  <p className="text-sm font-bold text-amber-300">
                    Private draft schedule — not published
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Admins can prepare fixtures and assign officials here.
                    Students and public pages will not see any schedule or
                    results until you publish this tournament live.
                  </p>
                </div>
              )}
              <div
                className="mb-4 flex flex-wrap gap-2"
                role="tablist"
                aria-label="Schedule division"
              >
                {(
                  [
                    { id: "all", label: "All divisions" },
                    { id: "male", label: "Men's schedule" },
                    { id: "female", label: "Women's schedule" },
                  ] as const
                ).map((division) => {
                  const count = matches.filter(
                    (match) =>
                      division.id === "all" || match.gender === division.id
                  ).length;
                  const selected = selectedGender === division.id;
                  return (
                    <button
                      key={division.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setSelectedGender(division.id)}
                      className={`rounded-xl border px-4 py-2 text-xs font-bold transition ${selected
                        ? "border-amber-400 bg-amber-400 text-slate-950"
                        : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white"
                        }`}
                    >
                      {division.label}
                      <span
                        className={`ml-2 ${selected ? "text-slate-800" : "text-slate-500"}`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                  <input
                    type="text"
                    placeholder="Search teams, venue, match ID..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 w-full sm:w-64"
                  />
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <select
                      value={selectedSport}
                      onChange={(e) => setSelectedSport(e.target.value)}
                      className="flex-1 sm:flex-none px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="all">All Sports</option>
                      {sportsList.map((sp) => (
                        <option key={sp} value={sp}>
                          {sp}
                        </option>
                      ))}
                    </select>

                    <select
                      value={selectedDay}
                      onChange={(e) => setSelectedDay(e.target.value)}
                      className="flex-1 sm:flex-none px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="all">All Days</option>
                      {Array.from({ length: tournament.days }, (_, index) => (
                        <option key={index + 1} value={String(index + 1)}>
                          Day {index + 1}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="text-xs text-slate-400 self-start sm:self-center">
                  Showing{" "}
                  <strong className="text-white">
                    {filteredMatches.length}
                  </strong>{" "}
                  fixtures
                </div>
              </div>

              <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:flex-row sm:items-center">
                <p className="flex-1 text-xs leading-relaxed text-slate-300">
                  Sport heads are automatically authorized to officiate every
                  match in their sport. Assigning an umpire here adds that
                  official to selected fixtures.
                </p>
                <label className="sr-only" htmlFor="bulk-umpire">
                  Umpire for selected matches
                </label>
                <select
                  id="bulk-umpire"
                  value={bulkUmpireId}
                  onChange={(event) => setBulkUmpireId(event.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white sm:min-w-64"
                >
                  <option value="">Select an umpire</option>
                  {umpires.map((umpire) => (
                    <option key={umpire.id} value={String(umpire.id)}>
                      {umpire.name} · {umpire.specialtySport || "All Sports"}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleBulkAssignUmpire}
                  disabled={
                    !selectedMatchIds.length ||
                    !bulkUmpireId ||
                    savingBulkAssignment
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingBulkAssignment && (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-950 border-t-transparent" />
                  )}
                  Assign to {selectedMatchIds.length} selected
                </button>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
                <div className="border-b border-slate-800 bg-slate-950/60 px-4 py-2 text-xs text-slate-400">
                  Every round is pre-scheduled. TBD opponents update
                  automatically when their feeder matches finish. Fixture
                  details and assignments lock when a match starts.
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-950/80 text-xs font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-800">
                        <th className="py-3.5 px-4">
                          <input
                            type="checkbox"
                            aria-label="Select all scheduled matches currently shown"
                            checked={allFilteredMatchesSelected}
                            onChange={(event) => {
                              setSelectedMatchIds((selected) => {
                                if (event.target.checked) {
                                  return Array.from(
                                    new Set([
                                      ...selected,
                                      ...selectableFilteredMatchIds,
                                    ])
                                  );
                                }
                                return selected.filter(
                                  (matchId) =>
                                    !selectableFilteredMatchIds.includes(
                                      matchId
                                    )
                                );
                              });
                            }}
                          />
                        </th>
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
                          <td
                            colSpan={8}
                            className="px-6 py-12 text-center text-sm text-slate-400"
                          >
                            {matches.length === 0 ? (
                              <div>
                                <p>
                                  No current schedule has been generated for
                                  these tournament settings.
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab("tournament")}
                                  className="mt-3 font-bold text-amber-300 hover:text-amber-200"
                                >
                                  Configure the tournament and generate its
                                  schedule
                                </button>
                              </div>
                            ) : (
                              "No fixtures match the selected filters."
                            )}
                          </td>
                        </tr>
                      )}
                      {filteredMatches.map((m) => {
                        const isAssigned = !!m.assignment?.umpireName;
                        const isLocked =
                          m.status === "live" || m.status === "finished";
                        return (
                          <tr
                            key={m.id}
                            className="hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-3.5 px-4">
                              <input
                                type="checkbox"
                                aria-label={`Select ${m.sportName} ${m.homeTeamName} vs ${m.awayTeamName}`}
                                checked={selectedMatchIds.includes(m.id)}
                                disabled={m.status !== "scheduled"}
                                onChange={(event) => {
                                  setSelectedMatchIds((selected) =>
                                    event.target.checked
                                      ? [...selected, m.id]
                                      : selected.filter(
                                        (matchId) => matchId !== m.id
                                      )
                                  );
                                }}
                              />
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-white flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-full"
                                  style={{
                                    backgroundColor: m.sportColor || "#1A6FBF",
                                  }}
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
                                <span className="text-amber-400 text-xs font-bold mx-1.5">
                                  vs
                                </span>
                                {m.awayTeamName}
                              </div>
                              {m.winner && (
                                <div className="text-xs text-amber-300 font-bold mt-0.5">
                                  🏆 Winner: {m.winner}
                                </div>
                              )}
                            </td>

                            <td className="py-3.5 px-4">
                              <div className="text-slate-200 font-medium">
                                Day {m.day}
                              </div>
                              <div className="text-xs text-slate-400">
                                {m.startTimeFormatted} – {m.endTimeFormatted}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 text-slate-300">
                              {m.venueName}
                            </td>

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
                                    {m.liveState?.homeScore ?? 0} -{" "}
                                    {m.liveState?.awayScore ?? 0}
                                  </div>
                                </div>
                              ) : m.status === "finished" ? (
                                <div>
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-slate-800 text-slate-300">
                                    Finished
                                  </span>
                                  <div className="text-xs font-mono text-slate-400 mt-0.5">
                                    {m.score
                                      ? `${m.score.home} - ${m.score.away}`
                                      : "Recorded"}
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
                                  disabled={isLocked}
                                  title={
                                    isLocked
                                      ? "Assignments are locked after a match starts."
                                      : undefined
                                  }
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition-all shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  {isLocked
                                    ? "Locked"
                                    : isAssigned
                                      ? "Edit"
                                      : "Assign"}
                                </button>
                                {/* Edit Fixture Button */}
                                <button
                                  onClick={() => openEditFixture(m)}
                                  title="Edit fixture (day, time, status, winner, score)"
                                  disabled={isLocked}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-violet-950/80 hover:bg-violet-900 text-violet-300 border border-violet-800/60 transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  ✏️ Edit
                                </button>
                                {/* Instant Unassign Button */}
                                {isAssigned && (
                                  <button
                                    onClick={() => handleUnassign(m.id)}
                                    title="Unassign umpire from match"
                                    disabled={isLocked}
                                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-red-950/80 hover:bg-red-900 text-red-300 border border-red-800/60 transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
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

          {/* ── Edit Fixture Modal ── */}
          {editingFixture && (
            <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-slate-900 border border-violet-700/60 rounded-2xl p-6 w-full max-w-lg shadow-2xl">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h3 className="text-lg font-bold text-white">
                      ✏️ Edit Match Fixture
                    </h3>
                    <p className="text-xs text-slate-400 font-mono mt-0.5">
                      {editingFixture.matchId}
                    </p>
                  </div>
                  <button
                    onClick={() => setEditingFixture(null)}
                    className="text-slate-400 hover:text-white text-xl leading-none"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-4">
                  {/* Day */}
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Day
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={tournament.days}
                        value={editingFixture.day}
                        onChange={(e) =>
                          setEditingFixture({
                            ...editingFixture,
                            day: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-violet-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Start Time
                      </label>
                      <input
                        type="time"
                        value={editingFixture.startTime}
                        onChange={(e) =>
                          setEditingFixture({
                            ...editingFixture,
                            startTime: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-violet-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        End Time
                      </label>
                      <input
                        type="time"
                        value={editingFixture.endTime}
                        onChange={(e) =>
                          setEditingFixture({
                            ...editingFixture,
                            endTime: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-violet-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Venue
                    </label>
                    <select
                      value={editingFixture.venueId}
                      onChange={(event) =>
                        setEditingFixture({
                          ...editingFixture,
                          venueId: event.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-violet-400 focus:outline-none"
                    >
                      {tournamentSports
                        .find(
                          (sport) =>
                            sport.sportId ===
                            matches.find(
                              (match) => match.id === editingFixture.matchId
                            )?.sportId
                        )
                        ?.venues[
                        editingFixture.gender === "female" ? "female" : "male"
                      ].map((venue) => (
                        <option key={venue.id} value={venue.id}>
                          {venue.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {editableTeamOptions.length > 0 && (
                    <fieldset className="rounded-xl border border-slate-700 p-3">
                      <legend className="px-2 text-xs font-semibold text-slate-300">
                        Fixture teams
                      </legend>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {(["homeTeamId", "awayTeamId"] as const).map(
                          (field) => (
                            <label
                              key={field}
                              className="block text-xs font-semibold text-slate-300"
                            >
                              {field === "homeTeamId"
                                ? "Home team"
                                : "Away team"}
                              <select
                                value={editingFixture[field]}
                                onChange={(event) =>
                                  setEditingFixture({
                                    ...editingFixture,
                                    [field]: event.target.value,
                                  })
                                }
                                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-violet-400 focus:outline-none"
                              >
                                {editableTeamOptions.map((entry) => (
                                  <option
                                    key={entry.id}
                                    value={`${entry.id}${editingFixture.gender === "male" ? "-m" : "-f"}`}
                                  >
                                    {entry.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )
                        )}
                      </div>
                      <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                        Select a class already scheduled in this sport,
                        division, and round. Its existing opponent will
                        exchange places with the replaced team, and any team
                        overlap or rest conflicts are adjusted automatically.
                        Only one team can be changed per save.
                      </p>
                    </fieldset>
                  )}

                  {/* Status */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Match Status
                    </label>
                    <select
                      value={editingFixture.status}
                      onChange={(e) =>
                        setEditingFixture({
                          ...editingFixture,
                          status: e.target.value as
                            "scheduled" | "live" | "finished" | "postponed",
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-violet-400"
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="live">Live (In Progress)</option>
                      <option value="finished">Finished</option>
                      <option value="postponed">Postponed</option>
                    </select>
                  </div>

                  {/* Winner Declaration */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      🏆 Declare Winner (team name or ID — used for bracket
                      advancement)
                    </label>
                    <input
                      type="text"
                      value={editingFixture.winner}
                      onChange={(e) =>
                        setEditingFixture({
                          ...editingFixture,
                          winner: e.target.value,
                        })
                      }
                      placeholder="e.g. BSCS 3A (Men) or leave blank to clear"
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-violet-400 placeholder-slate-600"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Declaring a winner here marks the match as finished and
                      advances that team to the next round automatically.
                    </p>
                  </div>

                  {/* Score */}
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        {editingFixture.homeTeamId || "Home"} Score
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={editingFixture.homeScore}
                        onChange={(e) =>
                          setEditingFixture({
                            ...editingFixture,
                            homeScore: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-violet-400"
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        {editingFixture.awayTeamId || "Away"} Score
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={editingFixture.awayScore}
                        onChange={(e) =>
                          setEditingFixture({
                            ...editingFixture,
                            awayScore: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-violet-400"
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Score Note
                      </label>
                      <input
                        type="text"
                        value={editingFixture.scoreNote}
                        onChange={(e) =>
                          setEditingFixture({
                            ...editingFixture,
                            scoreNote: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-violet-400"
                        placeholder="e.g. 6 overs"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex justify-end gap-3">
                  <button
                    onClick={() => setEditingFixture(null)}
                    className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveFixture}
                    disabled={savingFixture}
                    className="px-5 py-2 bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-all active:scale-95"
                  >
                    {savingFixture ? "Saving..." : "💾 Save Fixture Changes"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 2: UMPIRES & SCORERS MANAGEMENT ── */}
          {activeTab === "umpires" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 p-5 rounded-2xl border border-slate-800">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    Registered Match Umpires & Scorers
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Adding an umpire automatically generates official email
                    login credentials and a secure password.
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
                      m.assignment?.umpireEmail?.toLowerCase() ===
                      u.email.toLowerCase() ||
                      m.assignment?.umpireName?.toLowerCase() ===
                      u.name.toLowerCase()
                  );

                  return (
                    <div
                      key={u.id}
                      className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <div className="w-10 h-10 rounded-full bg-amber-500/20 text-amber-300 font-bold flex items-center justify-center border border-amber-500/30 text-base">
                            {u.name.charAt(0)}
                          </div>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-800 text-amber-400 border border-slate-700">
                            {u.role}
                          </span>
                        </div>

                        <h3 className="font-bold text-white text-base">
                          {u.name}
                        </h3>

                        <div className="mt-3 space-y-1.5 text-xs text-slate-300 bg-slate-950/80 p-3 rounded-xl border border-slate-800/80 font-mono">
                          <div>
                            <span className="text-slate-500 font-sans block text-[10px] uppercase font-bold">
                              Email ID:
                            </span>
                            <span className="text-amber-300 select-all">
                              {u.email}
                            </span>
                          </div>
                          {u.password && (
                            <div className="pt-1.5 border-t border-slate-800/80">
                              <span className="text-slate-500 font-sans block text-[10px] uppercase font-bold">
                                Password:
                              </span>
                              <span className="text-emerald-400 select-all font-bold">
                                {u.password}
                              </span>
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
                          Assigned:{" "}
                          <strong className="text-white">
                            {assignedMatches.length}
                          </strong>{" "}
                          matches
                        </span>
                        <button
                          onClick={() =>
                            handleDeleteUmpire(String(u.id), u.name)
                          }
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
          {activeTab === "heads" && <HeadManagement />}

          {activeTab === "rules" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 p-5 rounded-2xl border border-slate-800">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    Tournament Ground Rules & Sport Directives
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Rules and directives added here immediately reflect on the
                    user platform and umpire consoles.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setEditingRule({
                      category: "General Rules",
                      title: "",
                      content: "",
                    });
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
                  <div
                    key={r.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/20">
                          {r.category}{" "}
                          {r.sportId ? `· ${r.sportId.toUpperCase()}` : ""}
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
                      <h3 className="font-bold text-white text-base mt-1">
                        {r.title}
                      </h3>
                      <p className="text-xs text-slate-300 mt-2 leading-relaxed whitespace-pre-wrap">
                        {r.content}
                      </p>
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
                  <h2 className="text-lg font-bold text-white">
                    Public Announcements & Notice Board
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Announcements published here appear immediately on the
                    normal user homepage and notice board.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setEditingAnn({
                      title: "",
                      summary: "",
                      category: "General",
                      priority: "normal",
                    });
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
                  <div
                    key={a.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-wrap items-center justify-between gap-4"
                  >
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
                        <span className="text-xs text-slate-500 font-mono">
                          {a.date}
                        </span>
                      </div>
                      <h3 className="font-bold text-white text-base">
                        {a.title}
                      </h3>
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
                  <h2 className="text-lg font-bold text-white">
                    Executive Committee Members & Society Info
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Update student leadership team and about info displayed on
                    the public About page.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setCommitteePhoto(null);
                    setEditingMember({
                      name: "",
                      role: "",
                      image: "",
                      department: "Department of Computer Science",
                    });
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
                <h3 className="font-bold text-white text-sm mb-2">
                  Society Mission & About Description
                </h3>
                <textarea
                  rows={3}
                  value={contact.aboutDescription}
                  onChange={(e) =>
                    setContact({ ...contact, aboutDescription: e.target.value })
                  }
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
                  <div
                    key={m.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex items-center gap-4"
                  >
                    <div className="w-20 h-20 rounded-2xl overflow-hidden bg-slate-950 relative flex-shrink-0 border border-slate-700">
                      <PhotoLightbox
                        src={m.image || "/Images/DCS Sports society Logo.jpg"}
                        alt={`${m.name} photo`}
                        className="absolute inset-0 h-full w-full"
                        imageClassName="object-contain"
                        sizes="80px"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-white text-sm truncate">
                        {m.name}
                      </h4>
                      <p className="text-xs text-amber-300 font-semibold truncate">
                        {m.role}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {m.department || "DCS NTU"}
                      </p>
                      {m.email && (
                        <p className="mt-1 truncate text-[11px] text-slate-400">
                          {m.email}
                        </p>
                      )}
                      {m.phone && (
                        <p className="truncate text-[11px] text-slate-400">
                          {m.phone}
                        </p>
                      )}
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          onClick={() => {
                            setCommitteePhoto(null);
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
              <h2 className="text-lg font-black text-white mb-1">
                Official Society Contact Details
              </h2>
              <p className="text-xs text-slate-400 mb-6">
                These details are published on the public user platform and
                contact page.
              </p>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    Official Email Address
                  </label>
                  <input
                    type="email"
                    value={contact.email}
                    onChange={(e) =>
                      setContact({ ...contact, email: e.target.value })
                    }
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
                      onChange={(e) =>
                        setContact({ ...contact, whatsapp: e.target.value })
                      }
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
                      onChange={(e) =>
                        setContact({ ...contact, instagram: e.target.value })
                      }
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
                      onChange={(e) =>
                        setContact({ ...contact, phone: e.target.value })
                      }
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
                      onChange={(e) =>
                        setContact({ ...contact, timings: e.target.value })
                      }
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
                    onChange={(e) =>
                      setContact({ ...contact, office: e.target.value })
                    }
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
                  <h2 className="text-lg font-bold text-white">
                    Class Squads & Player Management
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Admin can add or remove complete team squads, and add or
                    remove individual playing squad members.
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
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Sport
                  </label>
                  <select
                    value={selectedSquadSport}
                    onChange={(e) => setSelectedSquadSport(e.target.value)}
                    className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                  >
                    {sportsListArray.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Gender
                  </label>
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
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Class
                  </label>
                  <select
                    value={selectedSquadClass}
                    onChange={(e) => setSelectedSquadClass(e.target.value)}
                    className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                  >
                    {classesList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ml-auto text-xs text-slate-400 self-end pb-2">
                  Viewing Squad:{" "}
                  <strong className="text-amber-300 uppercase">
                    {currentSelectedTeamId}
                  </strong>
                </div>
              </div>

              {/* Active Squad Card & Roster */}
              {activeSquad ? (
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-800">
                    <div>
                      <h3 className="text-xl font-black text-white">
                        {selectedSquadClass.toUpperCase()} (
                        {selectedSquadGender === "male" ? "Men" : "Women"}) —{" "}
                        {selectedSquadSport.toUpperCase()}
                      </h3>
                      <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-300">
                        <span>
                          Captain:{" "}
                          <strong className="text-amber-300">
                            {activeSquad.captain}
                          </strong>
                        </span>
                        {activeSquad.captainPhone && (
                          <span>
                            Captain phone:{" "}
                            <strong className="text-slate-200">
                              {activeSquad.captainPhone}
                            </strong>
                          </span>
                        )}
                        {activeSquad.viceCaptain && (
                          <span>
                            Vice-Captain:{" "}
                            <strong className="text-slate-200">
                              {activeSquad.viceCaptain}
                            </strong>
                          </span>
                        )}
                        {activeSquad.viceCaptainPhone && (
                          <span>
                            Vice-Captain phone:{" "}
                            <strong className="text-slate-200">
                              {activeSquad.viceCaptainPhone}
                            </strong>
                          </span>
                        )}
                        {activeSquad.manager && (
                          <span>
                            Manager:{" "}
                            <strong className="text-slate-200">
                              {activeSquad.manager}
                            </strong>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setShowAddPlayerModal({
                            teamId: currentSelectedTeamId,
                            sportId: selectedSquadSport,
                          })
                        }
                        className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md"
                      >
                        <span>➕</span>
                        <span>Add Player</span>
                      </button>
                      <button
                        onClick={() =>
                          handleDeleteSquad(
                            currentSelectedTeamId,
                            selectedSquadSport
                          )
                        }
                        className="px-3.5 py-2 bg-red-950 hover:bg-red-900 text-red-300 border border-red-800/40 font-bold rounded-xl text-xs"
                      >
                        Delete Entire Squad
                      </button>
                    </div>
                  </div>

                  {/* Players Table */}
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                    Registered Squad Players ({activeSquad.players?.length || 0}
                    )
                  </h4>

                  {!activeSquad.players || activeSquad.players.length === 0 ? (
                    <p className="text-xs text-slate-500 italic p-4 bg-slate-950 rounded-xl">
                      No players in this roster yet. Click &quot;Add
                      Player&quot; above.
                    </p>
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
                            <tr
                              key={p.rollNo || idx}
                              className="hover:bg-slate-800/40"
                            >
                              <td className="py-2.5 px-4 font-mono text-slate-500">
                                {idx + 1}
                              </td>
                              <td className="py-2.5 px-4 font-bold text-white">
                                {p.name}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-amber-300 text-xs">
                                {p.rollNo}
                              </td>
                              <td className="py-2.5 px-4 text-slate-300 text-xs">
                                {p.position || "Player"}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                <button
                                  onClick={() =>
                                    handleRemovePlayer(
                                      currentSelectedTeamId,
                                      selectedSquadSport,
                                      p.rollNo,
                                      p.name
                                    )
                                  }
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
                    No squad roster exists for{" "}
                    <strong className="text-white">
                      {currentSelectedTeamId.toUpperCase()}
                    </strong>{" "}
                    in{" "}
                    <strong className="text-amber-300">
                      {selectedSquadSport.toUpperCase()}
                    </strong>
                    .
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
                  <h2 className="text-lg font-bold text-white">
                    🏆 Hall of Fame & Tournament Champions
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Record official departmental champions, runner-ups, and
                    championship final scores for each sport and academic
                    season.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setChampionPhoto(null);
                    setEditingChampion({
                      year: 2025,
                      sportId: "cricket",
                      gender: "male",
                      championClassId: "bscs-5a",
                      runnerUpClassId: "se-5a",
                      scoreSummary:
                        "Won by 4 wickets (Chased 128 in 9.2 overs)",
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
                        <th className="py-3 px-4">Photo</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {champions.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="p-8 text-center text-slate-500 italic"
                          >
                            No champion records stored. Click &quot;Add Champion
                            Record&quot; to inaugurate the Hall of Fame.
                          </td>
                        </tr>
                      ) : (
                        champions.map((c) => (
                          <tr key={c.id} className="hover:bg-slate-800/40">
                            <td className="py-3 px-4 font-mono font-bold text-amber-300">
                              {c.year}
                            </td>
                            <td className="py-3 px-4 uppercase font-bold text-white text-xs">
                              {c.sportId}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${c.gender === "male" ? "bg-sky-950 text-sky-400 border border-sky-800" : "bg-pink-950 text-pink-400 border border-pink-800"}`}
                              >
                                {c.gender}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-black text-emerald-400 uppercase">
                              {c.championClassId}
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-300 uppercase">
                              {c.runnerUpClassId || "–"}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-400 max-w-xs truncate">
                              {c.scoreSummary || "Official Winner"}
                            </td>
                            <td className="py-3 px-4">
                              {c.photoUrl ? (
                                <PhotoLightbox
                                  src={c.photoUrl}
                                  alt={`${c.championClassId} champion photo`}
                                  className="relative h-12 w-16 overflow-hidden rounded-md border border-slate-700 bg-slate-950"
                                  imageClassName="object-contain"
                                  sizes="64px"
                                />
                              ) : (
                                <span className="text-xs text-slate-500">
                                  No photo
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => {
                                    setChampionPhoto(null);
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
                  <h2 className="text-lg font-bold text-white">
                    📸 Gala Moments & Tournament Gallery
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Manage sports gala photos, videos, award ceremonies, and
                    athlete moments featured on the public portal.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setGalleryPhoto(null);
                    setGalleryVideo(null);
                    setEditingGalleryItem({
                      label: "Cricket Championship Final Celebration",
                      sport: "cricket",
                      color: "#1A6FBF",
                      mediaType: "photo",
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
                  <div
                    key={g.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col justify-between space-y-3"
                  >
                    <div className="relative h-36 overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
                      {g.videoUrl ? (
                        <video
                          src={g.videoUrl}
                          autoPlay
                          muted
                          loop
                          playsInline
                          preload="metadata"
                          aria-label={`${g.label} preview`}
                          className="h-full w-full object-contain"
                        />
                      ) : g.photoUrl ? (
                        <PhotoLightbox
                          src={g.photoUrl}
                          alt={g.label}
                          className="absolute inset-0 h-full w-full"
                          imageClassName="object-contain"
                          sizes="(max-width: 640px) 100vw, 25vw"
                        />
                      ) : (
                        <div
                          className="flex h-full items-center justify-center p-3 text-center text-sm font-bold text-slate-400"
                          style={{ backgroundColor: g.color || "#1A6FBF" }}
                        >
                          {g.label}
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-amber-400 block mb-1">
                        {g.sport}
                      </span>
                      <h3 className="font-bold text-white text-sm">
                        {g.label}
                      </h3>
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
                {editingChampion.id
                  ? "Edit Champion Record"
                  : "Add Tournament Champion"}
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                Honors recorded will instantly appear in the public Hall of
                Fame.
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
                      onChange={(e) =>
                        setEditingChampion({
                          ...editingChampion,
                          year: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Gender *
                    </label>
                    <select
                      value={editingChampion.gender || "male"}
                      onChange={(e) =>
                        setEditingChampion({
                          ...editingChampion,
                          gender: e.target.value as "male" | "female",
                        })
                      }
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
                    onChange={(e) =>
                      setEditingChampion({
                        ...editingChampion,
                        sportId: e.target.value,
                      })
                    }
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
                      onChange={(e) =>
                        setEditingChampion({
                          ...editingChampion,
                          championClassId: e.target.value,
                        })
                      }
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
                      onChange={(e) =>
                        setEditingChampion({
                          ...editingChampion,
                          runnerUpClassId: e.target.value,
                        })
                      }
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
                    onChange={(e) =>
                      setEditingChampion({
                        ...editingChampion,
                        scoreSummary: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <ImageUploadField
                  key={editingChampion.id ?? "new-champion"}
                  label="Champion / Final Photo"
                  value={editingChampion.photoUrl}
                  onFileChange={setChampionPhoto}
                  onClear={() => {
                    setChampionPhoto(null);
                    setEditingChampion({
                      ...editingChampion,
                      photoUrl: undefined,
                    });
                  }}
                />
              </div>

              <div className="flex items-center justify-end gap-3 mt-6">
                <button
                  onClick={() => {
                    setIsChampionModalOpen(false);
                    setEditingChampion(null);
                    setChampionPhoto(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveChampion}
                  disabled={savingContentPhoto}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg"
                >
                  {savingContentPhoto
                    ? "Uploading & Saving..."
                    : "Save Champion Record"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: GALLERY MOMENT */}
        {isGalleryModalOpen && editingGalleryItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
              <h2 className="text-lg font-black text-white mb-1">
                Add Gala Gallery Moment
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                Highlight unforgettable tournament memories on the student
                portal.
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
                    onChange={(e) =>
                      setEditingGalleryItem({
                        ...editingGalleryItem,
                        label: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                    Media Type
                  </label>
                  <select
                    value={editingGalleryItem.mediaType || "photo"}
                    onChange={(e) => {
                      const mediaType = e.target.value as "photo" | "video";
                      setGalleryPhoto(null);
                      setGalleryVideo(null);
                      setEditingGalleryItem({
                        ...editingGalleryItem,
                        mediaType,
                        photoUrl: undefined,
                        videoUrl: undefined,
                      });
                    }}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="photo">Photo</option>
                    <option value="video">Video</option>
                  </select>
                </div>

                {editingGalleryItem.mediaType === "video" ? (
                  <VideoUploadField
                    label="Moment Video *"
                    value={editingGalleryItem.videoUrl}
                    onFileChange={setGalleryVideo}
                  />
                ) : (
                  <ImageUploadField
                    label="Moment Photo *"
                    value={editingGalleryItem.photoUrl}
                    onFileChange={setGalleryPhoto}
                  />
                )}

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                    Associated Sport
                  </label>
                  <select
                    value={editingGalleryItem.sport || "cricket"}
                    onChange={(e) =>
                      setEditingGalleryItem({
                        ...editingGalleryItem,
                        sport: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="cricket">Cricket</option>
                    <option value="football">Football</option>
                    <option value="basketball">Basketball</option>
                    <option value="badminton">Badminton</option>
                    <option value="tugofwar">Tug of War</option>
                    <option value="tabletennis">Table Tennis</option>
                    <option value="egaming">E-Gaming</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                    Accent Card Color
                  </label>
                  <input
                    type="color"
                    value={editingGalleryItem.color || "#1A6FBF"}
                    onChange={(e) =>
                      setEditingGalleryItem({
                        ...editingGalleryItem,
                        color: e.target.value,
                      })
                    }
                    className="w-full h-10 px-2 py-1 bg-slate-950 border border-slate-700 rounded-xl cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 mt-6">
                <button
                  onClick={() => {
                    setIsGalleryModalOpen(false);
                    setGalleryPhoto(null);
                    setGalleryVideo(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveGalleryItem}
                  disabled={savingContentPhoto}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingContentPhoto ? "Uploading & Saving..." : "Save Moment"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 1. MATCH ASSIGNMENT MODAL (Includes Unassign Option) */}
        {editingMatch && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative">
              <h2 className="text-lg font-bold text-white mb-1">
                Assign Official / Umpire
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                {editingMatch.sportName} · {editingMatch.homeTeamName} vs{" "}
                {editingMatch.awayTeamName} (Day {editingMatch.day},{" "}
                {editingMatch.startTimeFormatted})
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
                ) : (
                  <div />
                )}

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
              <h2 className="text-lg font-black text-white mb-1">
                Add New Match Umpire / Scorer
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                The system will automatically generate an official email ID and
                a secure password for this umpire.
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
                  {addingUmpire
                    ? "Generating..."
                    : "Generate & Register Umpire"}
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
                {editingRule.id
                  ? "Edit Rule / Directive"
                  : "Add New Tournament Rule"}
              </h2>

              <div className="space-y-4 mt-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={editingRule.category || "General Rules"}
                    onChange={(e) =>
                      setEditingRule({
                        ...editingRule,
                        category: e.target.value as TournamentRule["category"],
                      })
                    }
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
                    onChange={(e) =>
                      setEditingRule({ ...editingRule, title: e.target.value })
                    }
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
                    onChange={(e) =>
                      setEditingRule({
                        ...editingRule,
                        content: e.target.value,
                      })
                    }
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
                    onChange={(e) =>
                      setEditingAnn({ ...editingAnn, title: e.target.value })
                    }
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
                      onChange={(e) =>
                        setEditingAnn({
                          ...editingAnn,
                          category: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Priority
                    </label>
                    <select
                      value={editingAnn.priority || "normal"}
                      onChange={(e) =>
                        setEditingAnn({
                          ...editingAnn,
                          priority: e.target.value as "normal" | "high",
                        })
                      }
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
                    onChange={(e) =>
                      setEditingAnn({ ...editingAnn, summary: e.target.value })
                    }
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
                {editingMember.id
                  ? "Edit Committee Member"
                  : "Add Committee Member"}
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
                    onChange={(e) =>
                      setEditingMember({
                        ...editingMember,
                        name: e.target.value,
                      })
                    }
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
                    onChange={(e) =>
                      setEditingMember({
                        ...editingMember,
                        role: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    placeholder="member@ntu.edu.pk"
                    value={editingMember.email || ""}
                    onChange={(e) =>
                      setEditingMember({
                        ...editingMember,
                        email: e.target.value,
                      })
                    }
                    required
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="+92 300 0000000"
                    value={editingMember.phone || ""}
                    onChange={(e) =>
                      setEditingMember({
                        ...editingMember,
                        phone: e.target.value,
                      })
                    }
                    required
                    pattern="[+()0-9][0-9\s()+-]{2,39}"
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <ImageUploadField
                  key={editingMember.id ?? "new-member"}
                  label="Committee Member Photo"
                  value={editingMember.image}
                  onFileChange={setCommitteePhoto}
                />
              </div>

              <div className="flex items-center justify-end gap-3 mt-6">
                <button
                  onClick={() => {
                    setIsMemberModalOpen(false);
                    setEditingMember(null);
                    setCommitteePhoto(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveMember}
                  disabled={savingContentPhoto}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingContentPhoto ? "Uploading & Saving..." : "Save Member"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 6. CREATE SQUAD MODAL */}
        {showAddSquadModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
              <h2 className="text-lg font-black text-white mb-1">
                Create New Squad
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                Creating squad for{" "}
                <strong className="text-amber-300 uppercase">
                  {currentSelectedTeamId}
                </strong>{" "}
                in{" "}
                <strong className="text-white uppercase">
                  {selectedSquadSport}
                </strong>
                .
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
              <h2 className="text-lg font-black text-white mb-1">
                Add Player to Roster
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                Squad:{" "}
                <strong className="text-amber-300 uppercase">
                  {showAddPlayerModal.teamId}
                </strong>{" "}
                ({showAddPlayerModal.sportId})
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
      </fieldset>
      {operationNotice && (
        <div
          role="alert"
          className="fixed bottom-5 right-5 z-[70] flex max-w-lg items-start gap-4 rounded-2xl border border-amber-500/40 bg-slate-900 p-4 text-sm text-slate-100 shadow-2xl"
        >
          <p className="flex-1">{operationNotice}</p>
          <button
            type="button"
            onClick={() => setOperationNotice(null)}
            aria-label="Dismiss notification"
            className="shrink-0 text-slate-400 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}
      {isOperationPending && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 top-20 z-[75] flex items-center gap-2.5 rounded-2xl border border-amber-400/50 bg-slate-900/95 px-4 py-3 text-xs font-bold text-amber-200 shadow-2xl backdrop-blur-md"
        >
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
          <span>Processing request…</span>
        </div>
      )}
      {confirmation && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="admin-confirmation-title"
            aria-describedby="admin-confirmation-message"
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
          >
            <h2
              id="admin-confirmation-title"
              className="text-lg font-bold text-white"
            >
              Confirm action
            </h2>
            <p
              id="admin-confirmation-message"
              className="mt-3 text-sm leading-6 text-slate-300"
            >
              {confirmation.message}
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => resolveConfirmation(false)}
                className="rounded-xl bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => resolveConfirmation(true)}
                className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
