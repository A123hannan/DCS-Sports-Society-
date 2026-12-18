import fs from "fs";
import path from "path";
import { z } from "zod";
import announcementsJson from "@/data/announcements.json";
import committeeJson from "@/data/committee.json";
import galleryJson from "@/data/gallery.json";
import championsJson from "@/data/champions.json";
import {
  getTournamentEventDates,
  getTournamentEventDatesInRange,
} from "@/lib/tournament-dates";

export interface StoredChampion {
  id: string;
  year: number;
  sportId: string;
  gender: "male" | "female";
  championClassId: string;
  runnerUpClassId?: string;
  notes?: string;
  scoreSummary?: string;
  photoUrl?: string;
  updatedAt: string;
}

export interface TournamentRule {
  id: string;
  category: "General Rules" | "Sport Directives" | "Code of Conduct" | "Eligibility";
  sportId?: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface StoredAnnouncement {
  id: string;
  title: string;
  date: string;
  summary: string;
  category?: string;
  priority?: "normal" | "high";
  updatedAt: string;
}

export interface StoredCommitteeMember {
  id: string;
  name: string;
  role: string;
  image: string;
  phone?: string;
  email?: string;
  department?: string;
}

export interface ContactDetails {
  email: string;
  instagram: string;
  whatsapp: string;
  phone: string;
  office: string;
  timings: string;
  aboutDescription: string;
}

export interface GalleryItem {
  id: string;
  label: string;
  sport: string;
  color: string;
  photoUrl?: string;
  videoUrl?: string;
  imageUrl?: string;
}

export interface TournamentConfig {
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
  customScheduleTemplates?: unknown[];
  updatedAt: string;
}

const DateSchema = z.string().refine(isValidDate, "Enter a valid calendar date.");
const TimeSchema = z.string().refine(isValidTime, "Enter a valid 24-hour time.");
const DateTimeLocalSchema = z.string().refine(
  (value) =>
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) &&
    isValidDate(value.slice(0, 10)) &&
    isValidTime(value.slice(11)),
  "Enter a valid countdown date and time.",
);

export const TournamentConfigUpdateSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().min(1).optional(),
    session: z.string().optional(),
    edition: z.string().optional(),
    status: z.enum(["upcoming", "live", "completed"]).optional(),
    startDate: DateSchema.optional(),
    endDate: DateSchema.optional(),
    days: z.number().int().min(2).max(30).optional(),
    dayStartTime: TimeSchema.optional(),
    dayEndTime: TimeSchema.optional(),
    dayTimings: z.array(z.object({
      day: z.number().int().positive(),
      startTime: TimeSchema,
      endTime: TimeSchema,
    })).optional(),
    timing: z.string().optional(),
    venue: z.string().optional(),
    description: z.string().optional(),
    announcementNotice: z.string().optional(),
    scheduleLaunchAt: z.union([z.literal(""), DateTimeLocalSchema]).optional(),
    customScheduleTemplates: z.array(z.unknown()).optional(),
    updatedAt: z.string().optional(),
  })
  .passthrough()
  .superRefine((config, context) => {
    if (config.startDate && config.endDate) {
      const eventDays = getTournamentEventDatesInRange(config.startDate, config.endDate).length;
      if (eventDays < 2 || eventDays > 30) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endDate"],
          message: "The selected date range must include between 2 and 30 weekdays.",
        });
      } else if (config.days !== undefined && config.days !== eventDays) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["days"],
          message: "Tournament days must match the weekdays in the selected date range.",
        });
      }
    }
    if (config.dayStartTime && config.dayEndTime && config.dayStartTime >= config.dayEndTime) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dayEndTime"],
        message: "Daily end time must be later than the start time.",
      });
    }
    if (config.dayTimings) {
      if (config.days !== undefined && config.dayTimings.length !== config.days) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["dayTimings"],
          message: "Configure one time window for every tournament day.",
        });
      }
      config.dayTimings.forEach((timing, index) => {
        if (timing.day !== index + 1) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["dayTimings", index, "day"],
            message: "Tournament days must be consecutive, starting at Day 1.",
          });
        }
        if (timing.startTime >= timing.endTime) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["dayTimings", index, "endTime"],
            message: `Day ${timing.day} end time must be later than its start time.`,
          });
        }
      });
    }
  });

