import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Search, Calendar, UserPlus, ArrowRight } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export type DashboardNavSearchItem = {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  section?: string;
};

export function DashboardCommandPalette({
  open,
  onOpenChange,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: DashboardNavSearchItem[];
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? items.filter((i) => i.label.toLowerCase().includes(q) || i.to.toLowerCase().includes(q))
    : items;

  const go = (to: string) => {
    onOpenChange(false);
    setQuery("");
    navigate({ to: to as any });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 max-w-xl bg-surface/95 backdrop-blur-2xl overflow-hidden">
        <DialogTitle className="sr-only">Quick Search &amp; Navigation</DialogTitle>

        <div className="flex items-center px-4 border-b border-border/70">
          <Search className="size-4 text-muted-foreground shrink-0 mr-3" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to module, clinic settings, or patient workflow... (⌘K)"
            aria-label="Jump to module or workflow"
            className="w-full h-12 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-mono text-muted-foreground bg-secondary rounded-md border border-border/60">
            ESC
          </kbd>
        </div>

        <div className="max-h-[56vh] overflow-y-auto p-2.5 space-y-3">
          {!q && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Quick Actions
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 px-1">
                <button
                  type="button"
                  onClick={() => go("/dashboard/appointments")}
                  className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium bg-secondary/70 hover:bg-secondary text-foreground transition-colors cursor-pointer text-left"
                >
                  <span className="flex items-center gap-2">
                    <Calendar className="size-3.5 text-muted-foreground" /> New Appointment
                  </span>
                  <ArrowRight className="size-3 text-muted-foreground" />
                </button>
                <button
                  type="button"
                  onClick={() => go("/dashboard/patients")}
                  className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium bg-secondary/70 hover:bg-secondary text-foreground transition-colors cursor-pointer text-left"
                >
                  <span className="flex items-center gap-2">
                    <UserPlus className="size-3.5 text-muted-foreground" /> New Patient
                  </span>
                  <ArrowRight className="size-3 text-muted-foreground" />
                </button>
              </div>
            </div>
          )}

          <div>
            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Workspace ({filtered.length})
            </div>
            {filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                No matching workspace views for "{query}"
              </div>
            ) : (
              <div className="space-y-0.5">
                {filtered.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.to}
                      type="button"
                      onClick={() => go(item.to)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium text-foreground hover:bg-secondary transition-colors cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="size-4 text-muted-foreground shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                        {item.to.replace("/dashboard", "") || "/"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
