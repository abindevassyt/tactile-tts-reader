"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TranslationScenarioStudio } from "@/components/TranslationScenarioStudio";
import { fetchVoices, ingestRawText } from "@/lib/api";
import { DEFAULT_SETTINGS, loadSettings, saveDocumentOffline, saveSettings } from "@/lib/storage";
import { PersonaMode, ReaderSettings, VoiceProfile } from "@/types/reader";

export default function TranslatePage() {
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_SETTINGS);
  const [persona, setPersona] = useState<PersonaMode>("storytelling");
  const [voices, setVoices] = useState<VoiceProfile[]>([]);

  useEffect(() => {
    setSettings(loadSettings());
    fetchVoices().then(setVoices);
  }, []);

  const updateSettings = (patch: Partial<ReaderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  };

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-4xl px-4 pt-4">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF5A36]">
          <ArrowLeft className="w-4 h-4" /> Back to AuraRead
        </Link>
      </div>
      <TranslationScenarioStudio
        doc={null}
        persona={persona}
        settings={settings}
        voices={voices}
        onChangePersona={setPersona}
        onUpdateSettings={updateSettings}
        onVoiceAdded={(v) => setVoices((prev) => [v, ...prev])}
        onGeneratePodcast={() => {}}
        onStartShadowPlayback={async (orig, trans, lang) => {
          const doc = await ingestRawText(`Shadow (${lang})`, `${orig}\n\n${trans}`);
          await saveDocumentOffline(doc);
          window.location.href = "/";
        }}
      />
    </div>
  );
}
