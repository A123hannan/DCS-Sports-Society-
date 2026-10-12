"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type UserRole = "visitor" | "team_rep" | "scorer" | "admin";

export interface AuthContextType {
  role: UserRole;
  teamId: string;
  setRole: (role: UserRole) => void;
  setTeamId: (teamId: string) => void;
  isRoleModalOpen: boolean;
  setIsRoleModalOpen: (open: boolean) => void;
}

const AuthContext = createContext<AuthContextType>({
  role: "visitor",
  teamId: "bscs-5a-m",
  setRole: () => {},
  setTeamId: () => {},
  isRoleModalOpen: false,
  setIsRoleModalOpen: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole>("visitor");
  const [teamId, setTeamIdState] = useState<string>("bscs-5a-m");
  const [isRoleModalOpen, setIsRoleModalOpen] = useState<boolean>(false);

  useEffect(() => {
    try {
      const savedRole = localStorage.getItem("ntu_sports_role") as UserRole;
      const savedTeam = localStorage.getItem("ntu_sports_team");
      if (savedRole && ["visitor", "team_rep", "scorer", "admin"].includes(savedRole)) {
        setRoleState(savedRole);
      }
      if (savedTeam) {
        setTeamIdState(savedTeam);
      }
    } catch {
      // localStorage may fail in private mode or SSR
    }
  }, []);

  const setRole = (newRole: UserRole) => {
    setRoleState(newRole);
    try {
      localStorage.setItem("ntu_sports_role", newRole);
    } catch {}
  };

  const setTeamId = (newTeam: string) => {
    setTeamIdState(newTeam);
    try {
      localStorage.setItem("ntu_sports_team", newTeam);
    } catch {}
  };

  return (
    <AuthContext.Provider
      value={{
        role,
        teamId,
        setRole,
        setTeamId,
        isRoleModalOpen,
        setIsRoleModalOpen,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
