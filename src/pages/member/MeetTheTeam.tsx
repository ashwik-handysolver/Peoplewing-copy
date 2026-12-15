import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Cake, Search, Users } from "lucide-react";
import { format, parse } from "date-fns";

interface TeamMember {
  id: string;
  full_name: string;
  designation: string | null;
  avatar_url: string | null;
  date_of_birth: string | null;
  bio: string | null;
}

const GRADIENTS = [
  "from-purple-500/30 via-pink-500/20 to-orange-500/30",
  "from-blue-500/30 via-cyan-500/20 to-teal-500/30",
  "from-emerald-500/30 via-lime-500/20 to-yellow-500/30",
  "from-rose-500/30 via-fuchsia-500/20 to-violet-500/30",
  "from-amber-500/30 via-orange-500/20 to-red-500/30",
  "from-indigo-500/30 via-sky-500/20 to-cyan-500/30",
];

export default function MeetTheTeam() {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    supabase
      .from("profiles")
      .select("id, full_name, designation, avatar_url, date_of_birth, bio, is_active")
      .eq("is_active", true)
      .order("full_name")
      .then(({ data }) => {
        setMembers((data as any) || []);
        setLoading(false);
      });
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.full_name?.toLowerCase().includes(q) ||
        m.designation?.toLowerCase().includes(q) ||
        m.bio?.toLowerCase().includes(q)
    );
  }, [members, query]);

  const today = new Date();
  const isBirthdayToday = (dob: string | null) => {
    if (!dob) return false;
    const d = new Date(dob);
    return d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
  };

  const formatBirthday = (dob: string | null) => {
    if (!dob) return null;
    try {
      return format(parse(dob, "yyyy-MM-dd", new Date()), "d MMM");
    } catch {
      return null;
    }
  };

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-primary/15 via-background to-background p-6 md:p-8">
        <div className="absolute -top-12 -right-12 h-48 w-48 rounded-full bg-primary/20 blur-3xl" />
        <div className="absolute -bottom-12 -left-12 h-48 w-48 rounded-full bg-purple-500/10 blur-3xl" />
        <div className="relative">
          <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 text-primary px-3 py-1 text-xs font-medium mb-3">
            <Users className="h-3.5 w-3.5" /> The People Behind the Magic
          </div>
          <h1 className="text-2xl md:text-3xl font-display font-bold text-foreground">Meet The Team</h1>
          <p className="text-sm text-muted-foreground mt-1.5 max-w-xl">
            Get to know the faces, stories, and personalities that make our team one of a kind.
          </p>
          <div className="relative max-w-md mt-5">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, role, or bio..."
              className="pl-9 bg-background/60 backdrop-blur"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading team...</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">No team members found.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
          {filtered.map((m, idx) => {
            const initials = (m.full_name || "U").charAt(0).toUpperCase();
            const gradient = GRADIENTS[idx % GRADIENTS.length];
            const birthdayToday = isBirthdayToday(m.date_of_birth);
            const bday = formatBirthday(m.date_of_birth);
            return (
              <Card
                key={m.id}
                className="group relative overflow-hidden border-border/60 hover:border-primary/40 transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/10"
              >
                <div className={`absolute inset-0 bg-gradient-to-br ${gradient} opacity-40 group-hover:opacity-60 transition-opacity`} />
                <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-foreground/5 to-transparent" />
                <CardContent className="relative pt-8 pb-5 px-5 flex flex-col items-center text-center">
                  <div className="relative">
                    <div className="absolute -inset-1 rounded-full bg-gradient-to-tr from-primary via-purple-500 to-pink-500 opacity-70 blur-sm group-hover:opacity-100 transition-opacity" />
                    <Avatar className="relative h-24 w-24 ring-4 ring-background">
                      <AvatarImage src={m.avatar_url || undefined} alt={m.full_name} />
                      <AvatarFallback className="text-2xl bg-primary/20 text-primary font-semibold">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    {birthdayToday && (
                      <span className="absolute -top-1 -right-1 inline-flex items-center gap-1 rounded-full bg-pink-500 text-white text-[10px] font-bold px-2 py-1 shadow-lg animate-pulse">
                        <Cake className="h-3 w-3" /> Today!
                      </span>
                    )}
                  </div>

                  <h3 className="mt-4 font-display font-semibold text-foreground text-lg leading-tight">
                    {m.full_name}
                  </h3>
                  <p className="text-xs text-primary/90 font-medium mt-0.5">
                    {m.designation || "Team Member"}
                  </p>

                  {bday && (
                    <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground bg-background/60 backdrop-blur px-2.5 py-1 rounded-full border border-border/50">
                      <Cake className="h-3 w-3" /> {bday}
                    </div>
                  )}

                  <p className="mt-3 text-sm text-muted-foreground leading-relaxed min-h-[60px] line-clamp-4">
                    {m.bio?.trim() || <span className="italic opacity-60">No bio yet — a mystery in the making.</span>}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
