import logoUrl from "@/assets/peoplewing-icon.svg";
import { cn } from "@/lib/utils";

interface LogoProps {
  size?: number;
  showText?: boolean;
  textClassName?: string;
  className?: string;
  tagline?: string;
}

export default function Logo({
  size = 40,
  showText = true,
  textClassName,
  className,
  tagline,
}: LogoProps) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <img
        src={logoUrl}
        alt="PeopleWing"
        width={size}
        height={size}
        className="rounded-xl shadow-lg shadow-primary/20"
        style={{ width: size, height: size }}
      />
      {showText && (
        <div className="flex flex-col leading-tight">
          <h2 className={cn("font-bold text-foreground font-display", textClassName)}>
            PeopleWing
          </h2>
          {tagline && (
            <p className="text-xs text-muted-foreground">{tagline}</p>
          )}
        </div>
      )}
    </div>
  );
}
