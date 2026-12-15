import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Home, Save, MapPin, Trash2, Plus, Building2, Clock } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

interface Row {
  user_id: string;
  full_name: string;
  email: string;
  allowance_id: string;
  days_allowed: number;
  actual_used: number;
  used_override: number | null;
  used_override_at: string | null;
  used_after_override: number;
}

interface Profile { id: string; full_name: string; email: string; }

export default function WFHManagement() {
  const { user } = useAuth();
  const { toast } = useToast();
  const year = new Date().getFullYear();

  const [rows, setRows] = useState<Row[]>([]);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [usedEdits, setUsedEdits] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [todayWfh, setTodayWfh] = useState<{ id: string; user_id: string; full_name: string; email: string; clock_in: string; distance_meters: number | null }[]>([]);
  const [fixingId, setFixingId] = useState<string | null>(null);

  // Assign new
  const [newUserId, setNewUserId] = useState("");
  const [newDays, setNewDays] = useState("12");
  const [assigning, setAssigning] = useState(false);

  // Geofence
  const [cfgId, setCfgId] = useState<string | null>(null);
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [radius, setRadius] = useState("");
  const [savingCfg, setSavingCfg] = useState(false);
  const [locating, setLocating] = useState(false);

  const load = async () => {
    setLoading(true);
    const yearStart = `${year}-01-01T00:00:00Z`;
    const yearEnd = `${year}-12-31T23:59:59Z`;
    const todayStart = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
    const todayEnd = new Date(new Date().setHours(23, 59, 59, 999)).toISOString();

    const [profilesRes, allowRes, attRes, cfgRes, todayWfhRes] = await Promise.all([
      supabase.from("profiles").select("id, full_name, email").eq("is_active", true).order("full_name"),
      (supabase as any).from("wfh_allowances").select("*").eq("year", year),
      supabase.from("attendance").select("user_id, is_wfh, clock_in").eq("is_wfh", true)
        .gte("clock_in", yearStart).lte("clock_in", yearEnd),
      supabase.from("work_time_config").select("*").limit(1).maybeSingle(),
      supabase.from("attendance").select("id, user_id, clock_in, distance_meters").eq("is_wfh", true)
        .gte("clock_in", todayStart).lte("clock_in", todayEnd).order("clock_in"),
    ]);

    const profiles: Profile[] = (profilesRes.data || []) as any;
    setAllProfiles(profiles);
    const pMap = new Map(profiles.map((p) => [p.id, p]));

    const usedMap: Record<string, number> = {};
    const attByUser: Record<string, string[]> = {};
    (attRes.data || []).forEach((a: any) => {
      usedMap[a.user_id] = (usedMap[a.user_id] || 0) + 1;
      (attByUser[a.user_id] ||= []).push(a.clock_in);
    });

    const built: Row[] = (allowRes.data || [])
      .map((a: any) => {
        const p = pMap.get(a.user_id);
        if (!p) return null;
        const overrideAt = a.used_override_at as string | null;
        const afterCount = overrideAt
          ? (attByUser[a.user_id] || []).filter((t) => new Date(t) > new Date(overrideAt)).length
          : 0;
        return {
          user_id: a.user_id,
          full_name: p.full_name || p.email,
          email: p.email,
          allowance_id: a.id,
          days_allowed: a.days_allowed ?? 0,
          actual_used: usedMap[a.user_id] || 0,
          used_override: a.used_override ?? null,
          used_override_at: overrideAt,
          used_after_override: afterCount,
        } as Row;
      })
      .filter(Boolean) as Row[];
    built.sort((a, b) => a.full_name.localeCompare(b.full_name));
    setRows(built);

    const cfg: any = (cfgRes as any).data;
    if (cfg) {
      setCfgId(cfg.id);
      setLat(String(cfg.office_lat ?? ""));
      setLng(String(cfg.office_lng ?? ""));
      setRadius(String(cfg.office_radius_meters ?? 100));
    }

    const tw = ((todayWfhRes.data as any[]) || []).map((a) => {
      const p = pMap.get(a.user_id);
      return {
        id: a.id,
        user_id: a.user_id,
        full_name: p?.full_name || p?.email || "Unknown",
        email: p?.email || "",
        clock_in: a.clock_in,
        distance_meters: a.distance_meters,
      };
    });
    setTodayWfh(tw);

    setLoading(false);
  };

  const markAsOffice = async (id: string, name: string) => {
    setFixingId(id);
    const { error } = await supabase.from("attendance").update({ is_wfh: false } as any).eq("id", id);
    setFixingId(null);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Updated", description: `${name}'s clock-in is now marked as Office.` });
    load();
  };

  useEffect(() => { load(); }, []);

  const unassigned = useMemo(() => {
    const taken = new Set(rows.map((r) => r.user_id));
    return allProfiles.filter((p) => !taken.has(p.id));
  }, [allProfiles, rows]);

  const save = async (row: Row) => {
    const raw = edits[row.user_id];
    const days = parseInt(raw ?? String(row.days_allowed), 10);
    if (isNaN(days) || days < 0) {
      toast({ title: "Invalid value", description: "Enter a non-negative number.", variant: "destructive" });
      return;
    }
    const usedRaw = usedEdits[row.user_id];
    let used_override: number | null = row.used_override;
    let used_override_at: string | null = row.used_override_at;
    let overrideChanged = false;
    if (usedRaw !== undefined) {
      if (usedRaw === "") {
        used_override = null;
        used_override_at = null;
        overrideChanged = row.used_override !== null;
      } else {
        const n = parseInt(usedRaw, 10);
        if (isNaN(n) || n < 0) {
          toast({ title: "Invalid used", description: "Enter a non-negative number or leave blank.", variant: "destructive" });
          return;
        }
        overrideChanged = n !== row.used_override;
        used_override = n;
        if (overrideChanged) used_override_at = new Date().toISOString();
      }
    }
    setSavingId(row.user_id);
    const { error } = await (supabase as any)
      .from("wfh_allowances")
      .update({ days_allowed: days, used_override, used_override_at })
      .eq("id", row.allowance_id);
    setSavingId(null);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Saved", description: `${row.full_name} updated.` });
    setEdits((e) => { const c = { ...e }; delete c[row.user_id]; return c; });
    setUsedEdits((e) => { const c = { ...e }; delete c[row.user_id]; return c; });
    load();
  };

  const remove = async (row: Row) => {
    if (!confirm(`Remove WFH allowance for ${row.full_name}?`)) return;
    const { error } = await (supabase as any)
      .from("wfh_allowances").delete().eq("id", row.allowance_id);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Removed", description: `${row.full_name} no longer has WFH access.` });
    load();
  };

  const assign = async () => {
    if (!newUserId) { toast({ title: "Pick a user", variant: "destructive" }); return; }
    const days = parseInt(newDays, 10);
    if (isNaN(days) || days < 0) {
      toast({ title: "Invalid days", description: "Enter a non-negative number.", variant: "destructive" });
      return;
    }
    setAssigning(true);
    const { error } = await (supabase as any)
      .from("wfh_allowances")
      .upsert({ user_id: newUserId, year, days_allowed: days, created_by: user!.id }, { onConflict: "user_id,year" });
    setAssigning(false);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Assigned", description: `${days} WFH days for ${year}` });
    setNewUserId(""); setNewDays("12");
    load();
  };

  const useMyLocation = async () => {
    if (!navigator.geolocation) {
      toast({ title: "Not supported", description: "Geolocation is not available.", variant: "destructive" });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(String(pos.coords.latitude));
        setLng(String(pos.coords.longitude));
        setLocating(false);
        toast({ title: "Location captured", description: "Review and save." });
      },
      (err) => { setLocating(false); toast({ title: "Failed", description: err.message, variant: "destructive" }); },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const saveGeofence = async () => {
    const latN = parseFloat(lat), lngN = parseFloat(lng), radN = parseInt(radius, 10);
    if (isNaN(latN) || isNaN(lngN) || isNaN(radN) || radN <= 0) {
      toast({ title: "Invalid values", description: "Enter valid coordinates and radius.", variant: "destructive" });
      return;
    }
    setSavingCfg(true);
    const payload: any = {
      office_lat: latN, office_lng: lngN, office_radius_meters: radN,
      updated_by: user!.id, updated_at: new Date().toISOString(),
    };
    const q = cfgId
      ? (supabase as any).from("work_time_config").update(payload).eq("id", cfgId)
      : (supabase as any).from("work_time_config").insert(payload);
    const { error } = await q;
    setSavingCfg(false);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Geofence updated" });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
          <Home className="h-6 w-6 text-primary" /> Work From Home
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Only users assigned here can clock in as WFH. The geofence is checked at clock-in for these users only.
        </p>
      </div>

      {/* Geofence */}
      <div className="glow-card rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-primary" />
          <h2 className="text-base font-display font-semibold">Office Geofence</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <Label className="text-xs">Latitude</Label>
            <Input value={lat} onChange={(e) => setLat(e.target.value)} placeholder="28.4234" />
          </div>
          <div>
            <Label className="text-xs">Longitude</Label>
            <Input value={lng} onChange={(e) => setLng(e.target.value)} placeholder="77.0866" />
          </div>
          <div>
            <Label className="text-xs">Radius (meters)</Label>
            <Input type="number" min={1} value={radius} onChange={(e) => setRadius(e.target.value)} placeholder="100" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={useMyLocation} disabled={locating}>
            <MapPin className="h-4 w-4 mr-1" /> {locating ? "Locating..." : "Use my current location"}
          </Button>
          <Button size="sm" onClick={saveGeofence} disabled={savingCfg}>
            <Save className="h-4 w-4 mr-1" /> {savingCfg ? "Saving..." : "Save geofence"}
          </Button>
        </div>
      </div>

      {/* Today's WFH clock-ins (review & correct) */}
      <div className="glow-card rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            <h2 className="text-base font-display font-semibold">
              Today's WFH clock-ins ({todayWfh.length})
            </h2>
          </div>
        </div>
        {todayWfh.length === 0 ? (
          <p className="text-sm text-muted-foreground">No one is marked as WFH today.</p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              Users were flagged WFH because their location was outside the geofence radius at clock-in.
              If they were actually in the office, mark as Office to refund the WFH day.
            </p>
            <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
              {todayWfh.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="flex-1 min-w-[180px]">
                    <p className="text-sm font-medium text-foreground">{t.full_name}</p>
                    <p className="text-xs text-muted-foreground">{t.email}</p>
                  </div>
                  <div className="text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(t.clock_in).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </div>
                  <div className="text-xs whitespace-nowrap">
                    <span className="text-muted-foreground">Distance: </span>
                    <span className="font-semibold text-foreground">
                      {t.distance_meters != null ? `${t.distance_meters} m` : "—"}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={fixingId === t.id}
                    onClick={() => markAsOffice(t.id, t.full_name)}
                  >
                    <Building2 className="h-3.5 w-3.5 mr-1" />
                    {fixingId === t.id ? "Saving..." : "Mark as Office"}
                  </Button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>


      {/* Assign new user */}
      <div className="glow-card rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Plus className="h-5 w-5 text-primary" />
          <h2 className="text-base font-display font-semibold">Assign WFH to a user</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_auto] gap-3 items-end">
          <div>
            <Label className="text-xs">User</Label>
            <Select value={newUserId} onValueChange={setNewUserId}>
              <SelectTrigger><SelectValue placeholder={unassigned.length ? "Select a user" : "All users assigned"} /></SelectTrigger>
              <SelectContent>
                {unassigned.map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Days for {year}</Label>
            <Input type="number" min={0} value={newDays} onChange={(e) => setNewDays(e.target.value)} />
          </div>
          <Button onClick={assign} disabled={assigning || !newUserId}>
            <Plus className="h-4 w-4 mr-1" /> Assign
          </Button>
        </div>
      </div>

      {/* Assigned users */}
      <div className="glow-card rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-border bg-muted/30">
          <h2 className="text-base font-display font-semibold">Assigned users ({rows.length})</h2>
        </div>
        <div className="hidden md:grid grid-cols-12 gap-3 px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border bg-muted/20">
          <div className="col-span-4">Employee</div>
          <div className="col-span-2 text-center">Allowed</div>
          <div className="col-span-2 text-center">Used</div>
          <div className="col-span-2 text-center">Balance</div>
          <div className="col-span-2 text-right">Actions</div>
        </div>

        {loading ? (
          <div className="p-4 space-y-3">
            {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No users assigned yet. Use the form above to add one.</p>
        ) : (
          <div className="divide-y divide-border">
            {rows.map((r) => {
              const used = r.used_override != null ? r.used_override + r.used_after_override : r.actual_used;
              const balance = r.days_allowed - used;
              const balanceColor = balance < 0 ? "text-destructive" : balance === 0 ? "text-warning" : "text-success";
              const isOverridden = r.used_override !== null;
              return (
                <div key={r.user_id} className="grid grid-cols-1 md:grid-cols-12 gap-3 px-4 md:px-5 py-3 items-center">
                  <div className="md:col-span-4">
                    <p className="text-sm font-medium text-foreground">{r.full_name}</p>
                    <p className="text-xs text-muted-foreground">{r.email}</p>
                  </div>
                  <div className="md:col-span-2 flex md:justify-center items-center gap-2">
                    <span className="md:hidden text-xs text-muted-foreground">Allowed:</span>
                    <Input
                      type="number"
                      min={0}
                      defaultValue={r.days_allowed}
                      onChange={(e) => setEdits((s) => ({ ...s, [r.user_id]: e.target.value }))}
                      className="h-9 w-20 text-center"
                    />
                  </div>
                  <div className="md:col-span-2 flex md:justify-center items-center gap-2">
                    <span className="md:hidden text-xs text-muted-foreground">Used:</span>
                    <Input
                      type="number"
                      min={0}
                      defaultValue={isOverridden ? String(r.used_override) : ""}
                      placeholder={String(r.actual_used)}
                      title={isOverridden ? `Manual override (actual clock-ins: ${r.actual_used}). Clear to use auto count.` : `Auto from attendance: ${r.actual_used}. Type a number to override.`}
                      onChange={(e) => setUsedEdits((s) => ({ ...s, [r.user_id]: e.target.value }))}
                      className={`h-9 w-20 text-center ${isOverridden ? "border-primary/60" : ""}`}
                    />
                  </div>
                  <div className={`md:col-span-2 text-center text-sm font-semibold ${balanceColor}`}>
                    <span className="md:hidden text-xs text-muted-foreground font-normal mr-1">Balance:</span>{balance}
                  </div>
                  <div className="md:col-span-2 flex md:justify-end gap-2">
                    <Button size="sm" variant="outline" disabled={savingId === r.user_id} onClick={() => save(r)}>
                      <Save className="h-3.5 w-3.5 mr-1" /> Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(r)}>
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
