import { loadPortalContent } from "@/lib/content-store";
import type {
  Announcement,
  ChampionRecord,
  CommitteeMember,
} from "@/lib/types";
import type { ContactDetails, TournamentRule } from "@/lib/content-store";

export function getChampions(): ChampionRecord[] {
  return loadPortalContent().champions.map((champion) => ({
    year: champion.year,
    sportId: champion.sportId,
    gender: champion.gender,
    championClassId: champion.championClassId,
    runnerUpClassId: champion.runnerUpClassId,
    scoreSummary: champion.scoreSummary ?? champion.notes,
    photoUrl: champion.photoUrl,
  }));
}

export function getAnnouncements(): Announcement[] {
  return loadPortalContent().announcements.map(({ id, title, date, summary }) => ({
    id,
    title,
    date,
    summary,
  }));
}

export function getCommittee(): CommitteeMember[] {
  return loadPortalContent().committee.map((member) => ({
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

export function getGallery(): Array<{ id: string; label: string; sport: string; color: string; photoUrl?: string; videoUrl?: string }> {
  return loadPortalContent().gallery.map((item) => ({
    id: item.id,
    label: item.label,
    sport: item.sport.toLowerCase() === "egaming" ? "E-Gaming" : item.sport,
    color: item.color,
    photoUrl: item.photoUrl ?? item.imageUrl,
    videoUrl: item.videoUrl,
  }));
}

export function getPortalRules(): TournamentRule[] {
  return loadPortalContent().rules;
}

export function getContactDetails(): ContactDetails {
  return loadPortalContent().contact;
}
