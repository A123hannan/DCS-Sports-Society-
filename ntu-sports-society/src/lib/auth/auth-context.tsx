"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "../supabaseClient";

export type UserRole = "visitor" | "team_rep" | "scorer" | "admin";

export interface AuthContextType {
  role: UserRole;
  teamId: string;
  user: User | null;
  session: Session | null;
  loading: boolean;
  setRole: (role: UserRole) => void;
  setTeamId: (teamId: string) => void;
  isRoleModalOpen: boolean;
  setIsRoleModalOpen: (open: boolean) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  role: "visitor",
  teamId: "bscs-5a-m",
  user: null,
  session: null,
  loading: true,
  setRole: () => {},
  setTeamId: () => {},
  isRoleModalOpen: false,
  setIsRoleModalOpen: () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole>("visitor");
  const [teamId, setTeamIdState] = useState<string>("bscs-5a-m");
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState<boolean>(false);

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        const fetchedRole = (s.user.user_metadata?.role as UserRole) || "visitor";
        setRoleState(fetchedRole);
      } else {
        // Fallback to localStorage
        try {
          const savedRole = localStorage.getItem("ntu_sports_role") as UserRole;
          const savedTeam = localStorage.getItem("ntu_sports_team");
          if (savedRole && ["visitor", "team_rep", "scorer", "admin"].includes(savedRole)) {
            setRoleState(savedRole);
          }
          if (savedTeam) setTeamIdState(savedTeam);
        } catch {}
      }
      setLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        const fetchedRole = (s.user.user_metadata?.role as UserRole) || "visitor";
        setRoleState(fetchedRole);
        try { localStorage.setItem("ntu_sports_role", fetchedRole); } catch {}
      } else {
        setRoleState("visitor");
        try { localStorage.removeItem("ntu_sports_role"); } catch {}
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const setRole = (newRole: UserRole) => {
    setRoleState(newRole);
    try { localStorage.setItem("ntu_sports_role", newRole); } catch {}
  };

  const setTeamId = (newTeam: string) => {
    setTeamIdState(newTeam);
    try { localStorage.setItem("ntu_sports_team", newTeam); } catch {}
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setRoleState("visitor");
    setTeamIdState("bscs-5a-m");
    setUser(null);
    setSession(null);
    try {
      localStorage.removeItem("ntu_sports_role");
      localStorage.removeItem("ntu_sports_team");
    } catch {}
  };

  return (
    <AuthContext.Provider
      value={{ role, teamId, user, session, loading, setRole, setTeamId, isRoleModalOpen, setIsRoleModalOpen, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
