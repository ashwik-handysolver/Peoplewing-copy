import { useState, useEffect } from "react";
import Logo from "@/components/Logo";
import WingmanFloatingButton from "@/components/WingmanFloatingButton";
import { useAuth } from "@/contexts/AuthContext";
import { getMyProfileBits } from "@/lib/myProfileBits";
import { supabase } from "@/integrations/supabase/client";
import { useRole } from "@/hooks/useRole";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Clock, CalendarDays, FileText, Send,
  Users, CheckSquare, Palette, CalendarRange, LogOut, Menu, X, Shield, Settings, CalendarOff, PartyPopper, IndianRupee, ListChecks,
  Download, Smartphone, CheckCircle2, Sun, Moon, Receipt, Home, Target, Radar, UsersRound, ClipboardList, Award, Droplet, TrendingUp,
  Scale, Gamepad2, ShoppingBag, CalendarPlus, Library, Rocket, BrainCircuit, FileBadge
} from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import { useGoalPermission } from "@/hooks/useGoalPermission";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import NotificationBell from "@/components/NotificationBell";
import StretchBreak from "@/components/StretchBreak";
import EnergyAvatarRing from "@/components/EnergyAvatarRing";
import EnergyPickerModal from "@/components/EnergyPickerModal";
import { useTodayEnergy } from "@/hooks/useTodayEnergy";
import { useTodayClockIn } from "@/hooks/useTodayClockIn";
import { ENERGY_META } from "@/lib/energy";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger
} from "@/components/ui/dialog";

