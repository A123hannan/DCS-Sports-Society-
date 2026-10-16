import Image from "next/image";

export function SiteFooter() {
  return (
    <footer className="w-full border-t border-line bg-ink text-white">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-6 text-[14px] sm:px-8">
        <div className="flex items-center gap-3">
          <Image
            src="/Images/DCS Sports society Logo.jpg"
            alt="DCS Sports Society Logo"
            width={32}
            height={32}
            className="rounded-md"
          />
          <span className="text-white/80">
            DCS Sports Society · Dept. of Computer Science · NTU Faisalabad
          </span>
        </div>
        <div className="flex items-center gap-2 text-white/60">
          <span>© {new Date().getFullYear()}</span>
          <span>·</span>
          <span>All rights reserved</span>
        </div>
      </div>
    </footer>
  );
}
