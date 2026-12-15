import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { ArrowRight, Lock, Sparkles } from "lucide-react";
import Logo from "@/components/Logo";

const ResetPassword = () => {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(true);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    // Check for recovery type in URL hash
    const hash = window.location.hash;
    if (!hash.includes("type=recovery")) {
      toast({
        title: "Invalid link",
        description: "This password reset link is invalid or has expired.",
        variant: "destructive",
      });
      navigate("/auth");
      return;
    }
    setValidating(false);
  }, [navigate, toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password.length < 6) {
      toast({
        title: "Password too short",
        description: "Password must be at least 6 characters.",
        variant: "destructive",
      });
      return;
    }

    if (password !== confirmPassword) {
      toast({
        title: "Passwords don't match",
        description: "Please make sure both passwords match.",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      toast({
        title: "Password updated!",
        description: "Your password has been reset successfully.",
      });
      navigate("/auth");
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  if (validating) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex relative overflow-hidden bg-background">
      {/* Animated background blurs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-primary/10 blur-[100px] animate-pulse" />
        <div className="absolute top-1/2 -right-32 w-80 h-80 rounded-full bg-secondary/10 blur-[100px] animate-pulse" style={{ animationDelay: '1s' }} />
        <div className="absolute -bottom-20 left-1/3 w-72 h-72 rounded-full bg-accent/[0.08] blur-[80px] animate-pulse" style={{ animationDelay: '2s' }} />
      </div>

      {/* Left - Hero (hidden on mobile) */}
      <div className="hidden lg:flex flex-col justify-between flex-1 p-12 relative z-10">
        <div>
          <div className="mb-2">
            <Logo size={48} textClassName="text-2xl" />
          </div>
          <p className="text-muted-foreground text-sm mt-1">Modern HR platform for people-first teams</p>
        </div>

        <div className="space-y-6 max-w-md">
          <div>
            <h1 className="text-4xl font-display font-bold leading-tight text-foreground">
              Reset your<br />
              <span className="bg-gradient-to-r from-primary via-accent to-secondary bg-clip-text text-transparent">
                password.
              </span>
            </h1>
            <p className="text-muted-foreground mt-4 leading-relaxed">
              Enter your new password below to regain access to your account.
            </p>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">Secure · Fast · Built for modern teams</p>
      </div>

      {/* Right - Reset Form */}
      <div className="flex-1 flex items-center justify-center p-6 relative z-10">
        <div className="w-full max-w-md">
          <div className="liquid-glass rounded-2xl p-8 space-y-8">
            {/* Mobile logo */}
            <div className="lg:hidden flex justify-center">
              <Logo size={44} textClassName="text-xl" />
            </div>

            <div className="text-center space-y-2">
              <div className="flex items-center justify-center gap-2 mb-3">
                <Lock className="h-5 w-5 text-primary" />
              </div>
              <h1 className="text-2xl font-display font-bold text-foreground">
                Set new password
              </h1>
              <p className="text-sm text-muted-foreground">
                Enter a new password for your account
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <label htmlFor="password" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  New Password
                </label>
                <input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="flex w-full rounded-md border bg-background px-3 py-2 text-sm h-11 glass border-border/50 focus:border-primary/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background placeholder:text-muted-foreground"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="confirmPassword" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Confirm Password
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  className="flex w-full rounded-md border bg-background px-3 py-2 text-sm h-11 glass border-border/50 focus:border-primary/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background placeholder:text-muted-foreground"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center w-full gradient-primary text-primary-foreground font-semibold h-12 text-sm gap-2 shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all duration-300 rounded-md disabled:pointer-events-none disabled:opacity-50"
              >
                {loading ? (
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                ) : (
                  <>
                    Reset Password
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
