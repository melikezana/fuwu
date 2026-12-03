import type { ButtonHTMLAttributes, ComponentType, ReactNode } from "react";
import { ClipboardList, Eye, MessageCircle, Power, PowerOff, UserCheck, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

// İstemci bileşenlerinin de kullandığı admin düğmeleri: sunucuya özel kod (menü, veri okuma) içermez.
type IconComponent = ComponentType<{ "aria-hidden"?: boolean; className?: string; size?: number }>;

type AdminActionButtonProps = {
  children: ReactNode;
  icon: IconComponent;
  tone?: "approve" | "neutral" | "reject";
} & ButtonHTMLAttributes<HTMLButtonElement>;

export const adminActionIcons = {
  activate: Power,
  approve: UserCheck,
  detail: Eye,
  passive: PowerOff,
  reject: XCircle,
  message: MessageCircle,
  status: ClipboardList,
};

export function AdminActionButton({
  children,
  className,
  disabled = false,
  icon: Icon,
  title,
  tone = "neutral",
  type = "button",
  ...buttonProps
}: AdminActionButtonProps) {
  const enabledToneClasses = {
    approve:
      "border-transparent bg-[var(--brand-orange)] text-[#241c16] hover:bg-[var(--brand-orange-dark)]",
    neutral:
      "border-[var(--border)] bg-white text-[var(--brand-navy)] hover:border-[rgba(255,138,0,0.42)] hover:bg-[var(--brand-orange-soft)]",
    reject: "border-red-200 bg-red-50 text-red-700 hover:border-red-300 hover:bg-red-100",
  };

  return (
    <button
      className={cn(
        "inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-md border px-3 py-2 text-center text-xs font-semibold leading-4 transition-colors disabled:opacity-75",
        disabled
          ? "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--muted)]"
          : enabledToneClasses[tone],
        className,
      )}
      disabled={disabled}
      title={title ?? (disabled ? "Bu işlem şu anda kapalı" : undefined)}
      type={type}
      {...buttonProps}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {children}
    </button>
  );
}
