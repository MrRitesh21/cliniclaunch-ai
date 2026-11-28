import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sparkles, ArrowRight, X, CheckCircle2, Zap } from "lucide-react";

export function DemoConversionWidget({
  onExitDemo,
  onStartTrial,
}: {
  onExitDemo: () => void;
  onStartTrial: () => void;
}) {
  const [minimized, setMinimized] = useState(false);

  if (minimized) {
    return (
      <div className="fixed bottom-6 right-6 z-50 animate-in fade-in zoom-in duration-200">
        <button
          onClick={onStartTrial}
          className="bg-foreground text-background font-semibold px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-2 text-xs border border-white/10 hover:opacity-90 transition-all group cursor-pointer"
        >
          <Sparkles className="size-3.5 text-emerald-400" />
          <span>Start 14-Day Free Trial</span>
          <ArrowRight className="size-3.5 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 max-w-sm w-[calc(100vw-3rem)] bg-neutral-950/95 text-neutral-100 border border-white/10 rounded-3xl p-5 shadow-2xl backdrop-blur-2xl animate-in slide-in-from-bottom-5 duration-300 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-white/10 border border-white/10 px-2.5 py-1 rounded-full text-[10px] font-medium text-neutral-200 uppercase tracking-wider">
          <Zap className="size-3 text-emerald-400" />
          <span>14-Day Free Trial Available</span>
        </div>
        <button
          onClick={() => setMinimized(true)}
          className="text-neutral-400 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
          title="Minimize conversion card"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Body */}
      <div className="space-y-1.5">
        <h4 className="font-display text-base font-semibold text-white leading-snug">
          Ready to launch your own clinic workspace?
        </h4>
        <p className="text-xs text-neutral-300 leading-relaxed">
          Launch <strong className="text-white">your own clinic website</strong>, WhatsApp automation &amp; digital EHR in 5 minutes with <strong className="text-white">0% commission</strong>.
        </p>
      </div>

      {/* Action Buttons */}
      <div className="space-y-2.5 pt-1">
        <Button
          size="lg"
          onClick={onStartTrial}
          className="w-full bg-white text-neutral-950 hover:bg-neutral-100 h-11 text-xs font-semibold gap-1.5 cursor-pointer"
        >
          Start 14-Day Free Trial <ArrowRight className="size-4" />
        </Button>

        <div className="flex items-center justify-between text-[11px] text-neutral-400 px-1">
          <span className="flex items-center gap-1">
            <CheckCircle2 className="size-3 text-emerald-400" /> Cancel anytime
          </span>
          <button onClick={onExitDemo} className="underline hover:text-neutral-200 cursor-pointer">
            Exit Demo
          </button>
        </div>
      </div>
    </div>
  );
}
