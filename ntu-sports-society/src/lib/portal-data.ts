import { loadPortalContent, loadPortalContentAsync, type PortalContentData } from "@/lib/content-store";
import type {
  Announcement,
  ChampionRecord,
  CommitteeMember,
} from "@/lib/types";
import type { ContactDetails, TournamentRule } from "@/lib/content-store";

function mapChampions(content: PortalContentData): ChampionRecord[] {
  return content.champions.map((champion) => ({
    year: champion.year,
    sportId: champion.sportId,
    gender: champion.gender,
    championClassId: champion.championClassId,
    runnerUpClassId: champion.runnerUpClassId,
    scoreSummary: champion.scoreSummary ?? champion.notes,
    photoUrl: champion.photoUrl,
  }));
}

function mapAnnouncements(content: PortalContentData): Announcement[] {
  return content.announcements.map(({ id, title, date, summary }) => ({
    id,
    title,
    date,
    summary,
  }));
}

function mapCommittee(content: PortalContentData): CommitteeMember[] {
  return content.committee.map((member) => ({
    id: member.id,
    name: member.name,
    role: member.role,
    image: member.image,
    photo: member.image,
    department: member.department,
    email: member.email,
    phone: member.phone,
  }));
}

function mapGallery(content: PortalContentData): Array<{ id: string; label: string; sport: string; color: string; photoUrl?: string; videoUrl?: string }> {
  return content.gallery.map((item) => ({
    id: item.id,
    label: item.label,
    sport: item.sport.toLowerCase() === "egaming" ? "E-Gaming" : item.sport,
    color: item.color,
    photoUrl: item.photoUrl ?? item.imageUrl,
    videoUrl: item.videoUrl,
  }));
}

export function getChampions(): ChampionRecord[] {
  return mapChampions(loadPortalContent());
}

export async function getChampionsAsync(): Promise<ChampionRecord[]> {
  return mapChampions(await loadPortalContentAsync());
}

export function getAnnouncements(): Announcement[] {
  return mapAnnouncements(loadPortalContent());
}

export async function getAnnouncementsAsync(): Promise<Announcement[]> {
  return mapAnnouncements(await loadPortalContentAsync());
}

export function getCommittee(): CommitteeMember[] {
  return mapCommittee(loadPortalContent());
}

export async function getCommitteeAsync(): Promise<CommitteeMember[]> {
  return mapCommittee(await loadPortalContentAsync());
}

export function getGallery(): Array<{ id: string; label: string; sport: string; color: string; photoUrl?: string; videoUrl?: string }> {
  return mapGallery(loadPortalContent());
}

export async function getGalleryAsync(): Promise<Array<{ id: string; label: string; sport: string; color: string; photoUrl?: string; videoUrl?: string }>> {
  return mapGallery(await loadPortalContentAsync());
}

export function getPortalRules(): TournamentRule[] {
  return loadPortalContent().rules;
}

export async function getPortalRulesAsync(): Promise<TournamentRule[]> {
  return (await loadPortalContentAsync()).rules;
}

export function getContactDetails(): ContactDetails {
  return loadPortalContent().contact;
}

export async function getContactDetailsAsync(): Promise<ContactDetails> {
  return (await loadPortalContentAsync()).contact;
}
