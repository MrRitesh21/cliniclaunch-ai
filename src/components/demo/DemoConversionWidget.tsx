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
          className="bg-[#0F1E3C] text-[#eef6fa] font-semibold px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-2 text-xs border border-[#b8d5e6]/20 hover:opacity-90 transition-all group cursor-pointer"
        >
          <Sparkles className="size-3.5 text-sage" />
          <span>Start 14-Day Free Trial</span>
          <ArrowRight className="size-3.5 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 max-w-sm w-[calc(100vw-3rem)] bg-[#0F1E3C]/95 text-[#eef6fa] border border-[#b8d5e6]/20 rounded-3xl p-5 shadow-2xl backdrop-blur-2xl animate-in slide-in-from-bottom-5 duration-300 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-sage/20 border border-sage/35 px-2.5 py-1 rounded-full text-[10px] font-medium text-[#eef6fa] uppercase tracking-wider">
          <Zap className="size-3 text-sage" />
          <span>14-Day Free Trial Available</span>
        </div>
        <button
          onClick={() => setMinimized(true)}
          className="text-[#b8d5e6]/75 hover:text-[#eef6fa] p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
          title="Minimize conversion card"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Body */}
      <div className="space-y-1.5">
        <h4 className="font-display text-base font-semibold text-[#eef6fa] leading-snug">
          Ready to launch your own clinic workspace?
        </h4>
        <p className="text-xs text-[#b8d5e6]/85 leading-relaxed">
          Launch <strong className="text-[#eef6fa]">your own clinic website</strong>, WhatsApp automation &amp; digital EHR in 5 minutes with <strong className="text-[#eef6fa]">0% commission</strong>.
        </p>
      </div>

      {/* Action Buttons */}
      <div className="space-y-2.5 pt-1">
        <Button
          size="lg"
          onClick={onStartTrial}
          className="w-full h-11 text-xs font-semibold gap-1.5 cursor-pointer"
        >
          Start 14-Day Free Trial <ArrowRight className="size-4" />
        </Button>

        <div className="flex items-center justify-between text-[11px] text-[#b8d5e6]/75 px-1">
          <span className="flex items-center gap-1">
            <CheckCircle2 className="size-3 text-sage" /> Cancel anytime
          </span>
          <button onClick={onExitDemo} className="underline hover:text-[#eef6fa] cursor-pointer">
            Exit Demo
          </button>
        </div>
      </div>
    </div>
  );
}
