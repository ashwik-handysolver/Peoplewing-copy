import { useAuth } from "@/contexts/AuthContext";
import { leaveTypeLabel } from "@/lib/leaveLabel";
import { Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Clock, Calendar, Users, BarChart3, Settings, LogOut, Bell, Search, ChevronRight } from "lucide-react";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import Logo from "@/components/Logo";

const Dashboard = () => {
  const { user, signOut } = useAuth();
  const { toast } = useToast();
  const [profile, setProfile] = useState<any>(null);
  const [isClockedIn, setIsClockedIn] = useState(false);
  const [currentAttendance, setCurrentAttendance] = useState<any>(null);
  const [clockInTime, setClockInTime] = useState<string>("");
  const [activeTab, setActiveTab] = useState("overview");
  const [leaveRequests, setLeaveRequests] = useState<any[]>([]);
  const [attendanceHistory, setAttendanceHistory] = useState<any[]>([]);

  useEffect(() => {
    if (user) {
      fetchProfile();
      fetchTodayAttendance();
      fetchLeaveRequests();
      fetchAttendanceHistory();
    }
  }, [user]);

  const fetchProfile = async () => {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user!.id)
      .single();
    setProfile(data);
  };

  const fetchTodayAttendance = async () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const { data } = await supabase
      .from("attendance")
      .select("*")
      .eq("user_id", user!.id)
      .gte("clock_in", today.toISOString())
      .is("clock_out", null)
      .maybeSingle();
    
    if (data) {
      setIsClockedIn(true);
      setCurrentAttendance(data);
      setClockInTime(format(new Date(data.clock_in), "hh:mm a"));
    }
  };

  const fetchLeaveRequests = async () => {
    const { data } = await supabase
      .from("leave_requests")
      .select("*")
      .eq("user_id", user!.id)
      .order("created_at", { ascending: false })
      .limit(5);
    setLeaveRequests(data || []);
  };

  const fetchAttendanceHistory = async () => {
    const { data } = await supabase
      .from("attendance")
      .select("*")
      .eq("user_id", user!.id)
      .order("clock_in", { ascending: false })
      .limit(7);
    setAttendanceHistory(data || []);
  };

  const handleClockIn = async () => {
    const { data, error } = await supabase
      .from("attendance")
      .insert({ user_id: user!.id, clock_in: new Date().toISOString() })
      .select()
      .single();
    
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }
    setIsClockedIn(true);
    setCurrentAttendance(data);
    setClockInTime(format(new Date(), "hh:mm a"));
    toast({ title: "Clocked In!", description: `You clocked in at ${format(new Date(), "hh:mm a")}` });
  };

  const handleClockOut = async () => {
    if (!currentAttendance) return;
    const { error } = await supabase
      .from("attendance")
      .update({ clock_out: new Date().toISOString() })
      .eq("id", currentAttendance.id);
    
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }
    setIsClockedIn(false);
    setCurrentAttendance(null);
    toast({ title: "Clocked Out!", description: `You clocked out at ${format(new Date(), "hh:mm a")}` });
    fetchAttendanceHistory();
  };

  const sidebarItems = [
    { id: "overview", icon: BarChart3, label: "Overview" },
    { id: "attendance", icon: Clock, label: "Attendance" },
    { id: "leaves", icon: Calendar, label: "Leaves" },
    { id: "team", icon: Users, label: "Team" },
    { id: "settings", icon: Settings, label: "Settings" },
  ];

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar */}
      <aside className="hidden md:flex w-64 flex-col border-r border-border bg-sidebar p-4">
        <div className="mb-8">
          <Logo size={40} tagline="Dashboard" textClassName="text-base" />
        </div>

        <nav className="flex-1 space-y-1">
          {sidebarItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                activeTab === item.id
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </button>
          ))}
        </nav>

        <Button
          variant="destructive"
          onClick={signOut}
          className="mt-auto flex items-center gap-2"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h1 className="text-xl font-bold text-foreground">
              {activeTab === "overview" ? "Dashboard" : sidebarItems.find(i => i.id === activeTab)?.label}
            </h1>
            <p className="text-sm text-muted-foreground">
              Welcome back, {profile?.full_name || user?.email}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="text-muted-foreground">
              <Search className="h-5 w-5" />
            </Button>
            <Button variant="ghost" size="icon" className="text-muted-foreground">
              <Bell className="h-5 w-5" />
            </Button>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
              {(profile?.full_name || user?.email || "U").charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 p-6 overflow-auto">
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Quick Stats */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  title="Status"
                  value={isClockedIn ? "Clocked In" : "Clocked Out"}
                  subtitle={isClockedIn ? `Since ${clockInTime}` : "Not clocked in today"}
                  icon={Clock}
                  accent={isClockedIn}
                />
                <StatCard
                  title="Today's Date"
                  value={format(new Date(), "MMM dd")}
                  subtitle={format(new Date(), "EEEE, yyyy")}
                  icon={Calendar}
                />
                <StatCard
                  title="Leave Balance"
                  value={`${20 - leaveRequests.filter(l => l.status === 'approved').length}`}
                  subtitle="Days remaining"
                  icon={Calendar}
                />
                <StatCard
                  title="Pending Requests"
                  value={`${leaveRequests.filter(l => l.status === 'pending').length}`}
                  subtitle="Leave requests"
                  icon={BarChart3}
                />
              </div>

              {/* Clock In/Out */}
              <div className="glow-card rounded-xl p-6">
                <h3 className="text-lg font-semibold text-foreground mb-4">Attendance</h3>
                <div className="flex items-center gap-4">
                  {isClockedIn ? (
                    <Button onClick={handleClockOut} variant="destructive" size="lg" className="font-semibold">
                      <Clock className="mr-2 h-5 w-5" /> Clock Out
                    </Button>
                  ) : (
                    <Button onClick={handleClockIn} size="lg" className="bg-success hover:bg-success/90 text-success-foreground font-semibold">
                      <Clock className="mr-2 h-5 w-5" /> Clock In
                    </Button>
                  )}
                  {isClockedIn && (
                    <p className="text-sm text-muted-foreground">
                      You've been working since {clockInTime}
                    </p>
                  )}
                </div>
              </div>

              {/* Recent Attendance */}
              <div className="glow-card rounded-xl p-6">
                <h3 className="text-lg font-semibold text-foreground mb-4">Recent Attendance</h3>
                {attendanceHistory.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No attendance records yet.</p>
                ) : (
                  <div className="space-y-3">
                    {attendanceHistory.map((record) => (
                      <div key={record.id} className="flex items-center justify-between rounded-lg bg-secondary/50 px-4 py-3">
                        <div>
                          <p className="text-sm font-medium text-foreground">
                            {format(new Date(record.clock_in), "EEEE, MMM dd")}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            In: {format(new Date(record.clock_in), "hh:mm a")}
                            {record.clock_out && ` · Out: ${format(new Date(record.clock_out), "hh:mm a")}`}
                          </p>
                        </div>
                        <span className={`text-xs font-medium px-2 py-1 rounded-full ${
                          record.clock_out
                            ? "bg-success/10 text-success"
                            : "bg-warning/10 text-warning"
                        }`}>
                          {record.clock_out ? "Complete" : "In Progress"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "attendance" && (
            <div className="space-y-6">
              <div className="glow-card rounded-xl p-6">
                <h3 className="text-lg font-semibold text-foreground mb-4">Clock In / Out</h3>
                <div className="flex items-center gap-4">
                  {isClockedIn ? (
                    <Button onClick={handleClockOut} variant="destructive" size="lg">
                      <Clock className="mr-2 h-5 w-5" /> Clock Out
                    </Button>
                  ) : (
                    <Button onClick={handleClockIn} size="lg" className="bg-success hover:bg-success/90 text-success-foreground">
                      <Clock className="mr-2 h-5 w-5" /> Clock In
                    </Button>
                  )}
                </div>
              </div>

              <div className="glow-card rounded-xl p-6">
                <h3 className="text-lg font-semibold text-foreground mb-4">Attendance History</h3>
                {attendanceHistory.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No records yet.</p>
                ) : (
                  <div className="space-y-3">
                    {attendanceHistory.map((record) => (
                      <div key={record.id} className="flex items-center justify-between rounded-lg bg-secondary/50 px-4 py-3">
                        <div>
                          <p className="text-sm font-medium text-foreground">
                            {format(new Date(record.clock_in), "EEEE, MMM dd yyyy")}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            In: {format(new Date(record.clock_in), "hh:mm a")}
                            {record.clock_out && ` · Out: ${format(new Date(record.clock_out), "hh:mm a")}`}
                          </p>
                        </div>
                        <span className={`text-xs font-medium px-2 py-1 rounded-full ${
                          record.clock_out ? "bg-success/10 text-success" : "bg-warning/10 text-warning"
                        }`}>
                          {record.clock_out ? "Complete" : "In Progress"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "leaves" && <LeavesTab userId={user!.id} leaveRequests={leaveRequests} onRefresh={fetchLeaveRequests} />}

          {activeTab === "team" && (
            <div className="glow-card rounded-xl p-6">
              <h3 className="text-lg font-semibold text-foreground mb-4">Team Members</h3>
              <TeamList />
            </div>
          )}

          {activeTab === "settings" && (
            <div className="glow-card rounded-xl p-6">
              <h3 className="text-lg font-semibold text-foreground mb-4">Profile Settings</h3>
              <p className="text-sm text-muted-foreground">
                Email: {user?.email}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                Name: {profile?.full_name || "Not set"}
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

const StatCard = ({ title, value, subtitle, icon: Icon, accent }: any) => (
  <div className="card-3d rounded-xl p-5">
    <div className="flex items-center justify-between mb-3">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{title}</p>
      <Icon className={`h-4 w-4 ${accent ? "text-success" : "text-muted-foreground"}`} />
    </div>
    <p className={`text-2xl font-bold ${accent ? "text-success" : "text-foreground"}`}>{value}</p>
    <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
  </div>
);

const LeavesTab = ({ userId, leaveRequests, onRefresh }: any) => {
  const [showForm, setShowForm] = useState(false);
  const [leaveType, setLeaveType] = useState("annual");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.from("leave_requests").insert({
      user_id: userId,
      leave_type: leaveType as any,
      start_date: startDate,
      end_date: endDate,
      reason,
    });
    setLoading(false);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Success", description: "Leave request submitted!" });
    setShowForm(false);
    setStartDate("");
    setEndDate("");
    setReason("");
    onRefresh();
  };

  const statusColors: Record<string, string> = {
    pending: "bg-warning/10 text-warning",
    approved: "bg-success/10 text-success",
    rejected: "bg-destructive/10 text-destructive",
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-foreground">Leave Requests</h3>
        <Button onClick={() => setShowForm(!showForm)} size="sm">
          {showForm ? "Cancel" : "New Request"}
        </Button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="glow-card rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Type</label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
                className="w-full rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm text-foreground"
              >
                <option value="annual">Annual</option>
                <option value="sick">Sick</option>
                <option value="personal">Personal</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="w-full rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm text-foreground"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
                className="w-full rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm text-foreground"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Reason</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm text-foreground min-h-[80px]"
              placeholder="Optional reason..."
            />
          </div>
          <Button type="submit" disabled={loading}>
            {loading ? "Submitting..." : "Submit Request"}
          </Button>
        </form>
      )}

      <div className="glow-card rounded-xl p-6">
        {leaveRequests.length === 0 ? (
          <p className="text-sm text-muted-foreground">No leave requests yet.</p>
        ) : (
          <div className="space-y-3">
            {leaveRequests.map((req: any) => (
              <div key={req.id} className="flex items-center justify-between rounded-lg bg-secondary/50 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground capitalize">
                    {leaveTypeLabel(req.leave_type)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(req.start_date), "MMM dd")} - {format(new Date(req.end_date), "MMM dd, yyyy")}
                  </p>
                </div>
                <span className={`text-xs font-medium px-2 py-1 rounded-full capitalize ${statusColors[req.status]}`}>
                  {req.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const TeamList = () => {
  const [members, setMembers] = useState<any[]>([]);

  useEffect(() => {
    const fetchTeam = async () => {
      const { data } = await supabase.from("profiles").select("*").limit(20);
      setMembers(data || []);
    };
    fetchTeam();
  }, []);

  if (members.length === 0) {
    return <p className="text-sm text-muted-foreground">No team members found.</p>;
  }

  return (
    <div className="space-y-3">
      {members.map((member) => (
        <div key={member.id} className="flex items-center gap-3 rounded-lg bg-secondary/50 px-4 py-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/20 text-primary text-sm font-medium">
            {(member.full_name || member.email || "?").charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">{member.full_name || "Unnamed"}</p>
            <p className="text-xs text-muted-foreground">{member.email}</p>
          </div>
          {member.position && (
            <span className="ml-auto text-xs text-muted-foreground">{member.position}</span>
          )}
        </div>
      ))}
    </div>
  );
};

export default Dashboard;
