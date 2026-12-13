"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { createPortal } from "react-dom";

interface PhotoLightboxProps {
  src: string;
  alt: string;
  className: string;
  imageClassName?: string;
  sizes?: string;
  priority?: boolean;
}

export function PhotoLightbox({
  src,
  alt,
  className,
  imageClassName = "object-contain",
  sizes = "(max-width: 768px) 100vw, 50vw",
  priority = false,
}: PhotoLightboxProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const isInlineDataUrl = src.startsWith("data:") || src.startsWith("blob:");

  const overlay =
    mounted && open
      ? createPortal(
          <div
            className="fixed inset-0 z-[2147483647] flex h-[100dvh] min-h-screen w-screen items-center justify-center bg-slate-950/95 p-3 backdrop-blur-sm sm:p-6"
            role="presentation"
            onClick={() => {
              setOpen(false);
              triggerRef.current?.focus();
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-label={`Enlarged image: ${alt}`}
              className="relative flex h-full max-h-full w-full max-w-7xl flex-col items-center justify-center"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                ref={closeRef}
                type="button"
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className="mb-2 min-h-11 shrink-0 self-end rounded-xl border border-white/50 bg-slate-950/70 px-5 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-4 focus-visible:outline-white"
              >
                Close
              </button>
              <div className="relative min-h-0 w-full flex-1">
                <Image
                  src={src}
                  alt={alt}
                  fill
                  unoptimized={isInlineDataUrl}
                  sizes="100vw"
                  className="object-contain"
                  priority
                />
              </div>
            </section>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Enlarge photo: ${alt}`}
        onClick={() => setOpen(true)}
        className={`${className} focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary`}
      >
        <Image
          src={src}
          alt={alt}
          fill
          unoptimized={isInlineDataUrl}
          sizes={sizes}
          priority={priority}
          className={imageClassName}
        />
      </button>
      {overlay}
    </>
  );
}
