"use client";

import { useEffect, useState } from "react";

interface VideoUploadFieldProps {
  label: string;
  value?: string;
  onFileChange: (file: File | null) => void;
}

const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
const VIDEO_TYPES = ["video/mp4", "video/webm"];

export function VideoUploadField({ label, value, onFileChange }: VideoUploadFieldProps) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    if (selectedFile.size > MAX_VIDEO_SIZE) {
      setError("Choose a video up to 50 MB.");
      return;
    }
    if (!VIDEO_TYPES.includes(selectedFile.type)) {
      setError("Choose an MP4 or WebM video.");
      return;
    }
    setFile(selectedFile);
    onFileChange(selectedFile);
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
            <video
              src={preview}
              autoPlay
              muted
              loop
              playsInline
              aria-label={`${label} preview`}
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-2xl text-slate-600" aria-hidden="true">
              🎬
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <input
            type="file"
            accept="video/mp4,video/webm"
            onChange={(event) => handleChange(event.target.files?.[0])}
            className="block w-full cursor-pointer text-xs text-slate-300 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-slate-700"
          />
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            {file ? file.name : value ? "Choose a new video to replace the current one." : "Select an MP4 or WebM video from your device · up to 50 MB."}
          </p>
          {error && <p className="mt-1 text-xs font-medium text-red-400" role="alert">{error}</p>}
        </div>
      </div>
    </div>
  );
}
