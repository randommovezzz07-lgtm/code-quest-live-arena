import { Check, Copy } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { encode } from "uqr";

import { Button } from "@/components/ui/button";
import { joinLink } from "@/lib/player-link";

function CopyButton({ text, label, variant }: { text: string; label: string; variant?: "outline" }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2_000);
    } catch {
      toast.error("Your browser blocked copying. Select the text and copy it instead.");
    }
  };
  return (
    <Button
      onClick={() => void copy()}
      className={variant ? "border border-ink-soft bg-transparent text-ink shadow-none hover:bg-paper-deep" : undefined}
    >
      {done ? <Check /> : <Copy />} {done ? "Copied" : label}
    </Button>
  );
}

function Qr({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { data, size } = encode(text, { border: 0 });
    return { size, path: data.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : "")).join("")).join("") };
  }, [text]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="size-36 sm:size-44" role="img" aria-label="QR code that opens the player login" shapeRendering="crispEdges">
      <path d={path} className="fill-ink" />
    </svg>
  );
}

export function JoinPanel({ code }: { code: string }) {
  const link = joinLink(window.location.href, code);
  return (
    <section className="rounded-xl bg-paper p-6 text-ink shadow-stock sm:p-8" aria-label="Join code">
      <div className="flex flex-wrap items-center justify-between gap-8">
        <div className="min-w-0">
          <p className="font-bold">Join code</p>
          <p className="mt-1 font-display text-7xl leading-none font-black tracking-wider text-wine sm:text-8xl">{code}</p>
          <p className="mt-4 text-sm break-all text-ink-soft">{link}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <CopyButton text={code} label="Copy code" />
            <CopyButton text={link} label="Copy link" variant="outline" />
          </div>
        </div>
        <Qr text={link} />
      </div>
    </section>
  );
}
