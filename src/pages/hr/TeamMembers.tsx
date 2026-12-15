import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Pencil, Plus, Trash2, UserPlus, UserX, UserCheck, Eye } from "lucide-react";
import { Link } from "react-router-dom";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import NoticePeriodTracker from "@/components/hr/NoticePeriodTracker";
import {
  calculateLastWorkingDay,
  EXIT_REASONS,
  isServingNotice,
} from "@/lib/noticePeriod";

interface MemberProfile {
  id: string;
  full_name: string;
  email: string;
  position: string | null;
  phone: string | null;
  joined_at: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  designation: string | null;
  pan: string | null;
  employee_id: string | null;
  is_active: boolean;
  can_create_goals?: boolean;
  is_on_probation?: boolean;
  probation_end_date?: string | null;
  last_working_day?: string | null;
  resignation_date?: string | null;
  notice_period_days?: number | null;
  exit_reason?: string | null;
  uan_number?: string | null;
  pf_number?: string | null;
  esi_ip_number?: string | null;
}

interface EditForm {
  role: "admin" | "employee" | "hr";
  designation: string;
  employee_id: string;
  pan: string;
  bank_name: string;
  bank_account_number: string;
  bank_ifsc: string;
  joined_at: string;
  can_create_goals: boolean;
  is_on_probation: boolean;
  probation_end_date: string;
  serving_notice: boolean;
  notice_touched: boolean;
  custom_notice_period: boolean;
  resignation_date: string;
  notice_period_days: string;
  exit_reason: string;
  last_working_day: string;
  uan_number: string;
  pf_number: string;
  esi_ip_number: string;
}

interface AuthorizedEmail {
  id: string;
  email: string;
  created_at: string;
}

const initialEditForm: EditForm = {
  role: "employee", designation: "", employee_id: "", pan: "",
  bank_name: "", bank_account_number: "", bank_ifsc: "", joined_at: "",
  can_create_goals: false,
  is_on_probation: false, probation_end_date: "",
  serving_notice: false, notice_touched: false, custom_notice_period: false,
  resignation_date: "", notice_period_days: "", exit_reason: "", last_working_day: "",
  uan_number: "", pf_number: "", esi_ip_number: "",
};

