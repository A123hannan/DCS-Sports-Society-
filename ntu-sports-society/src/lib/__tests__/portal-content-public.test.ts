import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/content-store", () => ({
  loadPortalContent: () => ({
    champions: [{
      id: "champion-1",
      year: 2026,
      sportId: "cricket",
      gender: "male",
      championClassId: "bscs-1",
      scoreSummary: "Won by 12 runs",
      photoUrl: "/uploads/champion.png",
      updatedAt: "2026-01-01T00:00:00.000Z",
    }],
    announcements: [{
      id: "announcement-1",
      title: "Tournament update",
      date: "2026-01-01",
      summary: "Fixtures are ready.",
      updatedAt: "2026-01-01T00:00:00.000Z",
    }],
    committee: [{
      id: "member-1",
      name: "Admin-added member",
      role: "President",
      image: "/uploads/member.png",
      department: "Computer Science",
      email: "member@example.edu",
      phone: "+92 300 1234567",
    }],
    gallery: [{
      id: "moment-1",
      label: "Final match",
      sport: "Cricket",
      color: "green",
      imageUrl: "/uploads/moment.png",
      videoUrl: "/uploads/highlight.mp4",
    }, {
      id: "moment-2",
      label: "E-Gaming 2025",
      sport: "egaming",
      color: "blue",
      videoUrl: "/uploads/esports.mp4",
    }],
    rules: [{
      id: "rule-1",
      category: "General Rules",
      title: "Fair play",
      content: "Respect the officials.",
      updatedAt: "2026-01-01T00:00:00.000Z",
    }],
    contact: {
      email: "sports@example.edu",
      instagram: "sports",
      whatsapp: "0000000000",
      phone: "0000000000",
      office: "Sports Office",
      timings: "Weekdays",
      aboutDescription: "Admin-managed about text.",
    },
  }),
}));

import {
  getAnnouncements,
  getChampions,
  getCommittee,
  getContactDetails,
  getGallery,
  getPortalRules,
} from "../portal-data";

describe("public admin-managed portal content", () => {
  it("exposes newly administered committee members and their uploaded photos", () => {
    expect(getCommittee()).toEqual([expect.objectContaining({
      name: "Admin-added member",
      id: "member-1",
      image: "/uploads/member.png",
      photo: "/uploads/member.png",
      department: "Computer Science",
      email: "member@example.edu",
      phone: "+92 300 1234567",
    })]);
  });

  it("maps uploaded champions and gallery photos into public data", () => {
    expect(getChampions()[0]).toMatchObject({
      championClassId: "bscs-1",
      scoreSummary: "Won by 12 runs",
      photoUrl: "/uploads/champion.png",
    });
    expect(getGallery()[0].photoUrl).toBe("/uploads/moment.png");
    expect(getGallery()[0].videoUrl).toBe("/uploads/highlight.mp4");
    expect(getGallery()[1]).toMatchObject({
      sport: "E-Gaming",
      videoUrl: "/uploads/esports.mp4",
    });
  });

  it("serves announcements, rules, and contact details from admin content", () => {
    expect(getAnnouncements()[0].title).toBe("Tournament update");
    expect(getPortalRules()[0].title).toBe("Fair play");
    expect(getContactDetails().aboutDescription).toBe("Admin-managed about text.");
  });
});
