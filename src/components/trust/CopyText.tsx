"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyText({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className="commerce-secondary" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
    }}>
      {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {copied ? "Kopyalandı" : label}
    </button>
  );
}
