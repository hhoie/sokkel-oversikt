import { useState } from "react";

async function writeClipboard(value: string) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const field = document.createElement("textarea");
    field.value = value;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.left = "-9999px";
    document.body.appendChild(field);
    field.select();
    document.execCommand("copy");
    field.remove();
  }
}

/** Liten knapp som kopierer adressen til visningen som er åpen. */
export function CopyLink({ href, tone = "light" }: { href: string; tone?: "light" | "dark" }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await writeClipboard(href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  const className =
    tone === "dark"
      ? "rounded-full px-2.5 py-1.5 text-sm font-medium text-white/80 hover:bg-white/15"
      : "rounded-md px-2 py-1 text-sm text-muted hover:bg-paper";

  return (
    <button
      type="button"
      className={className}
      onClick={(event) => {
        event.stopPropagation();
        void copy();
      }}
    >
      {copied ? "Kopiert" : "Kopier lenke"}
    </button>
  );
}
