import { DEMO_PASSWORD, demoAccounts } from "@/demo/seed";
import { resetDemoData } from "@/demo/db";

const ROLE_LABEL: Record<string, string> = { admin: "Admin", hr: "HR", manager: "Manager", employee: "Employee" };

/** Demo sign-in shortcuts: click an account to fill the form. */
export default function DemoAccounts({ onPick }: { onPick: (email: string, password: string) => void }) {
  return (
    <div className="text-left">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
        Demo accounts · password <span className="font-mono normal-case text-foreground">{DEMO_PASSWORD}</span>
      </p>
      <div className="grid grid-cols-2 gap-2">
        {demoAccounts().map((a) => (
          <button
            key={a.email}
            type="button"
            onClick={() => onPick(a.email, DEMO_PASSWORD)}
            className="rounded-xl border border-border/70 px-3 py-2 text-left hover:border-primary/60 hover:bg-primary/5 transition-colors"
          >
            <span className="block text-sm font-medium text-foreground">{a.name}</span>
            <span className="block text-xs text-muted-foreground">{ROLE_LABEL[a.role]} · {a.title}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          if (!window.confirm("Put all demo data back to how it started? Changes made in the demo will be lost.")) return;
          resetDemoData();
          window.location.reload();
        }}
        className="mt-4 text-xs text-muted-foreground hover:text-foreground underline underline-offset-4"
      >
        Reset demo data
      </button>
    </div>
  );
}
