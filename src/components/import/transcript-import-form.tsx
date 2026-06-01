"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { IMPORT_SESSION_KEY } from "@/lib/import/import-session-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function TranscriptImportForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    meetingTitle: "",
    meetingDate: "",
    sourceType: "transcript" as "transcript" | "email" | "notes",
    attendees: "",
    text: "",
  });

  async function onFile(file: File | null) {
    if (!file) return;
    const t = await file.text();
    setForm((f) => ({ ...f, text: t }));
    toast.success(`Loaded ${file.name}`);
  }

  async function extract() {
    if (!form.meetingTitle.trim()) {
      toast.error("Meeting title is required");
      return;
    }
    if (form.text.trim().length < 50) {
      toast.error("Paste or upload at least 50 characters");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/import/transcript/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meetingTitle: form.meetingTitle.trim(),
          meetingDate: form.meetingDate || null,
          sourceType: form.sourceType,
          attendees: form.attendees.trim() || null,
          text: form.text.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Extraction failed");
        return;
      }
      sessionStorage.setItem(IMPORT_SESSION_KEY, JSON.stringify(data));
      router.push("/meetings/import/review");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200/80">
        <Label htmlFor="title">Meeting title</Label>
        <Input
          id="title"
          className="mt-2 bg-white"
          placeholder="May 2026 Greens Committee"
          value={form.meetingTitle}
          onChange={(e) =>
            setForm((f) => ({ ...f, meetingTitle: e.target.value }))
          }
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200/80">
          <Label htmlFor="date">Meeting date</Label>
          <Input
            id="date"
            type="date"
            className="mt-2"
            value={form.meetingDate}
            onChange={(e) =>
              setForm((f) => ({ ...f, meetingDate: e.target.value }))
            }
          />
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200/80">
          <Label htmlFor="type">Source type</Label>
          <select
            id="type"
            className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            value={form.sourceType}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                sourceType: e.target.value as typeof form.sourceType,
              }))
            }
          >
            <option value="transcript">Transcript</option>
            <option value="email">Email</option>
            <option value="notes">Notes</option>
          </select>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200/80">
        <Label htmlFor="attendees">Attendees (optional)</Label>
        <Input
          id="attendees"
          className="mt-2"
          placeholder="Ryan Caton, Dwayne, Stacey, Mike Zehr"
          value={form.attendees}
          onChange={(e) =>
            setForm((f) => ({ ...f, attendees: e.target.value }))
          }
        />
      </div>

      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200/80">
        <Label htmlFor="text">Transcript, email, or notes</Label>
        <Textarea
          id="text"
          className="mt-2 min-h-[240px] font-mono text-sm"
          value={form.text}
          onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
        />
        <div className="mt-3 flex items-center gap-3 text-sm">
          <Label className="cursor-pointer text-green-700">
            Upload file
            <input
              type="file"
              accept=".txt,.md,.csv,text/plain"
              className="hidden"
              onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            />
          </Label>
          <span className="text-slate-500">{form.text.length} chars</span>
        </div>
      </div>

      <Button
        type="button"
        disabled={loading}
        className="w-full bg-green-700 py-6 text-base text-white hover:bg-green-800 sm:w-auto"
        onClick={extract}
      >
        {loading ? "Extracting…" : "Extract for review"}
      </Button>
      <p className="text-sm text-slate-500">
        Nothing is saved until you approve items on the review screen. No demo or
        placeholder records are created.
      </p>
    </div>
  );
}