export default function TeamMembers() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [roles, setRoles] = useState<Record<string, string[]>>({});
  const [editMember, setEditMember] = useState<MemberProfile | null>(null);
  const [editForm, setEditForm] = useState<EditForm>(initialEditForm);
  const [saving, setSaving] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<MemberProfile | null>(null);

  const [authorizedEmails, setAuthorizedEmails] = useState<AuthorizedEmail[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [addingEmail, setAddingEmail] = useState(false);

  useEffect(() => { fetchMembers(); fetchAuthorizedEmails(); }, []);

  const fetchMembers = async () => {
    const { data: profiles } = await supabase.from("profiles").select("*").order("full_name");
    const { data: allRoles } = await supabase.from("user_roles").select("*");
    setMembers((profiles as MemberProfile[]) || []);
    const roleMap: Record<string, string[]> = {};
    (allRoles || []).forEach((r: any) => {
      if (!roleMap[r.user_id]) roleMap[r.user_id] = [];
      roleMap[r.user_id].push(r.role);
    });
    setRoles(roleMap);
  };

  const fetchAuthorizedEmails = async () => {
    const { data } = await supabase.from("authorized_emails").select("*").order("created_at", { ascending: false });
    setAuthorizedEmails((data as AuthorizedEmail[]) || []);
  };

  const handleAddEmail = async () => {
    const email = newEmail.toLowerCase().trim();
    if (!email || !email.includes("@")) { toast({ title: "Invalid email", variant: "destructive" }); return; }
    setAddingEmail(true);
    const { error } = await supabase.from("authorized_emails").insert({ email, added_by: user?.id } as any);
    if (error) {
      toast({ title: "Error", description: error.message.includes("duplicate") ? "Email already authorized" : error.message, variant: "destructive" });
    } else {
      toast({ title: "Email authorized", description: `${email} can now sign up.` });
      setNewEmail("");
      fetchAuthorizedEmails();
    }
    setAddingEmail(false);
  };

  const handleRemoveEmail = async (id: string) => {
    await supabase.from("authorized_emails").delete().eq("id", id);
    toast({ title: "Removed", description: "Email authorization revoked." });
    fetchAuthorizedEmails();
  };

  const getUserRole = (userId: string): "Admin" | "HR" | "Team Member" => {
    const r = roles[userId] || [];
    if (r.includes("admin")) return "Admin";
    if (r.includes("hr")) return "HR";
    return "Team Member";
  };

  const toggleActive = async (m: MemberProfile) => {
    const newStatus = !m.is_active;
    const completingExit = !newStatus && isServingNotice(m);
    const { error } = await supabase.from("profiles").update({ is_active: newStatus } as any).eq("id", m.id);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({
      title: completingExit ? "Exit Completed" : newStatus ? "Member Activated" : "Member Deactivated",
      description: completingExit
        ? `${m.full_name} has been marked as a former employee and signed out.`
        : `${m.full_name} is now ${newStatus ? "active" : "inactive"}.`,
    });
    fetchMembers();
  };

  const openEdit = (m: MemberProfile) => {
    const mRoles = roles[m.id] || [];
    const role = mRoles.includes("admin") ? "admin" : mRoles.includes("hr") ? "hr" : "employee";
    setEditForm({
      role: role as "admin" | "employee" | "hr",
      designation: m.designation || "", employee_id: m.employee_id || "",
      pan: m.pan || "", bank_name: m.bank_name || "",
      bank_account_number: m.bank_account_number || "", bank_ifsc: m.bank_ifsc || "",
      joined_at: m.joined_at || "",
      can_create_goals: !!m.can_create_goals,
      is_on_probation: !!m.is_on_probation,
      probation_end_date: m.probation_end_date || "",
      serving_notice: !!m.resignation_date,
      notice_touched: false,
      custom_notice_period: Boolean(m.notice_period_days && !["15", "30", "60", "90"].includes(m.notice_period_days.toString())),
      resignation_date: m.resignation_date || "",
      notice_period_days: m.notice_period_days?.toString() || "",
      exit_reason: m.exit_reason || "",
      last_working_day: m.last_working_day || "",
      uan_number: m.uan_number || "",
      pf_number: m.pf_number || "",
      esi_ip_number: m.esi_ip_number || "",
    });
    setEditMember(m);
  };

  const updateResignationDate = (resignationDate: string) => {
    const days = Number(editForm.notice_period_days);
    setEditForm({
      ...editForm,
      resignation_date: resignationDate,
      last_working_day: days > 0 ? calculateLastWorkingDay(resignationDate, days) : editForm.last_working_day,
    });
  };

  const updateNoticePeriodDays = (value: string, isCustom = editForm.custom_notice_period) => {
    const days = Number(value);
    setEditForm({
      ...editForm,
      custom_notice_period: isCustom,
      notice_period_days: value,
      last_working_day: editForm.resignation_date && days > 0
        ? calculateLastWorkingDay(editForm.resignation_date, days)
        : editForm.last_working_day,
    });
  };

  const handleSave = async () => {
    if (!editMember) return;
    const noticePeriodDays = Number(editForm.notice_period_days);
    if (editForm.serving_notice && !editForm.resignation_date) {
      toast({ title: "Resignation date required", description: "Choose when the member submitted notice.", variant: "destructive" });
      return;
    }
    if (editForm.serving_notice && (!Number.isInteger(noticePeriodDays) || noticePeriodDays <= 0)) {
      toast({ title: "Valid notice period required", description: "Enter a notice period of at least 1 day.", variant: "destructive" });
      return;
    }
    if (editForm.serving_notice && !editForm.last_working_day) {
      toast({ title: "Last working day required", description: "Choose a notice period or set the last working day manually.", variant: "destructive" });
      return;
    }

    setSaving(true);
    const preserveExistingLastDay = !editForm.serving_notice && !editForm.notice_touched && !editMember.resignation_date;
    const { error: profileError } = await supabase.from("profiles").update({
      designation: editForm.designation, employee_id: editForm.employee_id,
      pan: editForm.pan, bank_name: editForm.bank_name,
      bank_account_number: editForm.bank_account_number, bank_ifsc: editForm.bank_ifsc,
      joined_at: editForm.joined_at || null,
      can_create_goals: editForm.can_create_goals,
      is_on_probation: editForm.is_on_probation,
      probation_end_date: editForm.is_on_probation ? (editForm.probation_end_date || null) : null,
      resignation_date: editForm.serving_notice ? editForm.resignation_date : null,
      notice_period_days: editForm.serving_notice ? noticePeriodDays : null,
      exit_reason: editForm.serving_notice ? (editForm.exit_reason || null) : null,
      last_working_day: editForm.serving_notice
        ? editForm.last_working_day
        : preserveExistingLastDay ? (editForm.last_working_day || null) : null,
      uan_number: editForm.uan_number || null,
      pf_number: editForm.pf_number || null,
      esi_ip_number: editForm.esi_ip_number || null,
    } as any).eq("id", editMember.id);
    if (profileError) { toast({ title: "Error", description: profileError.message, variant: "destructive" }); setSaving(false); return; }

    const currentRoles = roles[editMember.id] || [];
    const wanted = editForm.role;
    if (!currentRoles.includes(wanted)) {
      const toRemove = ["admin", "hr", "employee"].filter((r) => r !== wanted && currentRoles.includes(r));
      for (const r of toRemove) {
        await supabase.from("user_roles").delete().eq("user_id", editMember.id).eq("role", r as any);
      }
      await supabase.from("user_roles").insert({ user_id: editMember.id, role: wanted as any });
    }
    toast({ title: "Saved", description: "Member details updated successfully" });
    setSaving(false);
    setEditMember(null);
    fetchMembers();
  };

  const roleColors: Record<string, string> = {
    Admin: "bg-destructive/10 text-destructive",
    HR: "bg-primary/10 text-primary",
    "Team Member": "bg-muted text-muted-foreground",
  };

  const memberEmails = new Set(members.map((m) => m.email.toLowerCase()));
  const filteredMembers = members.filter((m) => showInactive ? !m.is_active : m.is_active);
  const noticeMembers = members
    .filter(isServingNotice)
    .sort((a, b) => (a.last_working_day || "").localeCompare(b.last_working_day || ""));
  const noticePreset = editForm.custom_notice_period
    ? "custom"
    : ["15", "30", "60", "90"].includes(editForm.notice_period_days)
      ? editForm.notice_period_days
      : "";
  const completingExit = deactivateTarget ? isServingNotice(deactivateTarget) : false;

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-display font-bold text-foreground">Team Members</h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-1">
          {members.filter(m => m.is_active).length} active members, {noticeMembers.length} serving notice
        </p>
      </div>

      <Tabs defaultValue="members" className="w-full">
        <TabsList className="flex h-auto w-full flex-wrap gap-1 sm:inline-flex sm:w-auto">
          <TabsTrigger value="members" className="flex-1 px-2 text-xs sm:flex-none sm:px-3 sm:text-sm">Members</TabsTrigger>
          <TabsTrigger value="notice" className="flex-1 px-2 text-xs sm:flex-none sm:px-3 sm:text-sm">Serving Notice ({noticeMembers.length})</TabsTrigger>
          <TabsTrigger value="authorized" className="flex-1 px-2 text-xs sm:flex-none sm:px-3 sm:text-sm">Authorized Emails</TabsTrigger>
        </TabsList>

        <TabsContent value="members" className="mt-4 space-y-4">
          <div className="flex gap-2">
            <Button
              variant={!showInactive ? "default" : "outline"}
              size="sm"
              onClick={() => setShowInactive(false)}
              className={!showInactive ? "gradient-primary text-primary-foreground" : ""}
            >
              <UserCheck className="h-4 w-4 mr-1.5" />
              Active ({members.filter(m => m.is_active).length})
            </Button>
            <Button
              variant={showInactive ? "default" : "outline"}
              size="sm"
              onClick={() => setShowInactive(true)}
              className={showInactive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
            >
              <UserX className="h-4 w-4 mr-1.5" />
              Inactive ({members.filter(m => !m.is_active).length})
            </Button>
          </div>

          <div className="glow-card rounded-xl">
            {filteredMembers.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">
                {showInactive ? "No inactive members." : "No active members found."}
              </p>
            ) : (
              <div className="divide-y divide-border">
                {filteredMembers.map((m) => {
                  const role = getUserRole(m.id);
                  return (
                    <div key={m.id} className={`flex flex-col sm:flex-row sm:items-center justify-between px-3 sm:px-6 py-3 sm:py-4 gap-2 sm:gap-0 ${!m.is_active ? "opacity-60" : ""}`}>
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <div className={`flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full text-xs sm:text-sm font-medium ${m.is_active ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"}`}>
                          {(m.full_name || "?").charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                            <p className="text-xs sm:text-sm font-medium text-foreground truncate">{m.full_name || "Unnamed"}</p>
                            <span className={`text-[9px] sm:text-[10px] font-medium px-1.5 sm:px-2 py-0.5 rounded-full shrink-0 ${roleColors[role]}`}>
                              {role}
                            </span>
                            {!m.is_active && (
                              <span className="text-[9px] sm:text-[10px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-full bg-destructive/10 text-destructive border border-destructive/20 shrink-0">
                                Former
                              </span>
                            )}
                            {m.is_active && m.is_on_probation && (
                              <span className="text-[9px] sm:text-[10px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-full bg-warning/10 text-warning border border-warning/20 shrink-0">
                                Probation{m.probation_end_date ? `, ends ${new Date(m.probation_end_date).toLocaleDateString()}` : ""}
                              </span>
                            )}
                            {isServingNotice(m) && (
                              <span className="text-[9px] sm:text-[10px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0">
                                Serving notice
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] sm:text-xs text-muted-foreground truncate">{m.email}</p>
                          {m.designation && <p className="text-[10px] sm:text-xs text-muted-foreground truncate">{m.designation}</p>}
                          {m.last_working_day && (
                            <p className="text-[10px] sm:text-xs text-muted-foreground truncate">
                              Last working day: {new Date(`${m.last_working_day}T00:00:00`).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 sm:gap-2 ml-10 sm:ml-0 shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => m.is_active ? setDeactivateTarget(m) : toggleActive(m)}
                          className={`text-xs h-7 px-2 ${m.is_active ? "text-destructive hover:text-destructive" : "text-success hover:text-success"}`}
                          title={m.is_active ? "Deactivate" : "Activate"}
                        >
                          {m.is_active ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                        </Button>
                        <Link to={`/hr/team/${m.id}`}>
                          <Button variant="ghost" size="sm" className="text-xs text-muted-foreground h-7 px-2">
                            <Eye className="h-3 w-3 mr-1" /> View
                          </Button>
                        </Link>
                        <Button variant="ghost" size="sm" onClick={() => openEdit(m)} className="text-xs text-muted-foreground h-7 px-2">
                          <Pencil className="h-3 w-3 mr-1" /> Edit
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="notice" className="mt-4">
          <NoticePeriodTracker
            members={noticeMembers}
            onEdit={(noticeMember) => {
              const member = members.find((m) => m.id === noticeMember.id);
              if (member) openEdit(member);
            }}
            onCompleteExit={(noticeMember) => {
              const member = members.find((m) => m.id === noticeMember.id);
              if (member) setDeactivateTarget(member);
            }}
          />
        </TabsContent>

        <TabsContent value="authorized" className="mt-4 space-y-4">
          <div className="glow-card rounded-xl p-4 space-y-4">
            <p className="text-sm text-muted-foreground">
              Only users with authorized email addresses can sign up to the portal. Add email addresses below to grant access.
            </p>
            <div className="flex gap-2">
              <Input type="email" placeholder="employee@company.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleAddEmail()} className="max-w-sm" />
              <Button onClick={handleAddEmail} disabled={addingEmail} size="sm">
                <UserPlus className="h-4 w-4 mr-1" />
                {addingEmail ? "Adding..." : "Authorize"}
              </Button>
            </div>
          </div>
          <div className="glow-card rounded-xl">
            {authorizedEmails.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No authorized emails yet. Add one above.</p>
            ) : (
              <div className="divide-y divide-border">
                {authorizedEmails.map((ae) => {
                  const hasSignedUp = memberEmails.has(ae.email.toLowerCase());
                  return (
                    <div key={ae.id} className="flex items-center justify-between px-4 md:px-6 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-medium">
                          {ae.email.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">{ae.email}</p>
                          <p className="text-[10px] text-muted-foreground">Added {new Date(ae.created_at).toLocaleDateString()}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${hasSignedUp ? "bg-success/10 text-success" : "bg-warning/10 text-warning"}`}>
                          {hasSignedUp ? "Signed Up" : "Pending"}
                        </span>
                        <Button variant="ghost" size="sm" onClick={() => handleRemoveEmail(ae.id)} className="text-xs text-destructive hover:text-destructive">
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <AlertDialog open={!!deactivateTarget} onOpenChange={(open) => !open && setDeactivateTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {completingExit ? `Complete exit for ${deactivateTarget?.full_name}?` : `Deactivate ${deactivateTarget?.full_name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will mark them as a former employee. They will no longer be able to log in, and their data will be excluded from calendars and reports. You can reactivate them later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (deactivateTarget) { toggleActive(deactivateTarget); setDeactivateTarget(null); } }}
            >
              {completingExit ? "Complete Exit" : "Deactivate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!editMember} onOpenChange={(open) => !open && setEditMember(null)}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Member: {editMember?.full_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={editForm.role} onValueChange={(v) => setEditForm({ ...editForm, role: v as "admin" | "employee" | "hr" })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="employee">Team Member</SelectItem>
                  <SelectItem value="hr">HR</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <Label className="text-sm">Can create and assign goals</Label>
                <p className="text-[11px] text-muted-foreground mt-0.5">Lets this member create goals for other users.</p>
              </div>
              <Switch checked={editForm.can_create_goals} onCheckedChange={(v) => setEditForm({ ...editForm, can_create_goals: v })} />
            </div>
            <div className="rounded-lg border border-border p-3 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm">On probation</Label>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Toggle off any time to end probation.</p>
                </div>
                <Switch checked={editForm.is_on_probation} onCheckedChange={(v) => setEditForm({ ...editForm, is_on_probation: v })} />
              </div>
              {editForm.is_on_probation && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Probation end date (optional)</Label>
                  <Input type="date" value={editForm.probation_end_date} onChange={(e) => setEditForm({ ...editForm, probation_end_date: e.target.value })} />
                </div>
              )}
            </div>

            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label className="text-sm">Serving notice</Label>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Track the resignation and notice countdown.</p>
                </div>
                <Switch
                  checked={editForm.serving_notice}
                  onCheckedChange={(checked) => setEditForm({ ...editForm, serving_notice: checked, notice_touched: true })}
                />
              </div>
              {editForm.serving_notice && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-border/70 pt-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Resignation date</Label>
                    <Input type="date" value={editForm.resignation_date} onChange={(e) => updateResignationDate(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Notice period</Label>
                    <Select value={noticePreset} onValueChange={(value) => updateNoticePeriodDays(value === "custom" ? "" : value, value === "custom")}>
                      <SelectTrigger><SelectValue placeholder="Select days" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="15">15 days</SelectItem>
                        <SelectItem value="30">30 days</SelectItem>
                        <SelectItem value="60">60 days</SelectItem>
                        <SelectItem value="90">90 days</SelectItem>
                        <SelectItem value="custom">Custom</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {noticePreset === "custom" && (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label className="text-xs">Custom notice period in days</Label>
                      <Input type="number" min="1" step="1" value={editForm.notice_period_days} onChange={(e) => updateNoticePeriodDays(e.target.value, true)} placeholder="e.g. 45" />
                    </div>
                  )}
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs">Last working day</Label>
                    <Input type="date" value={editForm.last_working_day} onChange={(e) => setEditForm({ ...editForm, last_working_day: e.target.value })} />
                    <p className="text-[11px] text-muted-foreground">Calculated automatically. You can adjust it for an early release.</p>
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs">Exit reason (optional)</Label>
                    <Select value={editForm.exit_reason || "none"} onValueChange={(value) => setEditForm({ ...editForm, exit_reason: value === "none" ? "" : value })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Not specified</SelectItem>
                        {EXIT_REASONS.map((reason) => <SelectItem key={reason} value={reason}>{reason}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2"><Label>Employee ID</Label><Input value={editForm.employee_id} onChange={(e) => setEditForm({ ...editForm, employee_id: e.target.value })} placeholder="e.g. EMP001" /></div>
            <div className="space-y-2"><Label>Designation</Label><Input value={editForm.designation} onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })} placeholder="e.g. Software Engineer" /></div>
            <div className="space-y-2"><Label>Date of Joining</Label><Input type="date" value={editForm.joined_at} onChange={(e) => setEditForm({ ...editForm, joined_at: e.target.value })} /></div>
            <div className="space-y-2"><Label>PAN</Label><Input value={editForm.pan} onChange={(e) => setEditForm({ ...editForm, pan: e.target.value.toUpperCase() })} placeholder="e.g. ABCDE1234F" maxLength={10} /></div>
            <div className="space-y-1">
              <Label className="text-sm font-semibold text-foreground">Bank Details</Label>
              <div className="space-y-2 pl-1">
                <Input value={editForm.bank_name} onChange={(e) => setEditForm({ ...editForm, bank_name: e.target.value })} placeholder="Bank Name" />
                <Input value={editForm.bank_account_number} onChange={(e) => setEditForm({ ...editForm, bank_account_number: e.target.value })} placeholder="Account Number" />
                <Input value={editForm.bank_ifsc} onChange={(e) => setEditForm({ ...editForm, bank_ifsc: e.target.value.toUpperCase() })} placeholder="IFSC Code" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-sm font-semibold text-foreground">Statutory IDs</Label>
              <div className="space-y-2 pl-1">
                <Input value={editForm.uan_number} onChange={(e) => setEditForm({ ...editForm, uan_number: e.target.value })} placeholder="UAN Number (PF)" />
                <Input value={editForm.pf_number} onChange={(e) => setEditForm({ ...editForm, pf_number: e.target.value })} placeholder="PF Member ID" />
                <Input value={editForm.esi_ip_number} onChange={(e) => setEditForm({ ...editForm, esi_ip_number: e.target.value })} placeholder="ESI IP Number" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditMember(null)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
