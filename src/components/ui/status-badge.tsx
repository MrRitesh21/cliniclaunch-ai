import { cn } from "@/lib/utils";

const STATUS_MAP: Record<string, { label: string; className: string }> = {
  // Appointment statuses
  pending: {
    label: "Pending",
    className:
      "bg-[#E0A030]/15 text-[#8a5d0c] border-[#E0A030]/40 dark:bg-[#E0A030]/20 dark:text-[#f5c76b]",
  },
  confirmed: {
    label: "Confirmed",
    className:
      "bg-[#3B82C4]/12 text-[#235a91] border-[#3B82C4]/35 dark:bg-[#3B82C4]/20 dark:text-[#89bff0]",
  },
  checked_in: {
    label: "Checked In",
    className:
      "bg-[#E0A030]/15 text-[#8a5d0c] border-[#E0A030]/40 dark:bg-[#E0A030]/20 dark:text-[#f5c76b]",
  },
  waiting: {
    label: "In Waiting Room",
    className:
      "bg-[#E0A030]/15 text-[#8a5d0c] border-[#E0A030]/40 dark:bg-[#E0A030]/20 dark:text-[#f5c76b]",
  },
  serving: {
    label: "In Consult",
    className:
      "bg-[#DCEBF4] text-[#0F1E3C] border-[#B8D5E6] dark:bg-secondary dark:text-foreground",
  },
  in_consultation: {
    label: "In Consult",
    className:
      "bg-[#DCEBF4] text-[#0F1E3C] border-[#B8D5E6] dark:bg-secondary dark:text-foreground",
  },
  completed: {
    label: "Completed",
    className:
      "bg-[#E3EBE3] text-[#2E7D5B] border-[#829B83]/45 dark:bg-[#2E7D5B]/25 dark:text-[#98d8b7]",
  },
  cancelled: {
    label: "Cancelled",
    className:
      "bg-[#D64545]/12 text-[#b12f2f] border-[#D64545]/35 dark:bg-[#D64545]/20 dark:text-[#f29b9b]",
  },
  no_show: {
    label: "No-show",
    className:
      "bg-[#DCEBF4]/60 text-[#5B6B82] border-[#DCEBF4] dark:bg-muted dark:text-muted-foreground",
  },
  // Lead statuses
  new: {
    label: "New",
    className:
      "bg-[#3B82C4]/12 text-[#235a91] border-[#3B82C4]/35 dark:bg-[#3B82C4]/20 dark:text-[#89bff0]",
  },
  contacted: {
    label: "Contacted",
    className:
      "bg-[#E0A030]/15 text-[#8a5d0c] border-[#E0A030]/40 dark:bg-[#E0A030]/20 dark:text-[#f5c76b]",
  },
  converted: {
    label: "Converted",
    className:
      "bg-[#E3EBE3] text-[#2E7D5B] border-[#829B83]/45 dark:bg-[#2E7D5B]/25 dark:text-[#98d8b7]",
  },
  lost: {
    label: "Lost",
    className:
      "bg-[#DCEBF4]/60 text-[#5B6B82] border-[#DCEBF4] dark:bg-muted dark:text-muted-foreground",
  },
  // Generic
  active: { label: "Active", className: "bg-[#E3EBE3] text-[#2E7D5B] border-[#829B83]/45" },
  inactive: { label: "Inactive", className: "bg-[#DCEBF4]/60 text-[#5B6B82] border-[#DCEBF4]" },
  installed: { label: "Installed", className: "bg-[#E3EBE3] text-[#2E7D5B] border-[#829B83]/45" },
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const config = STATUS_MAP[status] ?? {
    label: status,
    className: "bg-muted text-muted-foreground border-border",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium tracking-tight border capitalize",
        config.className,
        className,
      )}
    >
      {config.label}
    </span>
  );
}
