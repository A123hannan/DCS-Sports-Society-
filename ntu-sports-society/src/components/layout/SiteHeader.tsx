"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth/auth-context";
import { RoleSwitcher } from "./RoleSwitcher";

export function SiteHeader() {
  const pathname = usePathname();
  const { role, setIsRoleModalOpen } = useAuth();

  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/about", label: "About" },
    { href: "/squads", label: "Squads" },
    { href: "/schedule", label: "Schedule" },
    { href: "/results", label: "Results" },
    { href: "/champions", label: "Champions" },
    { href: "/contact", label: "Contact" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#DDE7E1] bg-white">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0B7A5E] font-display text-[15px] font-extrabold text-white">
            NTU
          </div>
          <div>
            <div className="font-display text-[17px] font-bold text-[#0F2A24]">
              Sports Society
            </div>
            <div className="text-[12px] text-[#53675F]">
              Dept. of Computer Science · Faisalabad
            </div>
          </div>
        </Link>

        <nav
          aria-label="Main Navigation"
          className="order-3 flex w-full items-center gap-6 overflow-x-auto text-[15px] font-medium whitespace-nowrap pb-1 sm:order-2 sm:w-auto sm:pb-0"
        >
          {navLinks.map((link) => {
            const isActive =
              link.href === "/"
                ? pathname === "/"
                : pathname?.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`py-1 transition-colors ${
                  isActive
                    ? "font-bold text-[#0B7A5E]"
                    : "text-[#0F2A24] hover:text-[#0B7A5E]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="order-2 flex items-center gap-2.5 sm:order-3">
          <RoleSwitcher />
          {role === "admin" ? (
            <Link
              href="/admin"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#0B7A5E] px-4 py-2 text-xs sm:text-sm font-bold text-white transition-opacity hover:opacity-90"
            >
              Admin
            </Link>
          ) : role === "team_rep" ? (
            <Link
              href="/dashboard"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#0B7A5E] px-4 py-2 text-xs sm:text-sm font-bold text-white transition-opacity hover:opacity-90"
            >
              Dashboard
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setIsRoleModalOpen(true)}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#0B7A5E] px-4 py-2 text-xs sm:text-sm font-bold text-white transition-opacity hover:opacity-90 cursor-pointer"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