const memberNav = [
  { to: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { to: "/assistant", icon: BrainCircuit, label: "Ask Wingman" },
  { to: "/attendance", icon: Clock, label: "Attendance" },
  { to: "/apply-leave", icon: Send, label: "Apply Leave" },
  { to: "/wfh-request", icon: Home, label: "WFH Request" },
  { to: "/my-leaves", icon: FileText, label: "My Leaves" },
  { to: "/team-calendar", icon: CalendarRange, label: "Team Calendar" },
  { to: "/events", icon: CalendarPlus, label: "Events" },
  { to: "/my-tasks", icon: ListChecks, label: "My Tasks" },
  { to: "/team-focus", icon: Radar, label: "Team Focus" },
  { to: "/my-goals", icon: Target, label: "My Goals" },
  { to: "/playground", icon: Gamepad2, label: "Playground" },
  { to: "/feather-store", icon: ShoppingBag, label: "Feather Store" },
  { to: "/my-reviews", icon: ClipboardList, label: "My Reviews" },
  { to: "/my-report-card", icon: Award, label: "My Report Card" },
  { to: "/reimbursements", icon: Receipt, label: "Reimbursements" },
  { to: "/my-payslips", icon: IndianRupee, label: "My Payslips" },
  { to: "/onboarding", icon: ListChecks, label: "Onboarding" },
  { to: "/meet-the-team", icon: UsersRound, label: "Meet The Team" },
  { to: "/docket", icon: Library, label: "Docket" },
  { to: "/feature-roadmap", icon: Rocket, label: "Feature Roadmap" },
];

const hrNav = [
  { to: "/hr", icon: LayoutDashboard, label: "HR Dashboard" },
  { to: "/hr/ai-insights", icon: BrainCircuit, label: "AI Insights" },
  { to: "/hr/leave-requests", icon: CheckSquare, label: "Leave Requests" },
  { to: "/hr/attendance", icon: Clock, label: "Team Attendance" },
  { to: "/hr/goals", icon: Target, label: "Goal Management" },
  { to: "/hr/report-cards", icon: Award, label: "Report Cards / KPI" },
  { to: "/hr/payroll", icon: IndianRupee, label: "Payroll" },
  { to: "/hr/reimbursements", icon: Receipt, label: "Reimbursements" },
  { to: "/hr/users-calendar", icon: CalendarRange, label: "All Users Calendar" },
  { to: "/hr/leave-types", icon: Palette, label: "Leave Types" },
  { to: "/hr/leave-balances", icon: FileText, label: "Leave Balances" },
  { to: "/hr/team", icon: Users, label: "Team Members" },
  { to: "/hr/work-time", icon: Settings, label: "Work Time Config" },
  { to: "/hr/weekend", icon: CalendarOff, label: "Weekend Config" },
  { to: "/hr/holidays", icon: PartyPopper, label: "Holidays" },
  { to: "/hr/appraisals", icon: TrendingUp, label: "Appraisals" },
  { to: "/hr/wfh", icon: Home, label: "Work From Home" },
  { to: "/hr/playground", icon: Gamepad2, label: "Playground" },
  { to: "/hr/feather-store", icon: ShoppingBag, label: "Feather Store" },
  { to: "/hr/reviews", icon: ClipboardList, label: "Performance Reviews" },
  { to: "/hr/grading-scale", icon: Scale, label: "Grading Scale" },
  { to: "/hr/onboarding", icon: ListChecks, label: "Onboarding" },
  { to: "/hr/docket", icon: Library, label: "Docket" },
  { to: "/hr/doc-generator", icon: FileBadge, label: "Doc Generator" },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const { isHR, isHRLimited } = useRole();
  const showHRSection = isHR || isHRLimited;
  const visibleHrNav = isHR
    ? hrNav
    : hrNav.filter((i) => i.to === "/hr" || i.to === "/hr/leave-requests" || i.to === "/hr/docket");
  const { canCreateGoals } = useGoalPermission();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileData, setProfileData] = useState<any>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getMyProfileBits(user.id).then((data) => {
      if (!cancelled && data) setProfileData(data);
    }, () => { /* top bar falls back to email */ });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const displayName = profileData?.full_name || user?.email;
  const avatarUrl = profileData?.avatar_url;
  const { mood: myMood, loaded: moodLoaded, setMood: setMyMood } = useTodayEnergy(user?.id);
  const { clockedIn: clockedInToday, loaded: clockInLoaded } = useTodayClockIn(user?.id);
  const moodMeta = myMood ? ENERGY_META[myMood] : null;
  // Mood check-in only becomes mandatory after the user has clocked in today
  const mustPickMood = !!user && moodLoaded && clockInLoaded && clockedInToday && !myMood;



  return (
    <div className="flex min-h-screen bg-background">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm md:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-[82vw] max-w-[19rem] flex flex-col border-r border-sidebar-border/60 p-4 will-change-transform",
          "transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] shadow-2xl shadow-black/40",
          "md:w-64 md:max-w-none md:sticky md:top-3 md:h-[calc(100vh-1.5rem)] md:translate-x-0 md:ml-3 md:my-3 md:rounded-2xl md:shadow-xl md:self-start md:border",
          "bg-gradient-to-b from-sidebar via-sidebar to-[hsl(var(--sidebar-accent))]/40",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
        style={{
          paddingTop: "max(1rem, env(safe-area-inset-top))",
          paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
          paddingLeft: "max(1rem, env(safe-area-inset-left))",
        }}
      >
        <div className="flex items-center justify-between gap-2 mb-5 px-1 pt-1">
          <Logo size={36} tagline="Dashboard" textClassName="text-base" />
          <button
            aria-label="Close menu"
            className="md:hidden shrink-0 h-10 w-10 -mr-1 rounded-full flex items-center justify-center bg-sidebar-accent/60 text-muted-foreground active:scale-95 transition-transform"
            onClick={() => setMobileOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>


        <nav className="flex-1 space-y-0.5 overflow-y-auto pr-1 -mr-1 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-thumb]:rounded-full">
          <div className="flex items-center gap-2 px-3 mb-2 mt-1">
            <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground/70 font-semibold">Member</p>
            <div className="flex-1 h-px bg-gradient-to-r from-border/80 to-transparent" />
          </div>
          {memberNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/dashboard"}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200",
                isActive
                  ? "text-primary bg-gradient-to-r from-primary/10 via-primary/5 to-transparent shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.12)]"
                  : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/60 hover:translate-x-0.5"
              )}
            >
              {({ isActive }) => (
                <>
                  <span className={cn(
                    "absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r-full bg-gradient-to-b from-primary to-primary/60 transition-all duration-300",
                    isActive ? "opacity-100 shadow-[0_0_8px_hsl(var(--primary)/0.6)]" : "opacity-0 group-hover:opacity-40 h-3"
                  )} />
                  <span className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-lg transition-all",
                    isActive
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground group-hover:bg-muted/70 group-hover:text-foreground"
                  )}>
                    <item.icon className="h-4 w-4" />
                  </span>
                  <span className="truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          ))}

          {!showHRSection && canCreateGoals && (
            <NavLink
              to="/hr/goals"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200",
                isActive
                  ? "text-primary bg-gradient-to-r from-primary/10 via-primary/5 to-transparent shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.12)]"
                  : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/60 hover:translate-x-0.5"
              )}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground group-hover:bg-muted/70 group-hover:text-foreground transition-all">
                <Target className="h-4 w-4" />
              </span>
              Goal Management
            </NavLink>
          )}

          {showHRSection && (
            <>
              <div className="my-4 h-px bg-gradient-to-r from-transparent via-border to-transparent" />
              <div className="flex items-center gap-2 px-3 mb-2">
                <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground/70 font-semibold">HR Management</p>
                <div className="flex-1 h-px bg-gradient-to-r from-border/80 to-transparent" />
              </div>
              {visibleHrNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/hr"}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) => cn(
                    "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200",
                    isActive
                      ? "text-primary bg-gradient-to-r from-primary/10 via-primary/5 to-transparent shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.12)]"
                      : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/60 hover:translate-x-0.5"
                  )}
                >
                  {({ isActive }) => (
                    <>
                      <span className={cn(
                        "absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r-full bg-gradient-to-b from-primary to-primary/60 transition-all duration-300",
                        isActive ? "opacity-100 shadow-[0_0_8px_hsl(var(--primary)/0.6)]" : "opacity-0 group-hover:opacity-40 h-3"
                      )} />
                      <span className={cn(
                        "flex h-7 w-7 items-center justify-center rounded-lg transition-all",
                        isActive
                          ? "bg-primary/15 text-primary"
                          : "text-muted-foreground group-hover:bg-muted/70 group-hover:text-foreground"
                      )}>
                        <item.icon className="h-4 w-4" />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </>
          )}
        </nav>


        <div className="mt-auto space-y-1 pt-4 border-t border-border">
          <Dialog>
            <DialogTrigger asChild>
              <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                <Download className="h-4 w-4" />
                Install App
              </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <div className="flex flex-col items-center gap-4 pt-2">
                  <div className="h-20 w-20 rounded-2xl gradient-primary flex items-center justify-center shadow-lg shadow-primary/30">
                    <Smartphone className="h-10 w-10 text-primary-foreground" />
                  </div>
                  <DialogTitle className="text-xl font-display">Install PeopleWing</DialogTitle>
                  <p className="text-sm text-muted-foreground text-center">
                    Add PeopleWing to your home screen for quick access and a native app experience.
                  </p>
                </div>
              </DialogHeader>

              <div className="space-y-4 mt-2">
                {[
                  { icon: Smartphone, title: "Works Offline", desc: "Access your data even without internet" },
                  { icon: Download, title: "Quick Launch", desc: "Open directly from your home screen" },
                  { icon: CheckCircle2, title: "Native Experience", desc: "Full-screen app without browser UI" },
                ].map((f) => (
                  <div key={f.title} className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <f.icon className="h-4 w-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{f.title}</p>
                      <p className="text-xs text-muted-foreground">{f.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <p className="text-sm font-semibold text-foreground mb-2">To install on Android:</p>
                  <div className="space-y-2">
                    {[
                      'Tap the ⋮ menu button',
                      'Tap "Install app" or "Add to Home Screen"',
                      'Tap "Install" to confirm',
                    ].map((step, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <span className="h-6 w-6 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                        <span className="text-sm text-muted-foreground">{step}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground mb-2">To install on iOS:</p>
                  <div className="space-y-2">
                    {[
                      'Tap the Share button in Safari',
                      'Scroll and tap "Add to Home Screen"',
                      'Tap "Add" to confirm',
                    ].map((step, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <span className="h-6 w-6 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                        <span className="text-sm text-muted-foreground">{step}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          <Button
            variant="destructive"
            onClick={signOut}
            className="flex w-full items-center gap-2 justify-start"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-3 z-30 mx-3 mt-3 flex items-center gap-1.5 sm:gap-2 md:gap-3 rounded-2xl border border-border/60 bg-background/70 backdrop-blur-xl shadow-lg shadow-black/5 px-3 sm:px-4 md:px-6 py-2.5 sm:py-3 md:py-3">
          <button
            className="md:hidden flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors -ml-1"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1" />


          <StretchBreak />
          <button
            onClick={() => navigate("/events")}
            aria-label="Open Events"
            className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <CalendarPlus className="h-[18px] w-[18px] sm:h-4 sm:w-4" />
          </button>
          <a
            href="https://clocking-management.vercel.app/#/dashboard"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open Clocking Management"
            title="Clocking Management"
            className="hidden md:flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <Clock className="h-4 w-4" />
          </a>
          <a
            href="https://spark-learning-hub-nine.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open Spark Learning Hub"
            title="Spark Learning Hub"
            className="hidden md:flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <Droplet className="h-4 w-4" />
          </a>
          <button
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            {theme === "dark" ? <Sun className="h-[18px] w-[18px] sm:h-4 sm:w-4" /> : <Moon className="h-[18px] w-[18px] sm:h-4 sm:w-4" />}
          </button>
          <NotificationBell />
          <button
            onClick={() => navigate("/profile")}
            aria-label="Open profile"
            className="relative flex items-center justify-center cursor-pointer hover:opacity-90 transition-opacity"
          >
            <EnergyAvatarRing mood={myMood} showBadge>
              <div className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full overflow-hidden",
                !moodMeta && "ring-2 ring-primary/30"
              )}>
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="h-full w-full flex items-center justify-center gradient-primary text-primary-foreground text-sm font-medium">
                    {(displayName || "U").charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
            </EnergyAvatarRing>
          </button>
        </header>


        <main className={cn("flex-1 p-4 md:p-6 overflow-auto", (location.pathname === "/dashboard" || location.pathname === "/hr") && "pb-24 md:pb-24")}>
          {children}
        </main>

        {(location.pathname === "/dashboard" || location.pathname === "/hr") && !mobileOpen && !mustPickMood && <WingmanFloatingButton />}

        {mustPickMood && (
          <EnergyPickerModal
            open
            onOpenChange={() => {}}
            onSelected={(m) => setMyMood(m)}
          />
        )}

      </div>
    </div>
  );
}
