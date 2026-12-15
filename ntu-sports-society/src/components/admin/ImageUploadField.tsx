"use client";

import { useEffect, useRef, useState } from "react";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";

interface ImageUploadFieldProps {
  label: string;
  value?: string;
  onFileChange: (file: File | null) => void;
  onClear?: () => void;
}

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;

export function ImageUploadField({
  label,
  value,
  onFileChange,
  onClear,
}: ImageUploadFieldProps) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFile(null);
    setError(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }, [value]);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const handleChange = (selectedFile: File | undefined) => {
    setError(null);
    if (!selectedFile) {
      setFile(null);
      onFileChange(null);
      return;
    }
    if (selectedFile.size > MAX_IMAGE_SIZE) {
      setError("Choose an image smaller than 8 MB.");
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(selectedFile.type)) {
      setError("Choose a JPG, PNG, WebP, or GIF image.");
      return;
    }
    setFile(selectedFile);
    onFileChange(selectedFile);
  };

  const handleClear = () => {
    setFile(null);
    setPreviewUrl(null);
    setError(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
    onFileChange(null);
    onClear?.();
  };

  const preview = previewUrl || value;

  return (
    <div>
      <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-300">
        {label}
      </label>
      <div className="flex flex-col gap-3 rounded-xl border border-slate-700 bg-slate-950/70 p-3 sm:flex-row sm:items-center">
        <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-lg border border-slate-800 bg-slate-900 sm:w-36">
          {preview ? (
            <PhotoLightbox
              src={preview}
              alt={`${label} preview`}
              className="absolute inset-0 h-full w-full"
              imageClassName="object-contain"
              sizes="144px"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-2xl text-slate-600" aria-hidden="true">
              📷
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(event) => handleChange(event.target.files?.[0])}
            className="block w-full cursor-pointer text-xs text-slate-300 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-slate-700"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] leading-relaxed text-slate-500">
              {file ? file.name : value ? "Choose a new image to replace the current photo." : "Select an image from your device. JPG, PNG, WebP, or GIF · up to 8 MB."}
            </p>
            {(file || (value && onClear)) && (
              <button
                type="button"
                onClick={handleClear}
                className="text-[11px] font-semibold text-red-400 hover:text-red-300"
              >
                Remove photo
              </button>
            )}
          </div>
          {error && <p className="mt-1 text-xs font-medium text-red-400" role="alert">{error}</p>}
        </div>
      </div>
    </div>
  );
}
