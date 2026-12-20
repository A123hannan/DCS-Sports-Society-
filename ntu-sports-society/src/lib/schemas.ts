import { z } from "zod";

export const GenderSchema = z.enum(["male", "female"]);

export const SchoolClassSchema = z.object({
  id: z.string(),
  program: z.string().min(1),
  semester: z.number().int().positive(),
  section: z.string(),
  name: z.string(),
});

export const TeamSchema = z.object({
  id: z.string(),
  classId: z.string(),
  gender: GenderSchema,
  name: z.string(),
});

export const VenueSchema = z.object({
  id: z.string(),
  name: z.string(),
});

export const SportSchema = z.object({
  id: z.string(),
  name: z.string(),
  minutes: z.number(),
  buffer: z.number(),
  venues: z.object({
    male: z.array(VenueSchema),
    female: z.array(VenueSchema),
  }),
  startDay: z.tuple([z.number(), z.number(), z.number(), z.number(), z.number()]),
  enabled: z
    .object({
      male: z.boolean(),
      female: z.boolean(),
    })
    .optional(),
});

export const FeedSchema = z.union([
  z.object({ team: z.string() }),
  z.object({ match: z.string(), outcome: z.enum(["winner", "loser"]).optional() }),
  z.object({ group: z.string(), rank: z.number().int().positive() }),
]);

export const MatchSchema = z.object({
  id: z.string(),
  sportId: z.string(),
  gender: GenderSchema,
  round: z.number(),
  rounds: z.number(),
  roundName: z.string(),
  index: z.number(),
  feeders: z.tuple([FeedSchema, FeedSchema]),
  groupId: z.string().optional(),
  home: z.string().nullable(),
  away: z.string().nullable(),
  venueId: z.string(),
  day: z.number(),
  start: z.number(),
  end: z.number(),
  provisional: z.boolean().default(false),
  isExhibition: z.boolean().optional(),
  status: z.enum(["scheduled", "live", "finished", "postponed"]).default("scheduled"),
  score: z
    .object({
      home: z.number(),
      away: z.number(),
      note: z.string().optional(),
    })
    .optional(),
  winner: z.string().nullable().default(null),
  planned: z
    .object({
      day: z.number(),
      start: z.number(),
      venueId: z.string(),
    })
    .optional(),
});

export const SquadPlayerSchema = z.object({
  name: z.string(),
  rollNo: z.string(),
  position: z.string().optional(),
});

export const SquadSchema = z.object({
  teamId: z.string(),
  sportId: z.string(),
  captain: z.string(),
  viceCaptain: z.string().optional(),
  manager: z.string().optional(),
  players: z.array(SquadPlayerSchema),
  _sample: z.boolean().optional(),
});

export const ChampionRecordSchema = z.object({
  year: z.number(),
  sportId: z.string(),
  gender: GenderSchema,
  championClassId: z.string(),
  runnerUpClassId: z.string().optional(),
  _sample: z.boolean().optional(),
});

export const AnnouncementSchema = z.object({
  id: z.string(),
  title: z.string(),
  date: z.string(),
  summary: stringFallback(z.string()),
});

function stringFallback(schema: z.ZodString) {
  return schema;
}

export const CommitteeMemberSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(100),
  role: z.string().trim().min(1).max(120),
  photo: z.string().optional(),
  image: z.string().optional(),
  department: z.string().trim().max(120).optional(),
  email: z.string().email().max(254).optional(),
  phone: z.string().optional(),
});

export const BlackoutSchema = z.object({
  day: z.number().optional(),
  start: z.union([z.number(), z.string()]),
  end: z.union([z.number(), z.string()]),
  label: z.string(),
});

export const SettingsSchema = z.object({
  dayStart: z.number(),
  dayEnd: z.number(),
  days: z.number(),
  dayWindows: z.array(z.object({
    day: z.number().int().positive(),
    start: z.number().int().min(0).max(1439),
    end: z.number().int().min(1).max(1440),
  })).optional(),
  reserveDays: z.number().default(1),
  restSameSport: z.number().default(60),
  restCrossSport: z.number().default(60),
  blackouts: z.array(BlackoutSchema).default([]),
  step: z.number().optional(),
  seed: z.number().optional(),
  maxDay: z.number().optional(),
  minRest: z.number().optional(),
  crossRest: z.number().optional(),
});

export const ScheduleGeneratedSchema = z.object({
  config: SettingsSchema,
  classes: z.array(SchoolClassSchema),
  teams: z.array(TeamSchema),
  sports: z.array(SportSchema),
  matches: z.array(MatchSchema),
});
