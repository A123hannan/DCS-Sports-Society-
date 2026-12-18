import fs from "fs";
import path from "path";
import type { Match } from "./types";
import {
  loadPortalContentAsync,
  updateTournamentConfigAsync,
  PersistenceUnavailableError,
} from "./content-store";

export interface CustomScheduleTemplate {
  id: string;
  sportId: string;
  gender: "male" | "female";
  fileName: string;
  matchDurationMinutes: number;
  slotMinutes: number;
  tournamentDays: number;
  matches: Match[];
  uploadedAt: string;
}

const TEMPLATE_PATH = path.join(process.cwd(), "src", "data", "custom-schedule-templates.json");
let inMemoryTemplates: CustomScheduleTemplate[] | null = null;

export function getCustomScheduleTemplates(): CustomScheduleTemplate[] {
  if (inMemoryTemplates) return inMemoryTemplates;
  try {
    if (fs.existsSync(TEMPLATE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(TEMPLATE_PATH, "utf-8"));
      if (Array.isArray(parsed)) {
        inMemoryTemplates = parsed as CustomScheduleTemplate[];
        return inMemoryTemplates;
      }
    }
  } catch (error) {
    console.error("Could not read custom schedule templates:", error);
  }
  return [];
}

export async function getCustomScheduleTemplatesAsync(): Promise<CustomScheduleTemplate[]> {
  try {
    const portal = await loadPortalContentAsync(true);
    const stored = portal.tournament.customScheduleTemplates;
    if (Array.isArray(stored)) {
      inMemoryTemplates = stored as CustomScheduleTemplate[];
      return inMemoryTemplates;
    }
  } catch (error) {
    console.warn("Could not load custom templates from portal content:", error);
  }
  return getCustomScheduleTemplates();
}

export function saveCustomScheduleTemplates(templates: CustomScheduleTemplate[]): void {
  inMemoryTemplates = templates;
  try {
    fs.writeFileSync(TEMPLATE_PATH, JSON.stringify(templates, null, 2), "utf-8");
  } catch (error) {
    console.warn("Custom schedule templates are in memory only:", error);
  }
}

export async function saveCustomScheduleTemplatesAsync(
  templates: CustomScheduleTemplate[]
): Promise<void> {
  inMemoryTemplates = templates;
  try {
    saveCustomScheduleTemplates(templates);
  } catch {
    // Read-only serverless filesystem; continue with remote persistence.
  }
  try {
    await updateTournamentConfigAsync({
      customScheduleTemplates: templates,
    });
  } catch (error) {
    if (error instanceof PersistenceUnavailableError) throw error;
    throw new PersistenceUnavailableError();
  }
}

