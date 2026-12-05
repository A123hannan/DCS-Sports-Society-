import Image from "next/image";
import Link from "next/link";
export function SiteFooter() {
  return (
    <footer className="w-full border-t border-line bg-ink text-white">
      <div className="mx-auto max-w-[1920px] flex flex-col  px-4 pt-6 sm:px-8  text-[14px] ">
        <div className=" flex flex-wrap items-center justify-between gap-4 ">
          <div className="flex items-center gap-3">
            <Image
              src="/Images/DCS Sports society Logo.jpg"
              alt="DCS Sports Society Logo"
              width={32}
              height={32}
              className="rounded-md"
            />
            <span className="hidden md:flex text-white/80">
              DCS Sports Society · Dept. of Computer Science · NTU Faisalabad
            </span>
            <span className="md:hidden text-white/80">
              DCS Sports Society · NTU Faisalabad
            </span>
          </div>
          <div className="flex items-center gap-2 text-white/60">
            <span>&copy; {new Date().getFullYear()}</span>
            <span>·</span>
            <span>All rights reserved</span>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-[1920px] flex flex-col items-start lg:items-center px-4 py-6 sm:px-8  text-[14px] ">
        <div className="flex items-center gap-2 text-white/60">
          <span>Developed by:</span>
          <Link
            href="https://www.linkedin.com/in/abdul-hannan-ibrahim-61040b285/?isSelfProfile=true"
            className="cursor-pointer text-blue-500 hover:underline"
          >
            Abdul Hannan Ibrahim
          </Link>
        </div>
      </div>
    </footer>
  );
}
