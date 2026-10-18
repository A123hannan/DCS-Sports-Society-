import type { Metadata, Viewport } from "next";
import "@/styles/globals.css";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
<<<<<<< HEAD
=======

>>>>>>> cbc8375 (feat: add password visibility toggle to login/signup and restrict public signup to visitor role)

export const metadata: Metadata = {
  title: "NTU Sports Society | Dept. of Computer Science",
  description:
    "Official portal and tournament scheduling for the Sports Society, Department of Computer Science, National Textile University (NTU), Faisalabad.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

import { AuthProvider } from "@/lib/auth/auth-context";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-bg text-ink antialiased">
        <AuthProvider>
          <div className="flex min-h-screen flex-col">
            <SiteHeader />
            <main className="site-main min-w-0 flex-1 flex flex-col">
              {children}
            </main>
            <SiteFooter />
          </div>
        </AuthProvider>
      </body>
    </html>
  );
} 
