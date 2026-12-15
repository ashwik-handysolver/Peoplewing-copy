import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, Navigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { ArrowRight, KeyRound } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import DemoAccounts from "@/components/DemoAccounts";

const ROTATING_WORDS = ["take flight", "find rhythm", "grow together", "stay in sync"];

const Auth = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [wordIdx, setWordIdx] = useState(0);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    const t = setInterval(() => setWordIdx((i) => (i + 1) % ROTATING_WORDS.length), 2600);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (sessionStorage.getItem("peoplewing-deactivated")) {
      sessionStorage.removeItem("peoplewing-deactivated");
      toast({ title: "Account deactivated", description: "Your account has been deactivated. Please contact your HR admin.", variant: "destructive" });
    }
  }, [toast]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (user) return <Navigate to="/dashboard" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isForgotPassword) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast({ title: "Reset email sent!", description: "Check your inbox for the password reset link." });
        setIsForgotPassword(false);
      } else if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const { data: profile } = await supabase
          .from("profiles")
          .select("is_active")
          .eq("email", email.toLowerCase().trim())
          .maybeSingle();
        if (profile && profile.is_active === false) {
          await supabase.auth.signOut();
          throw new Error("Your account has been deactivated. Please contact your HR admin.");
        }
        navigate("/dashboard");
      } else {
        const { data: authorized } = await supabase.rpc("is_email_authorized" as any, {
          _email: email.toLowerCase().trim(),
        });
        if (!authorized) {
          throw new Error("This email is not authorized to sign up. Please contact your HR admin.");
        }
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName }, emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        toast({ title: "Account created!", description: "Check your email to verify your account." });
      }
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background text-foreground overflow-hidden relative">
      {/* Grain overlay */}
      <svg className="pointer-events-none fixed inset-0 w-full h-full opacity-[0.035] mix-blend-multiply" aria-hidden>
        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.9 0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#grain)" />
      </svg>

      {/* LEFT — editorial canvas */}
      <div className="relative flex-1 flex flex-col justify-between p-8 lg:p-14 overflow-hidden border-b lg:border-b-0 lg:border-r border-border/60">
        {/* Drifting soft shapes */}
        <div className="absolute -top-20 -left-20 w-80 h-80 rounded-full bg-primary/10 blur-3xl animate-drift" />
        <div className="absolute bottom-10 -right-20 w-72 h-72 rounded-full bg-secondary/10 blur-3xl animate-drift-slow" />

        <div className="relative z-10">
          <Logo size={42} textClassName="text-xl" />
        </div>

        {/* Hero */}
        <div className="relative z-10 max-w-xl my-10 lg:my-0">
          <p className="text-xs uppercase tracking-[0.35em] text-muted-foreground mb-6">
            <span className="inline-block w-8 h-px bg-foreground/40 align-middle mr-3" />
            Est. for people-first teams
          </p>
          <h1 className="font-display font-extrabold leading-[0.95] text-foreground text-5xl lg:text-7xl">
            Where teams
            <br />
            <span className="relative inline-block">
              <span
                key={wordIdx}
                className="italic font-normal text-primary inline-block animate-word"
                style={{ fontFamily: "'Instrument Serif', serif" }}
              >
                {ROTATING_WORDS[wordIdx]}
              </span>
              <svg
                viewBox="0 0 300 14"
                className="absolute -bottom-2 left-0 w-full h-3 text-primary/60"
                fill="none"
                preserveAspectRatio="none"
              >
                <path
                  d="M2 8 Q 75 1 150 7 T 298 6"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="underline-draw"
                />
              </svg>
            </span>
            <span className="text-foreground/90">.</span>
          </h1>
          <p className="mt-8 text-base lg:text-lg text-muted-foreground max-w-md leading-relaxed">
            PeopleWing is the quiet operating system for modern HR: attendance, leave, payroll, and the small daily rituals that hold a team together.
          </p>

          {/* Animated paper-plane orbit */}
          <div className="relative mt-12 h-44 lg:h-56 w-full max-w-lg">
            <svg viewBox="0 0 520 220" className="w-full h-full" fill="none">
              <defs>
                <linearGradient id="trail" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0" />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0.7" />
                </linearGradient>
              </defs>

              {/* Dotted hand-drawn path */}
              <path
                id="flightPath"
                d="M20,180 C90,40 220,40 270,120 S 460,200 500,40"
                stroke="hsl(var(--foreground) / 0.25)"
                strokeWidth="1.5"
                strokeDasharray="2 6"
                strokeLinecap="round"
                className="path-draw"
              />

              {/* Floating "people" dots */}
              {[
                { cx: 70, cy: 150, r: 5, d: "0s" },
                { cx: 160, cy: 70, r: 4, d: "0.4s" },
                { cx: 250, cy: 110, r: 6, d: "0.8s" },
                { cx: 340, cy: 150, r: 4, d: "1.2s" },
                { cx: 430, cy: 90, r: 5, d: "1.6s" },
              ].map((p, i) => (
                <circle
                  key={i}
                  cx={p.cx}
                  cy={p.cy}
                  r={p.r}
                  fill="hsl(var(--secondary))"
                  className="animate-float-dot"
                  style={{ animationDelay: p.d, transformOrigin: `${p.cx}px ${p.cy}px` }}
                />
              ))}

              {/* Paper plane following path */}
              <g className="plane-fly">
                <g transform="translate(-12,-10)">
                  <path
                    d="M0 10 L24 0 L18 10 L24 20 Z"
                    fill="hsl(var(--primary))"
                  />
                  <path d="M0 10 L18 10" stroke="hsl(var(--background))" strokeWidth="1" />
                </g>
              </g>
            </svg>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-6 text-xs text-muted-foreground">
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
            All systems calm
          </span>
          <span>·</span>
          <span>v2.6 — Spring edition</span>
        </div>
      </div>

      {/* RIGHT — form */}
      <div className="relative flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex justify-center mb-8">
            <Logo size={40} textClassName="text-lg" />
          </div>

          <div className="space-y-1 mb-8">
            <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-3">
              {isForgotPassword ? "Recovery" : isLogin ? "Sign in" : "New account"}
            </p>
            <h2 className="text-3xl lg:text-4xl font-display font-bold text-foreground">
              {isForgotPassword ? "Forgot it happens." : isLogin ? "Welcome back." : "Glad you're here."}
            </h2>
            <p className="text-sm text-muted-foreground pt-2">
              {isForgotPassword
                ? "We'll send a reset link to your inbox."
                : isLogin
                  ? "Sign in to pick up where you left off."
                  : "Create your account in under a minute."}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {!isLogin && !isForgotPassword && (
              <Field
                label="Full name"
                id="fullName"
                type="text"
                placeholder="Ada Lovelace"
                value={fullName}
                onChange={setFullName}
                required
              />
            )}

            <Field
              label="Email"
              id="email"
              type="email"
              placeholder="you@company.com"
              value={email}
              onChange={setEmail}
              required
            />

            {isLogin && !isForgotPassword && (
              <Field
                label="Password"
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={setPassword}
                required
                minLength={6}
                rightLabel={
                  <button
                    type="button"
                    onClick={() => setIsForgotPassword(true)}
                    className="text-[11px] uppercase tracking-wider text-primary hover:underline underline-offset-4"
                  >
                    Forgot?
                  </button>
                }
              />
            )}

            <Button
              type="submit"
              disabled={loading}
              size="lg"
              className="w-full h-12"
            >
              {loading ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
              ) : (
                <>
                  {isForgotPassword ? "Send reset link" : isLogin ? "Sign in" : "Create account"}
                  {!isForgotPassword && (
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  )}
                  {isForgotPassword && <KeyRound className="h-4 w-4" />}
                </>
              )}
            </Button>
          </form>

          <div className="mt-8 pt-6 border-t border-border/60 text-center">
            {isForgotPassword ? (
              <button
                onClick={() => setIsForgotPassword(false)}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                ← Back to sign in
              </button>
            ) : (
              <DemoAccounts
                onPick={(e, p) => {
                  setIsLogin(true);
                  setEmail(e);
                  setPassword(p);
                }}
              />
            )}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes drift {
          0%,100% { transform: translate(0,0) scale(1); }
          50% { transform: translate(40px,-30px) scale(1.08); }
        }
        @keyframes drift-slow {
          0%,100% { transform: translate(0,0) scale(1); }
          50% { transform: translate(-30px,20px) scale(1.05); }
        }
        .animate-drift { animation: drift 14s ease-in-out infinite; }
        .animate-drift-slow { animation: drift-slow 20s ease-in-out infinite; }

        @keyframes float-dot {
          0%,100% { transform: translateY(0); opacity: .85; }
          50% { transform: translateY(-10px); opacity: 1; }
        }
        .animate-float-dot {
          transform-box: fill-box;
          animation: float-dot 3.6s ease-in-out infinite;
        }

        .path-draw {
          stroke-dasharray: 4 8;
          animation: dashflow 6s linear infinite;
        }
        @keyframes dashflow {
          to { stroke-dashoffset: -120; }
        }

        .underline-draw {
          stroke-dasharray: 320;
          stroke-dashoffset: 320;
          animation: underline 1.4s ease-out 0.4s forwards;
        }
        @keyframes underline {
          to { stroke-dashoffset: 0; }
        }

        .plane-fly {
          offset-path: path("M20,180 C90,40 220,40 270,120 S 460,200 500,40");
          offset-rotate: auto;
          animation: planeFly 9s cubic-bezier(.65,.05,.36,1) infinite;
        }
        @keyframes planeFly {
          0% { offset-distance: 0%; opacity: 0; }
          8% { opacity: 1; }
          92% { opacity: 1; }
          100% { offset-distance: 100%; opacity: 0; }
        }

        @keyframes word {
          0% { opacity: 0; transform: translateY(12px) rotate(-2deg); }
          100% { opacity: 1; transform: translateY(0) rotate(0); }
        }
        .animate-word {
          animation: word .6s cubic-bezier(.2,.7,.2,1) both;
        }
      `}</style>
    </div>
  );
};

function Field({
  label,
  id,
  type,
  placeholder,
  value,
  onChange,
  required,
  minLength,
  rightLabel,
}: {
  label: string;
  id: string;
  type: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  minLength?: number;
  rightLabel?: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
          {label}
        </label>
        {rightLabel}
      </div>
      <input
        id={id}
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        minLength={minLength}
        className="w-full bg-transparent border-0 border-b border-border focus:border-foreground transition-colors h-11 px-0 text-base text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-0"
      />
    </div>
  );
}

export default Auth;