export interface PortalContentData {
  tournament: TournamentConfig;
  rules: TournamentRule[];
  announcements: StoredAnnouncement[];
  committee: StoredCommitteeMember[];
  contact: ContactDetails;
  gallery: GalleryItem[];
  champions: StoredChampion[];
}

const CONTENT_PATH = path.join(process.cwd(), "src", "data", "portal-content.json");

function isValidDate(dateValue: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return false;
  const date = new Date(`${dateValue}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === dateValue;
}

function isValidTime(timeValue: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(timeValue);
}

function displayTime(time: string): string {
  const [hourText, minute] = time.split(":");
  const hour = Number(hourText);
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minute} ${period}`;
}

function normalizeDayTimings(
  value: unknown,
  days: number,
  fallbackStart: string,
  fallbackEnd: string
): Array<{ day: number; startTime: string; endTime: string }> {
  if (Array.isArray(value) && value.length === days) {
    const timings = value as Array<{
      day?: unknown;
      startTime?: unknown;
      endTime?: unknown;
    }>;
    if (
      timings.every(
        (timing, index) =>
          timing.day === index + 1 &&
          typeof timing.startTime === "string" &&
          isValidTime(timing.startTime) &&
          typeof timing.endTime === "string" &&
          isValidTime(timing.endTime) &&
          timing.startTime < timing.endTime
      )
    ) {
      return timings.map((timing, index) => ({
        day: index + 1,
        startTime: timing.startTime as string,
        endTime: timing.endTime as string,
      }));
    }
  }

  return Array.from({ length: days }, (_, index) => ({
    day: index + 1,
    startTime: fallbackStart,
    endTime: fallbackEnd,
  }));
}

function getDefaultData(): PortalContentData {
  const defaultAnnouncements: StoredAnnouncement[] = (announcementsJson as Array<Record<string, string>>).map((a, i) => ({
    id: a.id || `ann-${i + 1}`,
    title: a.title && !a.title.includes("[") ? a.title : (i === 0 ? "2026 Annual Sports Gala Registrations Open" : i === 1 ? "Mandatory Team Captains & Managers Briefing" : "Cricket & Football Kit Regulations"),
    date: a.date && !a.date.includes("[") ? a.date : "Oct 14, 2026",
    summary: a.summary && !a.summary.includes("[") ? a.summary : (i === 0 ? "All class representatives must submit squad rosters before Day 1." : i === 1 ? "Chief Referee briefing scheduled for 9:00 AM at the DCS Main Seminar Hall." : "Official departmental kits with university cards are strictly required."),
    category: i === 0 ? "Registration" : i === 1 ? "Meeting" : "General",
    priority: i === 0 ? "high" : "normal",
    updatedAt: new Date().toISOString(),
  }));

  const defaultCommittee: StoredCommitteeMember[] = (committeeJson as Array<Record<string, string>>).map((c, i) => ({
    id: `comm-${i + 1}`,
    name: c.name,
    role: c.role,
    image: c.image || c.photo || "/Images/DCS Sports society Logo.jpg",
    department: "Department of Computer Science",
    email: `${c.name.toLowerCase().replace(/\s+/g, ".")}@sports.ntu.edu.pk`,
  }));

  const defaultRules: TournamentRule[] = [];

  const defaultContact: ContactDetails = {
    email: "sports.society@dcs.ntu.edu.pk",
    instagram: "@ntu_dcs_sports",
    whatsapp: "+92 300 8654321",
    phone: "+92 41 9230081 Ext. 142",
    office: "DCS Sports Society Desk, Department of Computer Science, National Textile University, Faisalabad.",
    timings: "Monday – Friday: 9:00 AM – 5:00 PM",
    aboutDescription: "Run by students of the Department of Computer Science, National Textile University, Faisalabad. Dedicated to promoting athletic excellence, fair play, healthy competition, and departmental unity across all academic cohorts.",
  };

  const defaultGallery: GalleryItem[] = (galleryJson as Array<Record<string, string>>).map((g, i) => ({
    id: g.id || `gal-${i + 1}`,
    label: g.label && !g.label.includes("[") ? g.label : `DCS Championship Moment ${i + 1}`,
    sport: g.sport || "cricket",
    color: g.color || "#1A6FBF",
    photoUrl: g.photoUrl || g.imageUrl || undefined,
    videoUrl: g.videoUrl || undefined,
  }));

  const defaultTournament: TournamentConfig = {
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
    description: "Cricket, football, basketball, badminton, tug of war and table tennis for all 31 classes. Men's and women's tournaments run separately, with a clash-free schedule.",
    announcementNotice: "Tournament details and fixtures will be announced by the society.",
    updatedAt: new Date().toISOString(),
  };

  const defaultChampions: StoredChampion[] = (championsJson as Array<Record<string, unknown>>).map((c, i) => ({
    id: `champ-${i + 1}`,
    year: Number(c.year) || 2025,
    sportId: String(c.sportId || "cricket"),
    gender: (c.gender as "male" | "female") || "male",
    championClassId: String(c.championClassId || ""),
    runnerUpClassId: c.runnerUpClassId ? String(c.runnerUpClassId) : undefined,
    notes: c.notes ? String(c.notes) : undefined,
    scoreSummary: c.scoreSummary ? String(c.scoreSummary) : undefined,
    photoUrl: c.photoUrl ? String(c.photoUrl) : undefined,
    updatedAt: new Date().toISOString(),
  }));

  return {
    tournament: defaultTournament,
    rules: defaultRules,
    announcements: defaultAnnouncements,
    committee: defaultCommittee,
    contact: defaultContact,
    gallery: defaultGallery,
    champions: defaultChampions,
  };
}

import { fetchPortalContentFromSupabase, syncPortalContentToSupabase } from "./supabase-store";

let inMemoryPortalContent: PortalContentData | null = null;
let lastRemotePortalFetchAt = 0;
let inFlightPortalFetch: Promise<PortalContentData> | null = null;
const PORTAL_REMOTE_TTL_MS = 3000;

export function loadPortalContent(): PortalContentData {
  if (inMemoryPortalContent) {
    return inMemoryPortalContent;
  }

  try {
    if (fs.existsSync(CONTENT_PATH)) {
      const raw = fs.readFileSync(CONTENT_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed && parsed.rules && parsed.announcements && parsed.committee) {
        let changed = false;
        if (Array.isArray(parsed.committee)) {
          parsed.committee = parsed.committee.map((member: StoredCommitteeMember, index: number) => {
            if (member.id) return member;
            changed = true;
            return { ...member, id: `committee-legacy-${index + 1}` };
          });
        }
        const defaults = getDefaultData().tournament;
        if (!parsed.tournament) {
          parsed.tournament = defaults;
          changed = true;
        }
        const startDate = isValidDate(parsed.tournament.startDate)
          ? parsed.tournament.startDate
          : defaults.startDate;
        const storedEndDate = isValidDate(parsed.tournament.endDate)
          ? parsed.tournament.endDate
          : defaults.endDate;
        const existingDays = Number(parsed.tournament.days);
        const rangeDays = getTournamentEventDatesInRange(startDate, storedEndDate).length;
        const validDateRange = rangeDays >= 2 && rangeDays <= 30;
        const days = validDateRange
          ? rangeDays
          : Number.isInteger(existingDays) && existingDays >= 2 && existingDays <= 30
            ? existingDays
            : defaults.days;
        const endDate = validDateRange
          ? storedEndDate
          : getTournamentEventDates(startDate, days).at(-1) ?? defaults.endDate;
        let dayStartTime = isValidTime(parsed.tournament.dayStartTime)
          ? parsed.tournament.dayStartTime
          : defaults.dayStartTime;
        let dayEndTime = isValidTime(parsed.tournament.dayEndTime)
          ? parsed.tournament.dayEndTime
          : defaults.dayEndTime;
        if (dayStartTime >= dayEndTime) {
          dayStartTime = defaults.dayStartTime;
          dayEndTime = defaults.dayEndTime;
        }
        const timing = `${displayTime(dayStartTime)} – ${displayTime(dayEndTime)} daily`;
        if (
          parsed.tournament.days !== days ||
          parsed.tournament.dayStartTime !== dayStartTime ||
          parsed.tournament.dayEndTime !== dayEndTime ||
          parsed.tournament.endDate !== endDate ||
          parsed.tournament.timing !== timing
        ) {
          changed = true;
        }
        const rawDayTimings: unknown = parsed.tournament.dayTimings;
        const dayTimings = normalizeDayTimings(
          rawDayTimings,
          days,
          dayStartTime,
          dayEndTime
        );
        if (JSON.stringify(rawDayTimings) !== JSON.stringify(dayTimings)) {
          changed = true;
        }
        parsed.tournament = {
          ...defaults,
          ...parsed.tournament,
          startDate,
          endDate,
          days,
          dayStartTime,
          dayEndTime,
          dayTimings,
          timing,
        };
        if (!parsed.champions || !Array.isArray(parsed.champions)) {
          parsed.champions = (championsJson as Array<Record<string, unknown>>).map((c, i) => ({
            id: `champ-${i + 1}`,
            year: Number(c.year) || 2025,
            sportId: String(c.sportId || "cricket"),
            gender: (c.gender as "male" | "female") || "male",
            championClassId: String(c.championClassId || ""),
            runnerUpClassId: c.runnerUpClassId ? String(c.runnerUpClassId) : undefined,
            notes: c.notes ? String(c.notes) : undefined,
            updatedAt: new Date().toISOString(),
          }));
          changed = true;
        }
        if (changed) {
          savePortalContent(parsed);
        }
        inMemoryPortalContent = parsed;
        return parsed;
      }
    }
  } catch (err) {
    console.error("Error reading portal content store:", err);
  }

  const defaults = getDefaultData();
  savePortalContent(defaults);
  inMemoryPortalContent = defaults;
  return defaults;
}

function writePortalContentToDisk(data: PortalContentData): boolean {
  try {
    fs.writeFileSync(CONTENT_PATH, JSON.stringify(data, null, 2), "utf-8");
    return true;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (!errorMsg.includes("EROFS") && !errorMsg.includes("read-only")) {
      console.warn("Could not write to local portal-content.json:", errorMsg);
    }
    return false;
  }
}

export function savePortalContent(data: PortalContentData) {
  inMemoryPortalContent = data;
  lastRemotePortalFetchAt = Date.now();
  writePortalContentToDisk(data);
  // Asynchronously sync to Supabase database
  syncPortalContentToSupabase(data).catch((err) => {
    console.warn("Could not sync portal content to Supabase:", err);
  });
}

export class PersistenceUnavailableError extends Error {
  constructor(
    message = "Database unavailable: Supabase cannot be reached on a read-only server filesystem. Update NEXT_PUBLIC_SUPABASE_URL and keys in Vercel Environment Variables."
  ) {
    super(message);
    this.name = "PersistenceUnavailableError";
  }
}

export async function savePortalContentAsync(data: PortalContentData): Promise<void> {
  inMemoryPortalContent = data;
  lastRemotePortalFetchAt = Date.now();
  const localSaved = writePortalContentToDisk(data);
  const remoteSaved = await syncPortalContentToSupabase(data);
  if (!localSaved && !remoteSaved) {
    throw new PersistenceUnavailableError();
  }
}

export async function loadPortalContentAsync(forceRefresh = false): Promise<PortalContentData> {
  if (
    !forceRefresh &&
    inMemoryPortalContent &&
    Date.now() - lastRemotePortalFetchAt < PORTAL_REMOTE_TTL_MS
  ) {
    return inMemoryPortalContent;
  }
  if (!forceRefresh && inFlightPortalFetch) {
    return inFlightPortalFetch;
  }

  const fetchPromise = (async () => {
    try {
      const remote = await fetchPortalContentFromSupabase();
      lastRemotePortalFetchAt = Date.now();
      if (remote) {
        inMemoryPortalContent = remote;
        return remote;
      }
      return loadPortalContent();
    } finally {
      if (!forceRefresh) {
        inFlightPortalFetch = null;
      }
    }
  })();

  if (!forceRefresh) {
    inFlightPortalFetch = fetchPromise;
  }
  return fetchPromise;
}

// ── Rules CRUD ──
export function addRule(rule: Omit<TournamentRule, "id" | "updatedAt">): TournamentRule {
  const store = loadPortalContent();
  const newRule: TournamentRule = {
    ...rule,
    id: `rule-${Date.now()}`,
    updatedAt: new Date().toISOString(),
  };
  store.rules.push(newRule);
  savePortalContent(store);
  return newRule;
}

export async function addRuleAsync(rule: Omit<TournamentRule, "id" | "updatedAt">): Promise<TournamentRule> {
  const store = await loadPortalContentAsync(true);
  const newRule: TournamentRule = {
    ...rule,
    id: `rule-${Date.now()}`,
    updatedAt: new Date().toISOString(),
  };
  store.rules.push(newRule);
  await savePortalContentAsync(store);
  return newRule;
}

export function updateRule(id: string, updates: Partial<TournamentRule>): TournamentRule | null {
  const store = loadPortalContent();
  const idx = store.rules.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  store.rules[idx] = {
    ...store.rules[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  savePortalContent(store);
  return store.rules[idx];
}

export async function updateRuleAsync(id: string, updates: Partial<TournamentRule>): Promise<TournamentRule | null> {
  const store = await loadPortalContentAsync(true);
  const idx = store.rules.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  store.rules[idx] = {
    ...store.rules[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  await savePortalContentAsync(store);
  return store.rules[idx];
}

export function deleteRule(id: string): boolean {
  const store = loadPortalContent();
  const len = store.rules.length;
  store.rules = store.rules.filter((r) => r.id !== id);
  if (store.rules.length !== len) {
    savePortalContent(store);
    return true;
  }
  return false;
}

export async function deleteRuleAsync(id: string): Promise<boolean> {
  const store = await loadPortalContentAsync(true);
  const len = store.rules.length;
  store.rules = store.rules.filter((r) => r.id !== id);
  if (store.rules.length !== len) {
    await savePortalContentAsync(store);
    return true;
  }
  return false;
}

// ── Announcements CRUD ──
export function addAnnouncement(ann: Omit<StoredAnnouncement, "id" | "updatedAt">): StoredAnnouncement {
  const store = loadPortalContent();
  const newAnn: StoredAnnouncement = {
    ...ann,
    id: `ann-${Date.now()}`,
    updatedAt: new Date().toISOString(),
  };
  store.announcements.unshift(newAnn);
  savePortalContent(store);
  return newAnn;
}

export async function addAnnouncementAsync(ann: Omit<StoredAnnouncement, "id" | "updatedAt">): Promise<StoredAnnouncement> {
  const store = await loadPortalContentAsync(true);
  const newAnn: StoredAnnouncement = {
    ...ann,
    id: `ann-${Date.now()}`,
    updatedAt: new Date().toISOString(),
  };
  store.announcements.unshift(newAnn);
  await savePortalContentAsync(store);
  return newAnn;
}

export function updateAnnouncement(id: string, updates: Partial<StoredAnnouncement>): StoredAnnouncement | null {
  const store = loadPortalContent();
  const idx = store.announcements.findIndex((a) => a.id === id);
  if (idx === -1) return null;
  store.announcements[idx] = {
    ...store.announcements[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  savePortalContent(store);
  return store.announcements[idx];
}

export async function updateAnnouncementAsync(id: string, updates: Partial<StoredAnnouncement>): Promise<StoredAnnouncement | null> {
  const store = await loadPortalContentAsync(true);
  const idx = store.announcements.findIndex((a) => a.id === id);
  if (idx === -1) return null;
  store.announcements[idx] = {
    ...store.announcements[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  await savePortalContentAsync(store);
  return store.announcements[idx];
}

export function deleteAnnouncement(id: string): boolean {
  const store = loadPortalContent();
  const len = store.announcements.length;
  store.announcements = store.announcements.filter((a) => a.id !== id);
  if (store.announcements.length !== len) {
    savePortalContent(store);
    return true;
  }
  return false;
}

export async function deleteAnnouncementAsync(id: string): Promise<boolean> {
  const store = await loadPortalContentAsync(true);
  const len = store.announcements.length;
  store.announcements = store.announcements.filter((a) => a.id !== id);
  if (store.announcements.length !== len) {
    await savePortalContentAsync(store);
    return true;
  }
  return false;
}

// ── Committee Members CRUD ──
export function addCommitteeMember(member: Omit<StoredCommitteeMember, "id">): StoredCommitteeMember {
  const store = loadPortalContent();
  const newMember: StoredCommitteeMember = {
    ...member,
    id: `comm-${Date.now()}`,
  };
  store.committee.push(newMember);
  savePortalContent(store);
  return newMember;
}

export async function addCommitteeMemberAsync(member: Omit<StoredCommitteeMember, "id">): Promise<StoredCommitteeMember> {
  const store = await loadPortalContentAsync(true);
  const newMember: StoredCommitteeMember = {
    ...member,
    id: `comm-${Date.now()}`,
  };
  store.committee.push(newMember);
  await savePortalContentAsync(store);
  return newMember;
}

export function updateCommitteeMember(id: string, updates: Partial<StoredCommitteeMember>): StoredCommitteeMember | null {
  const store = loadPortalContent();
  const idx = store.committee.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  store.committee[idx] = {
    ...store.committee[idx],
    ...updates,
  };
  savePortalContent(store);
  return store.committee[idx];
}

export async function updateCommitteeMemberAsync(id: string, updates: Partial<StoredCommitteeMember>): Promise<StoredCommitteeMember | null> {
  const store = await loadPortalContentAsync(true);
  const idx = store.committee.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  store.committee[idx] = {
    ...store.committee[idx],
    ...updates,
  };
  await savePortalContentAsync(store);
  return store.committee[idx];
}

export function deleteCommitteeMember(id: string): boolean {
  const store = loadPortalContent();
  const len = store.committee.length;
  store.committee = store.committee.filter((c) => c.id !== id);
  if (store.committee.length !== len) {
    savePortalContent(store);
    return true;
  }
  return false;
}

export async function deleteCommitteeMemberAsync(id: string): Promise<boolean> {
  const store = await loadPortalContentAsync(true);
  const len = store.committee.length;
  store.committee = store.committee.filter((c) => c.id !== id);
  if (store.committee.length !== len) {
    await savePortalContentAsync(store);
    return true;
  }
  return false;
}

// ── Contact Info Update ──
export function updateContactDetails(updates: Partial<ContactDetails>): ContactDetails {
  const store = loadPortalContent();
  store.contact = {
    ...store.contact,
    ...updates,
  };
  savePortalContent(store);
  return store.contact;
}

export async function updateContactDetailsAsync(updates: Partial<ContactDetails>): Promise<ContactDetails> {
  const store = await loadPortalContentAsync(true);
  store.contact = {
    ...store.contact,
    ...updates,
  };
  await savePortalContentAsync(store);
  return store.contact;
}

// ── Gallery CRUD ──
export function addGalleryItem(item: Omit<GalleryItem, "id">): GalleryItem {
  const store = loadPortalContent();
  const newItem: GalleryItem = {
    ...item,
    id: `gal-${Date.now()}`,
  };
  store.gallery.push(newItem);
  savePortalContent(store);
  return newItem;
}

export async function addGalleryItemAsync(item: Omit<GalleryItem, "id">): Promise<GalleryItem> {
  const store = await loadPortalContentAsync(true);
  const newItem: GalleryItem = {
    ...item,
    id: `gal-${Date.now()}`,
  };
  store.gallery.push(newItem);
  await savePortalContentAsync(store);
  return newItem;
}

export function deleteGalleryItem(id: string): boolean {
  const store = loadPortalContent();
  const len = store.gallery.length;
  store.gallery = store.gallery.filter((g) => g.id !== id);
  if (store.gallery.length !== len) {
    savePortalContent(store);
    return true;
  }
  return false;
}

export async function deleteGalleryItemAsync(id: string): Promise<boolean> {
  const store = await loadPortalContentAsync(true);
  const len = store.gallery.length;
  store.gallery = store.gallery.filter((g) => g.id !== id);
  if (store.gallery.length !== len) {
    await savePortalContentAsync(store);
    return true;
  }
  return false;
}

// ── Tournament Config CRUD ──
export function getTournamentConfig(): TournamentConfig {
  const store = loadPortalContent();
  return store.tournament;
}

function applyTournamentConfigUpdates(
  store: PortalContentData,
  updates: Partial<TournamentConfig>
): TournamentConfig {
  const startDate = updates.startDate ?? store.tournament.startDate;
  const dateRangeChanged = updates.startDate !== undefined || updates.endDate !== undefined;
  const requestedEndDate = updates.endDate ?? store.tournament.endDate;
  const rangeDays = getTournamentEventDatesInRange(startDate, requestedEndDate).length;
  const days = dateRangeChanged ? rangeDays : updates.days ?? store.tournament.days;
  const currentTimings = normalizeDayTimings(
    store.tournament.dayTimings,
    store.tournament.days,
    store.tournament.dayStartTime,
    store.tournament.dayEndTime
  );
  const dayTimings = updates.dayTimings
    ? normalizeDayTimings(
        updates.dayTimings,
        days,
        updates.dayStartTime ?? currentTimings[0]?.startTime ?? store.tournament.dayStartTime,
        updates.dayEndTime ?? currentTimings[0]?.endTime ?? store.tournament.dayEndTime
      )
    : Array.from({ length: days }, (_, index) => ({
        day: index + 1,
        startTime: currentTimings[index]?.startTime ?? updates.dayStartTime ?? store.tournament.dayStartTime,
        endTime: currentTimings[index]?.endTime ?? updates.dayEndTime ?? store.tournament.dayEndTime,
      }));
  const dayStartTime = dayTimings[0]?.startTime ?? store.tournament.dayStartTime;
  const dayEndTime = dayTimings[0]?.endTime ?? store.tournament.dayEndTime;
  if (!Number.isInteger(days) || days < 2 || days > 30) {
    throw new Error("Tournament duration must be between 2 and 30 days.");
  }
  if (!isValidDate(startDate)) {
    throw new Error("Tournament start date must be a valid date.");
  }
  if (!isValidDate(requestedEndDate) || (dateRangeChanged && days !== rangeDays)) {
    throw new Error("Tournament end date must form a valid weekday range with the start date.");
  }
  if (
    dayTimings.length !== days ||
    dayTimings.some(
      (timing, index) =>
        timing.day !== index + 1 ||
        !isValidTime(timing.startTime) ||
        !isValidTime(timing.endTime) ||
        timing.startTime >= timing.endTime
    )
  ) {
    throw new Error("Configure a valid start and end time for each tournament day.");
  }
  store.tournament = {
    ...store.tournament,
    ...updates,
    startDate,
    endDate: dateRangeChanged
      ? requestedEndDate
      : getTournamentEventDates(startDate, days).at(-1) ?? requestedEndDate,
    days,
    dayStartTime,
    dayEndTime,
    dayTimings,
    timing: dayTimings.every(
      (timing) =>
        timing.startTime === dayTimings[0].startTime &&
        timing.endTime === dayTimings[0].endTime
    )
      ? `${displayTime(dayStartTime)} – ${displayTime(dayEndTime)} daily`
      : `${days} individually configured tournament days`,
    updatedAt: new Date().toISOString(),
  };
  return store.tournament;
}

export function updateTournamentConfig(updates: Partial<TournamentConfig>): TournamentConfig {
  const store = loadPortalContent();
  const updated = applyTournamentConfigUpdates(store, updates);
  savePortalContent(store);
  return updated;
}

export async function updateTournamentConfigAsync(
  updates: Partial<TournamentConfig>
): Promise<TournamentConfig> {
  const store = await loadPortalContentAsync();
  const updated = applyTournamentConfigUpdates(store, updates);
  await savePortalContentAsync(store);
  return updated;
}

export function resetTournamentConfig(): TournamentConfig {
  const store = loadPortalContent();
  const tournament = getDefaultData().tournament;
  store.tournament = tournament;
  savePortalContent(store);
  return tournament;
}

export async function resetTournamentConfigAsync(): Promise<TournamentConfig> {
  const store = await loadPortalContentAsync();
  const tournament = getDefaultData().tournament;
  store.tournament = tournament;
  await savePortalContentAsync(store);
  return tournament;
}

// ── Champions & Hall of Fame CRUD ──
export function getChampionsList(): StoredChampion[] {
  const store = loadPortalContent();
  return store.champions || [];
}

export function addChampion(champ: Omit<StoredChampion, "id" | "updatedAt">): StoredChampion {
  const store = loadPortalContent();
  if (!store.champions) store.champions = [];
  const cleanPhotoUrl =
    typeof champ.photoUrl === "string" && champ.photoUrl.trim()
      ? champ.photoUrl.trim()
      : undefined;
  const newChamp: StoredChampion = {
    ...champ,
    photoUrl: cleanPhotoUrl,
    id: `champ-${Date.now()}`,
    updatedAt: new Date().toISOString(),
  };
  store.champions.unshift(newChamp);
  savePortalContent(store);
  return newChamp;
}

export async function addChampionAsync(
  champ: Omit<StoredChampion, "id" | "updatedAt">
): Promise<StoredChampion> {
  const store = await loadPortalContentAsync(true);
  if (!store.champions) store.champions = [];
  const cleanPhotoUrl =
    typeof champ.photoUrl === "string" && champ.photoUrl.trim()
      ? champ.photoUrl.trim()
      : undefined;
  const newChamp: StoredChampion = {
    ...champ,
    photoUrl: cleanPhotoUrl,
    id: `champ-${Date.now()}`,
    updatedAt: new Date().toISOString(),
  };
  store.champions.unshift(newChamp);
  await savePortalContentAsync(store);
  return newChamp;
}

export function updateChampion(id: string, updates: Partial<StoredChampion>): StoredChampion | null {
  const store = loadPortalContent();
  if (!store.champions) return null;
  const idx = store.champions.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const hasPhotoUpdate = "photoUrl" in updates;
  const cleanPhotoUrl =
    typeof updates.photoUrl === "string" && updates.photoUrl.trim()
      ? updates.photoUrl.trim()
      : undefined;
  store.champions[idx] = {
    ...store.champions[idx],
    ...updates,
    ...(hasPhotoUpdate ? { photoUrl: cleanPhotoUrl } : {}),
    updatedAt: new Date().toISOString(),
  };
  savePortalContent(store);
  return store.champions[idx];
}

export async function updateChampionAsync(
  id: string,
  updates: Partial<StoredChampion>
): Promise<StoredChampion | null> {
  const store = await loadPortalContentAsync(true);
  if (!store.champions) return null;
  const idx = store.champions.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const hasPhotoUpdate = "photoUrl" in updates;
  const cleanPhotoUrl =
    typeof updates.photoUrl === "string" && updates.photoUrl.trim()
      ? updates.photoUrl.trim()
      : undefined;
  store.champions[idx] = {
    ...store.champions[idx],
    ...updates,
    ...(hasPhotoUpdate ? { photoUrl: cleanPhotoUrl } : {}),
    updatedAt: new Date().toISOString(),
  };
  await savePortalContentAsync(store);
  return store.champions[idx];
}

export function deleteChampion(id: string): boolean {
  const store = loadPortalContent();
  if (!store.champions) return false;
  const len = store.champions.length;
  store.champions = store.champions.filter((c) => c.id !== id);
  if (store.champions.length !== len) {
    savePortalContent(store);
    return true;
  }
  return false;
}

export async function deleteChampionAsync(id: string): Promise<boolean> {
  const store = await loadPortalContentAsync(true);
  if (!store.champions) return false;
  const len = store.champions.length;
  store.champions = store.champions.filter((c) => c.id !== id);
  if (store.champions.length !== len) {
    await savePortalContentAsync(store);
    return true;
  }
  return false;
}
