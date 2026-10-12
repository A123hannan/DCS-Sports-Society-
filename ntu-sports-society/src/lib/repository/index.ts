import type { TournamentRepository } from "./types";
import { devRepository } from "./dev-adapter";
import { SupabaseTournamentRepository } from "./supabase-adapter";

export * from "./types";
export * from "./dev-adapter";
export * from "./supabase-adapter";

export function getRepository(): TournamentRepository {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (url && key) {
    return new SupabaseTournamentRepository(url, key);
  }

  return devRepository;
}
