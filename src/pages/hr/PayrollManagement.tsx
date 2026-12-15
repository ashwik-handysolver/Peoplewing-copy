import { useState, useEffect, useMemo, Suspense } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { IndianRupee, Plus, Pencil, Trash2, ChevronDown, ChevronRight, Play, Download, Globe, Mail, Phone, Upload, X, FileSpreadsheet, Save, FileDown, Loader2, Lock } from "lucide-react";
import { format, startOfMonth, endOfMonth, eachDayOfInterval } from "date-fns";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { calculateEarningProration, calculatePayrollDayTotals, splitLossOfPay, splitPaidAndUnpaidLeaveDays } from "@/lib/payrollLeave";
import { getActiveWorkingDates, getEmploymentWindowForMonth, isDateInEmploymentWindow, isLastWorkingDayInMonth } from "@/lib/payrollEmployment";

// Statutory compliance is a whole second screen — only pull it in when its tab opens.
const StatutoryCompliance = lazyWithRetry(() => import("./StatutoryCompliance"));


interface SalaryComponent {
  id: string;
  name: string;
  type: "earning" | "deduction";
  calc_type: "fixed" | "percent_of_basic";
  default_value: number;
  is_active: boolean;
  is_monthly_input: boolean;
  sort_order: number;
}

interface MonthlyInput {
  id?: string;
  user_id: string;
  component_id: string;
  month: number;
  year: number;
  amount: number;
}

interface Profile {
  id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  joined_at: string | null;
  last_working_day: string | null;
}

interface SalaryStructure {
  id: string;
  user_id: string;
  gross_salary: number;
  effective_from: string; // YYYY-MM-DD (first of month)
}

interface StructureComponent {
  id: string;
  structure_id: string;
  component_id: string;
  value: number;
}

interface CompanyInfo {
  id?: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  logo_url: string | null;
}

interface Payslip {
  id: string;
  user_id: string;
  month: number;
  year: number;
  gross_salary: number;
  total_earnings: number;
  total_deductions: number;
  net_pay: number;
  working_days: number;
  total_working_days?: number | null;
  employment_note?: string | null;
  present_days: number;
  leave_days: number;
  unpaid_leave_days: number;
  absent_days: number;
  earnings_breakdown: { name: string; amount: number }[];
  deductions_breakdown: { name: string; amount: number }[];
  status: string;
  created_at: string;
}

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export default function PayrollManagement() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("structures");

  // Components
  const [components, setComponents] = useState<SalaryComponent[]>([]);
  const [showComponentsAccordion, setShowComponentsAccordion] = useState(false);
  const [compForm, setCompForm] = useState({ name: "", type: "earning", calc_type: "fixed", default_value: 0, is_monthly_input: false });
  const [editCompId, setEditCompId] = useState<string | null>(null);
  const [showCompDialog, setShowCompDialog] = useState(false);

  // Company
  const [company, setCompany] = useState<CompanyInfo>({ name: "", address: "", phone: "", email: "", website: "", logo_url: null });
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [editingCompany, setEditingCompany] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Structures
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [structures, setStructures] = useState<Record<string, SalaryStructure[]>>({}); // per user, sorted desc by effective_from
  const [structureComponents, setStructureComponents] = useState<Record<string, StructureComponent[]>>({});
  const [editStructUserId, setEditStructUserId] = useState<string | null>(null);
  const [editingRevisionId, setEditingRevisionId] = useState<string | null>(null); // null = new revision
  const [structGross, setStructGross] = useState(0);
  const [structEffectiveMonth, setStructEffectiveMonth] = useState(new Date().getMonth() + 1);
  const [structEffectiveYear, setStructEffectiveYear] = useState(new Date().getFullYear());
  const [structCompValues, setStructCompValues] = useState<Record<string, number>>({});

  // Payroll
  const [runMonth, setRunMonth] = useState(new Date().getMonth() + 1);
  const [runYear, setRunYear] = useState(new Date().getFullYear());
  const [running, setRunning] = useState(false);

  // History
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [histMonth, setHistMonth] = useState(new Date().getMonth() + 1);
  const [histYear, setHistYear] = useState(new Date().getFullYear());
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Monthly variable inputs
  const [inputsMonth, setInputsMonth] = useState(new Date().getMonth() + 1);
  const [inputsYear, setInputsYear] = useState(new Date().getFullYear());
  const [monthlyInputs, setMonthlyInputs] = useState<Record<string, number>>({}); // key: userId|componentId
  const [savingInputs, setSavingInputs] = useState(false);

  // Member payslip lock
  const [payslipsLocked, setPayslipsLocked] = useState(false);

  // Salary Structures: show active or inactive team members
  const [memberFilter, setMemberFilter] = useState<"active" | "inactive">("active");


  useEffect(() => { loadAll(); }, []);

  const loadAll = async () => {
    await Promise.all([loadComponents(), loadProfiles(), loadStructures(), loadCompany(), loadPayslips(), loadPayslipsLock()]);
  };

  const loadPayslipsLock = async () => {
    const { data } = await supabase.from("app_settings" as any).select("value").eq("key", "payslips_locked").maybeSingle();
    setPayslipsLocked(Boolean((data as any)?.value));
  };

  const togglePayslipsLock = async (next: boolean) => {
    setPayslipsLocked(next);
    const { error } = await supabase.from("app_settings" as any).upsert({ key: "payslips_locked", value: next as any });
    if (error) {
      setPayslipsLocked(!next);
      toast({ title: "Failed to update", description: error.message, variant: "destructive" });
    } else {
      toast({ title: next ? "Member payslips locked" : "Member payslips unlocked" });
    }
  };

  const loadComponents = async () => {
    const { data } = await supabase.from("salary_components").select("*").order("sort_order");
    if (data) setComponents(data as SalaryComponent[]);
  };

  const loadProfiles = async () => {
    const { data } = await supabase.from("profiles").select("id, full_name, email, is_active, joined_at, last_working_day");
    if (data) setProfiles(data);
  };

  const loadStructures = async () => {
    const { data: structs } = await supabase
      .from("salary_structures")
      .select("*")
      .order("effective_from", { ascending: false });
    const map: Record<string, SalaryStructure[]> = {};
    (structs || []).forEach((s: any) => {
      if (!map[s.user_id]) map[s.user_id] = [];
      map[s.user_id].push(s);
    });
    setStructures(map);

    const { data: comps } = await supabase.from("salary_structure_components").select("*");
    const compMap: Record<string, StructureComponent[]> = {};
    (comps || []).forEach((c: any) => {
      if (!compMap[c.structure_id]) compMap[c.structure_id] = [];
      compMap[c.structure_id].push(c);
    });
    setStructureComponents(compMap);
  };

  // Pick the salary structure revision effective for the given month end.
  const pickStructureForMonth = (userId: string, year: number, month: number): SalaryStructure | null => {
    const revs = structures[userId] || [];
    if (revs.length === 0) return null;
    const cutoff = `${year}-${String(month).padStart(2, "0")}-31`;
    const applicable = revs.filter((r) => r.effective_from <= cutoff);
    return applicable[0] || null; // list is desc-sorted
  };

  const latestStructure = (userId: string): SalaryStructure | null => {
    const revs = structures[userId] || [];
    return revs[0] || null;
  };

  const loadCompany = async () => {
    const { data } = await supabase.from("company_info").select("*").limit(1);
    if (data && data.length > 0) {
      const c = data[0] as any;
      setCompany({ name: c.name, address: c.address, phone: c.phone, email: c.email, website: c.website, logo_url: c.logo_url ?? null });
      setCompanyId(c.id);
    }
  };

  const uploadLogo = async (file: File) => {
    setUploadingLogo(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `company/logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type });
      if (error) throw error;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      setCompany((c) => ({ ...c, logo_url: data.publicUrl }));
      toast({ title: "Logo uploaded" });
    } catch (e: any) {
      toast({ title: "Upload failed", description: e.message, variant: "destructive" });
    }
    setUploadingLogo(false);
  };

  const loadPayslips = async () => {
    const { data } = await supabase.from("payslips").select("*").order("year", { ascending: false }).order("month", { ascending: false });
    if (data) setPayslips(data as any);
  };

  // --- Component CRUD ---
  const saveComponent = async () => {
    if (!compForm.name.trim()) return;
    if (editCompId) {
      await supabase.from("salary_components").update({
        name: compForm.name, type: compForm.type, calc_type: compForm.calc_type, default_value: compForm.default_value, is_monthly_input: compForm.is_monthly_input
      }).eq("id", editCompId);
    } else {
      await supabase.from("salary_components").insert({
        name: compForm.name, type: compForm.type, calc_type: compForm.calc_type, default_value: compForm.default_value, is_monthly_input: compForm.is_monthly_input, sort_order: components.length
      });
    }
    setShowCompDialog(false);
    setEditCompId(null);
    loadComponents();
    toast({ title: editCompId ? "Component updated" : "Component added" });
  };

  const deleteComponent = async (id: string) => {
    await supabase.from("salary_components").delete().eq("id", id);
    loadComponents();
    toast({ title: "Component deleted" });
  };

  // --- Company ---
  const saveCompany = async () => {
    if (companyId) {
      await supabase.from("company_info").update({ ...company, updated_at: new Date().toISOString() }).eq("id", companyId);
    } else {
      const { data } = await supabase.from("company_info").insert({ ...company }).select();
      if (data?.[0]) setCompanyId(data[0].id);
    }
    setEditingCompany(false);
    toast({ title: "Company info saved" });
  };

  // --- Structure ---
  // Open the dialog for a specific existing revision (edit) or a new revision (revisionId = null).
  const openStructure = (userId: string, revisionId: string | null = null) => {
    setEditStructUserId(userId);
    setEditingRevisionId(revisionId);

    const revs = structures[userId] || [];
    let source: SalaryStructure | null = null;
    if (revisionId) {
      source = revs.find((r) => r.id === revisionId) || null;
    } else {
      // Prefill from latest existing revision for convenience
      source = revs[0] || null;
    }

    setStructGross(source?.gross_salary || 0);

    if (source) {
      const d = new Date(source.effective_from + "T00:00:00");
      setStructEffectiveMonth(d.getMonth() + 1);
      setStructEffectiveYear(d.getFullYear());
    } else {
      const now = new Date();
      setStructEffectiveMonth(now.getMonth() + 1);
      setStructEffectiveYear(now.getFullYear());
    }

    const vals: Record<string, number> = {};
    if (source) {
      const sc = structureComponents[source.id] || [];
      sc.forEach((c) => { vals[c.component_id] = c.value; });
    }
    components.forEach((c) => { if (!(c.id in vals)) vals[c.id] = c.default_value; });
    setStructCompValues(vals);
  };

  const saveStructure = async () => {
    if (!editStructUserId) return;
    const effectiveFrom = `${structEffectiveYear}-${String(structEffectiveMonth).padStart(2, "0")}-01`;
    let structId: string;

    if (editingRevisionId) {
      // Update existing revision
      const { error } = await supabase.from("salary_structures").update({
        gross_salary: structGross,
        effective_from: effectiveFrom,
        updated_at: new Date().toISOString(),
      }).eq("id", editingRevisionId);
      if (error) {
        toast({ title: "Save failed", description: error.message, variant: "destructive" });
        return;
      }
      structId = editingRevisionId;
      await supabase.from("salary_structure_components").delete().eq("structure_id", structId);
    } else {
      // New revision
      const { data, error } = await supabase.from("salary_structures").insert({
        user_id: editStructUserId,
        gross_salary: structGross,
        effective_from: effectiveFrom,
      }).select();
      if (error || !data?.[0]) {
        toast({ title: "Save failed", description: error?.message || "Could not create revision", variant: "destructive" });
        return;
      }
      structId = data[0].id;
    }

    const rows = Object.entries(structCompValues).map(([component_id, value]) => ({
      structure_id: structId, component_id, value,
    }));
    if (rows.length > 0) await supabase.from("salary_structure_components").insert(rows);
    setEditStructUserId(null);
    setEditingRevisionId(null);
    loadStructures();
    toast({ title: "Salary structure saved" });
  };

  const deleteRevision = async (revisionId: string) => {
    if (!confirm("Delete this salary revision? Past payslips will not be affected.")) return;
    const { error } = await supabase.from("salary_structures").delete().eq("id", revisionId);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Revision deleted" });
    loadStructures();
  };


  // --- Run Payroll ---
  const runPayroll = async () => {
    setRunning(true);
    try {
      const usersWithStructures = profiles.filter(p => pickStructureForMonth(p.id, runYear, runMonth));
      if (usersWithStructures.length === 0) {
        toast({ title: "No salary structures effective for this month", variant: "destructive" });
        setRunning(false);
        return;
      }

      // Fetch off-days config & holidays for the month
      const monthStart = startOfMonth(new Date(runYear, runMonth - 1));
      const monthEnd = endOfMonth(monthStart);
      const monthStartStr = format(monthStart, "yyyy-MM-dd");
      const monthEndStr = format(monthEnd, "yyyy-MM-dd");

      const [wtcRes, holidaysRes, attendanceRes, leavesRes, leaveTypesRes, monthlyInputsRes] = await Promise.all([
        supabase.from("work_time_config").select("off_days").limit(1).single(),
        supabase.from("holidays").select("date").gte("date", monthStartStr).lte("date", monthEndStr),
        supabase.from("attendance").select("user_id, clock_in")
          .gte("clock_in", `${monthStartStr}T00:00:00`)
          .lte("clock_in", `${monthEndStr}T23:59:59`),
        supabase.from("leave_requests").select("user_id, leave_type, start_date, end_date, is_half_day, status")
          .eq("status", "approved")
          .lte("start_date", monthEndStr)
          .gte("end_date", monthStartStr),
        (supabase as any).from("leave_types").select("name, is_paid"),
        supabase.from("monthly_component_inputs").select("user_id, component_id, amount")
          .eq("month", runMonth).eq("year", runYear),
      ]);

      if (leaveTypesRes.error) {
        throw new Error("Could not verify paid and unpaid leave types. Payroll was not generated; please retry.");
      }

      // Build monthly inputs lookup: userId|componentId -> amount
      const monthlyMap: Record<string, number> = {};
      (monthlyInputsRes.data || []).forEach((m: any) => {
        monthlyMap[`${m.user_id}|${m.component_id}`] = Number(m.amount) || 0;
      });

      const configOffDays = (wtcRes.data?.off_days || ["sunday", "saturday"]).map((d: string) => d.toLowerCase());
      const holidaySet = new Set((holidaysRes.data || []).map((h: any) => h.date));

      // Calculate the full month's working dates once, then clip each employee
      // to their actual service window before counting attendance or leave.
      const allDays = eachDayOfInterval({ start: monthStart, end: monthEnd });
      const workingDates = allDays.filter(day => {
        const dayName = format(day, "EEEE").toLowerCase();
        const dateStr = format(day, "yyyy-MM-dd");
        return !configOffDays.includes(dayName) && !holidaySet.has(dateStr);
      }).map(day => format(day, "yyyy-MM-dd"));
      const workingDays = workingDates.length;
      const employmentWindows = new Map<string, ReturnType<typeof getEmploymentWindowForMonth>>();
      const activeWorkingDatesByUser: Record<string, string[]> = {};
      const payrollProfiles = usersWithStructures.filter(profile => {
        const window = getEmploymentWindowForMonth(monthStartStr, monthEndStr, profile);
        employmentWindows.set(profile.id, window);
        if (!window) return false;
        const activeDates = getActiveWorkingDates(workingDates, window);
        activeWorkingDatesByUser[profile.id] = activeDates;
        return activeDates.length > 0;
      });

      if (payrollProfiles.length === 0) {
        toast({ title: "No employees have active working days in this month", variant: "destructive" });
        setRunning(false);
        return;
      }

      const unpaidLeaveNames = new Set(
        ((leaveTypesRes.data || []) as any[])
          .filter((type) => type.is_paid === false)
          .map((type) => String(type.name || "").toLowerCase()),
      );

      // All approved leave prevents attendance double-counting. Separate maps
      // preserve whether each date is paid or unpaid for salary proration.
      const userLeaveMap: Record<string, Record<string, number>> = {};
      const userPaidLeaveMap: Record<string, Record<string, number>> = {};
      const userUnpaidLeaveMap: Record<string, Record<string, number>> = {};
      (leavesRes.data || []).forEach((l: any) => {
        const window = employmentWindows.get(l.user_id);
        if (!window) return;
        const s = new Date(`${l.start_date}T00:00:00`) < monthStart ? monthStart : new Date(`${l.start_date}T00:00:00`);
        const e = new Date(`${l.end_date}T00:00:00`) > monthEnd ? monthEnd : new Date(`${l.end_date}T00:00:00`);
        const days = eachDayOfInterval({ start: s, end: e }).filter(day => {
          const dayName = format(day, "EEEE").toLowerCase();
          const dateStr = format(day, "yyyy-MM-dd");
          return !configOffDays.includes(dayName) && !holidaySet.has(dateStr) && isDateInEmploymentWindow(dateStr, window);
        });
        const isUnpaid = unpaidLeaveNames.has(String(l.leave_type || "").toLowerCase());
        if (!userLeaveMap[l.user_id]) userLeaveMap[l.user_id] = {};
        if (isUnpaid && !userUnpaidLeaveMap[l.user_id]) userUnpaidLeaveMap[l.user_id] = {};
        if (!isUnpaid && !userPaidLeaveMap[l.user_id]) userPaidLeaveMap[l.user_id] = {};
        days.forEach((day) => {
          const dateStr = format(day, "yyyy-MM-dd");
          const val = l.is_half_day ? 0.5 : 1;
          userLeaveMap[l.user_id][dateStr] = Math.max(userLeaveMap[l.user_id][dateStr] || 0, val);
          const target = isUnpaid ? userUnpaidLeaveMap[l.user_id] : userPaidLeaveMap[l.user_id];
          target[dateStr] = Math.max(target[dateStr] || 0, val);
        });
      });

      const userPaidLeaveDays: Record<string, number> = {};
      const userUnpaidLeaveDays: Record<string, number> = {};
      Object.entries(userLeaveMap).forEach(([uid, dates]) => {
        const totals = splitPaidAndUnpaidLeaveDays(dates, userPaidLeaveMap[uid] || {}, userUnpaidLeaveMap[uid] || {});
        userPaidLeaveDays[uid] = totals.paidLeaveDays;
        userUnpaidLeaveDays[uid] = totals.unpaidLeaveDays;
      });

      // Build per-user attendance (exclude weekends, holidays, and leave dates so
      // clocking in on a leave day isn't double-counted as present)
      const userAttendance: Record<string, number> = {};
      const attendanceCounted: Record<string, Set<string>> = {};
      (attendanceRes.data || []).forEach((a: any) => {
        const d = new Date(a.clock_in);
        const dayName = format(d, "EEEE").toLowerCase();
        const dateStr = format(d, "yyyy-MM-dd");
        const window = employmentWindows.get(a.user_id);
        if (!window || !isDateInEmploymentWindow(dateStr, window)) return;
        if (configOffDays.includes(dayName) || holidaySet.has(dateStr)) return;
        if (!attendanceCounted[a.user_id]) attendanceCounted[a.user_id] = new Set();
        if (attendanceCounted[a.user_id].has(dateStr)) return;
        attendanceCounted[a.user_id].add(dateStr);
        const leaveVal = userLeaveMap[a.user_id]?.[dateStr] || 0;
        if (leaveVal >= 1) return; // full-day leave — don't count attendance
        // half-day leave => 0.5 present, otherwise full day
        userAttendance[a.user_id] = (userAttendance[a.user_id] || 0) + (leaveVal === 0.5 ? 0.5 : 1);
      });


      // Built once instead of per employee.
      const compMap = new Map(components.map(c => [c.id, c]));
      const basicComp = components.find(c => c.name.toLowerCase() === "basic");
      const monthlyVariableComps = components.filter(c => c.is_active && c.is_monthly_input);

      for (const profile of payrollProfiles) {
        const struct = pickStructureForMonth(profile.id, runYear, runMonth)!;
        const sComps = structureComponents[struct.id] || [];
        const window = employmentWindows.get(profile.id)!;
        const activeWorkingDays = activeWorkingDatesByUser[profile.id].length;
        const noteParts: string[] = [];
        if (window.startDate > monthStartStr) {
          noteParts.push(`Joined ${format(new Date(`${window.startDate}T00:00:00`), "d MMM yyyy")}`);
        }
        if (window.endDate < monthEndStr) {
          noteParts.push(`Last working day ${format(new Date(`${window.endDate}T00:00:00`), "d MMM yyyy")}`);
        }
        const employmentNote = noteParts.length > 0
          ? `${noteParts.join(" · ")} · ${activeWorkingDays} active working days of ${workingDays}`
          : null;

        const presentDays = userAttendance[profile.id] || 0;
        const dayTotals = calculatePayrollDayTotals(
          activeWorkingDays,
          presentDays,
          userPaidLeaveDays[profile.id] || 0,
          userUnpaidLeaveDays[profile.id] || 0,
          workingDays,
        );
        const leaveDays = dayTotals.paidLeaveDays;
        const unpaidLeaveDays = dayTotals.unpaidLeaveDays;
        const absentDays = dayTotals.absentDays;


        // Find basic component value
        const basicSc = basicComp ? sComps.find(sc => sc.component_id === basicComp.id) : null;
        const basicVal = basicSc ? basicSc.value : 0;


        let totalEarnings = 0, totalDeductions = 0;
        const earnings: { name: string; amount: number }[] = [];
        const deductions: { name: string; amount: number }[] = [];

        // Structure-driven components (skip monthly_input ones — they come from monthly entries)
        let employmentLoss = 0;
        let attendanceLoss = 0;
        for (const sc of sComps) {
          const comp = compMap.get(sc.component_id);
          if (!comp || !comp.is_active || comp.is_monthly_input) continue;
          let amount = sc.value;
          if (comp.calc_type === "percent_of_basic") {
            amount = Math.round((basicVal * sc.value) / 100);
          }
          // Earnings stay at their full monthly value; separate deduction lines
          // explain service-window proration and actual unpaid time.
          if (comp.type === "earning") {
            const proration = calculateEarningProration(amount, activeWorkingDays, dayTotals.paidDays, workingDays);
            employmentLoss += proration.employmentLoss;
            attendanceLoss += proration.attendanceLoss;
            totalEarnings += amount;
            earnings.push({ name: comp.name, amount });
          } else {
            totalDeductions += amount;
            deductions.push({ name: comp.name, amount });
          }
        }


        // Monthly variable components (full amount, no proration)
        for (const comp of monthlyVariableComps) {
          const amount = Math.round(monthlyMap[`${profile.id}|${comp.id}`] || 0);

          if (amount === 0) continue;
          if (comp.type === "earning") {
            totalEarnings += amount;
            earnings.push({ name: comp.name, amount });
          } else {
            totalDeductions += amount;
            deductions.push({ name: comp.name, amount });
          }
        }

        if (employmentLoss > 0) {
          totalDeductions += employmentLoss;
          deductions.push({
            name: `Employment Period Proration (${activeWorkingDays}/${workingDays} days)`,
            amount: employmentLoss,
          });
        }

        // Split only the in-service salary loss between LWP and absence.
        const lossLines = splitLossOfPay(attendanceLoss, absentDays, unpaidLeaveDays);
        if (lossLines.unpaidLeaveLoss > 0) {
          totalDeductions += lossLines.unpaidLeaveLoss;
          deductions.push({ name: `Leave Without Pay (${unpaidLeaveDays} ${unpaidLeaveDays === 1 ? "day" : "days"})`, amount: lossLines.unpaidLeaveLoss });
        }
        if (lossLines.absentLoss > 0) {
          totalDeductions += lossLines.absentLoss;
          deductions.push({ name: "Absent Deduction", amount: lossLines.absentLoss });
        }

        const netPay = totalEarnings - totalDeductions;


        await supabase.from("payslips").upsert({
          user_id: profile.id,
          month: runMonth,
          year: runYear,
          gross_salary: struct.gross_salary,
          total_earnings: totalEarnings,
          total_deductions: totalDeductions,
          net_pay: netPay,
          working_days: activeWorkingDays,
          total_working_days: workingDays,
          employment_note: employmentNote,
          present_days: presentDays,
          leave_days: leaveDays,
          unpaid_leave_days: unpaidLeaveDays,
          absent_days: absentDays,
          earnings_breakdown: earnings,
          deductions_breakdown: deductions,
          status: "generated",
          generated_by: user?.id,
        }, { onConflict: "user_id,month,year" });
      }

      toast({ title: `Payroll generated for ${MONTHS[runMonth - 1]} ${runYear}` });
      loadPayslips();
    } catch (e: any) {
      toast({ title: "Error running payroll", description: e.message, variant: "destructive" });
    }
    setRunning(false);
  };

  // Memoised lookups so table rows don't re-scan the profile list on every render.
  const profileMap = useMemo(() => new Map(profiles.map(p => [p.id, p])), [profiles]);
  const activeProfiles = useMemo(() => profiles.filter(p => p.is_active !== false), [profiles]);
  const inactiveProfiles = useMemo(() => profiles.filter(p => p.is_active === false), [profiles]);
  const visibleProfiles = memberFilter === "active" ? activeProfiles : inactiveProfiles;

  const filteredPayslips = useMemo(() => {
    const monthStart = format(startOfMonth(new Date(histYear, histMonth - 1)), "yyyy-MM-dd");
    const monthEnd = format(endOfMonth(new Date(histYear, histMonth - 1)), "yyyy-MM-dd");
    return payslips.filter(p => {
      if (p.month !== histMonth || p.year !== histYear) return false;
      const profile = profileMap.get(p.user_id);
      // Keep the final payslip visible when an employee was deactivated mid-month.
      return !profile || profile.is_active !== false || isLastWorkingDayInMonth(profile.last_working_day, monthStart, monthEnd);
    });
  }, [payslips, histMonth, histYear, profileMap]);
  const payslipTotals = useMemo(() => filteredPayslips.reduce(
    (acc, p) => ({
      earnings: acc.earnings + Number(p.total_earnings),
      deductions: acc.deductions + Number(p.total_deductions),
      net: acc.net + Number(p.net_pay),
    }),
    { earnings: 0, deductions: 0, net: 0 },
  ), [filteredPayslips]);
  const getProfileName = (uid: string) => profileMap.get(uid)?.full_name || "Unknown";
  const getProfileEmail = (uid: string) => profileMap.get(uid)?.email || "";

  // --- Monthly variable inputs ---
  const monthlyComponents = useMemo(
    () => components.filter(c => c.is_active && c.is_monthly_input),
    [components],
  );


  const loadMonthlyInputs = async (m: number, y: number) => {
    const { data } = await supabase.from("monthly_component_inputs")
      .select("user_id, component_id, amount")
      .eq("month", m).eq("year", y);
    const map: Record<string, number> = {};
    (data || []).forEach((r: any) => { map[`${r.user_id}|${r.component_id}`] = Number(r.amount) || 0; });
    setMonthlyInputs(map);
  };

  useEffect(() => {
    if (activeTab === "monthly-inputs") loadMonthlyInputs(inputsMonth, inputsYear);
  }, [activeTab, inputsMonth, inputsYear]);

  const setInputValue = (userId: string, componentId: string, value: number) => {
    setMonthlyInputs(prev => ({ ...prev, [`${userId}|${componentId}`]: value }));
  };

  const saveMonthlyInputs = async () => {
    setSavingInputs(true);
    try {
      const rows: any[] = [];
      profiles.forEach(p => {
        monthlyComponents.forEach(c => {
          const amt = monthlyInputs[`${p.id}|${c.id}`];
          if (amt && Number(amt) !== 0) {
            rows.push({ user_id: p.id, component_id: c.id, month: inputsMonth, year: inputsYear, amount: Number(amt) });
          }
        });
      });
      // Wipe existing for this period, then insert
      await supabase.from("monthly_component_inputs").delete().eq("month", inputsMonth).eq("year", inputsYear);
      if (rows.length > 0) {
        const { error } = await supabase.from("monthly_component_inputs").insert(rows);
        if (error) throw error;
      }
      toast({ title: `Saved ${rows.length} monthly entries for ${MONTHS[inputsMonth - 1]} ${inputsYear}` });
    } catch (e: any) {
      toast({ title: "Save failed", description: e.message, variant: "destructive" });
    }
    setSavingInputs(false);
  };

  // --- Excel export for selected month ---
  const exportPayslipsExcel = async () => {

    if (filteredPayslips.length === 0) {
      toast({ title: "Nothing to export", description: "No payslips for the selected month.", variant: "destructive" });
      return;
    }
    // Collect all unique component names across selected payslips for stable columns
    const earningNames = new Set<string>();
    const deductionNames = new Set<string>();
    filteredPayslips.forEach(ps => {
      (ps.earnings_breakdown || []).forEach(e => earningNames.add(e.name));
      (ps.deductions_breakdown || []).forEach(d => deductionNames.add(d.name));
    });
    const earningCols = Array.from(earningNames);
    const deductionCols = Array.from(deductionNames);

    const rows = filteredPayslips.map(ps => {
      const row: Record<string, any> = {
        "Employee": getProfileName(ps.user_id),
        "Email": getProfileEmail(ps.user_id),
        "Month": MONTHS[ps.month - 1],
        "Year": ps.year,
        "Gross Salary (₹)": ps.gross_salary,
        "Working Days": ps.working_days,
        "Total Month Working Days": ps.total_working_days || ps.working_days,
        "Employment Period": ps.employment_note || "",
        "Present Days": ps.present_days,
        "Paid Leave Days": ps.leave_days,
        "Unpaid Leave Days": ps.unpaid_leave_days || 0,
        "Absent Days": ps.absent_days,
      };
      earningCols.forEach(name => {
        const item = (ps.earnings_breakdown || []).find(e => e.name === name);
        row[`Earning: ${name}`] = item ? item.amount : 0;
      });
      row["Total Earnings (₹)"] = ps.total_earnings;
      deductionCols.forEach(name => {
        const item = (ps.deductions_breakdown || []).find(d => d.name === name);
        row[`Deduction: ${name}`] = item ? item.amount : 0;
      });
      row["Total Deductions (₹)"] = ps.total_deductions;
      row["Net Pay (₹)"] = ps.net_pay;
      row["Status"] = ps.status;
      return row;
    });
    // xlsx is ~400kb — load it only when an export is actually requested.
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `${MONTHS[histMonth - 1]} ${histYear}`);
    XLSX.writeFile(wb, `Payslips-${MONTHS[histMonth - 1]}-${histYear}.xlsx`);

  };

  const downloadPayslipForUser = async (ps: Payslip) => {
    setDownloadingId(ps.id);
    try {
      // jspdf + html2canvas are heavy — fetch them on demand.
      const [{ downloadPayslipPdf }, { data: pr }] = await Promise.all([
        import("@/lib/payslipPdf"),
        supabase
          .from("profiles")
          .select("full_name, employee_id, designation, joined_at, bank_account_number")
          .eq("id", ps.user_id)
          .single(),
      ]);
      await downloadPayslipPdf(

        {
          month: ps.month,
          year: ps.year,
          gross_salary: Number(ps.gross_salary),
          total_earnings: Number(ps.total_earnings),
          total_deductions: Number(ps.total_deductions),
          net_pay: Number(ps.net_pay),
          working_days: ps.working_days,
          total_working_days: ps.total_working_days,
          employment_note: ps.employment_note,
          present_days: ps.present_days,
          leave_days: ps.leave_days,
          unpaid_leave_days: ps.unpaid_leave_days || 0,
          absent_days: ps.absent_days,
          earnings_breakdown: ps.earnings_breakdown || [],
          deductions_breakdown: ps.deductions_breakdown || [],
        },
        {
          name: company.name,
          address: company.address,
          phone: company.phone,
          email: company.email,
          website: company.website,
          logo_url: company.logo_url,
        },
        {
          full_name: (pr as any)?.full_name || getProfileName(ps.user_id),
          employee_id: (pr as any)?.employee_id ?? null,
          designation: (pr as any)?.designation ?? null,
          joined_at: (pr as any)?.joined_at ?? null,
          bank_account_number: (pr as any)?.bank_account_number ?? null,
        }
      );
    } catch (e: any) {
      toast({ title: "Download failed", description: e.message, variant: "destructive" });
    } finally {
      setDownloadingId(null);
    }
  };



  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <IndianRupee className="h-7 w-7 text-primary" />
        <h1 className="text-2xl font-bold font-display text-foreground">Payroll Management</h1>
      </div>

      {/* Company Info Card */}
      <div className="liquid-glass rounded-xl p-5">
        {editingCompany ? (
          <div className="space-y-4">
            <h3 className="font-semibold text-foreground">Company Information</h3>
            <div>
              <Label>Logo</Label>
              <div className="flex items-center gap-3 mt-1">
                {company.logo_url ? (
                  <div className="relative">
                    <img src={company.logo_url} alt="Logo" className="h-16 w-16 rounded-lg object-contain bg-white p-1" />
                    <button
                      type="button"
                      onClick={() => setCompany({ ...company, logo_url: null })}
                      className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <div className="h-16 w-16 rounded-lg bg-muted/40 flex items-center justify-center text-muted-foreground text-xs">No logo</div>
                )}
                <label className="cursor-pointer">
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadLogo(f); }} />
                  <span className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border text-sm hover:bg-muted/50">
                    <Upload className="h-4 w-4" /> {uploadingLogo ? "Uploading..." : "Upload Logo"}
                  </span>
                </label>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Company Name</Label><Input value={company.name} onChange={e => setCompany({ ...company, name: e.target.value })} /></div>
              <div><Label>Address</Label><Input value={company.address} onChange={e => setCompany({ ...company, address: e.target.value })} /></div>
              <div><Label>Phone</Label><Input value={company.phone} onChange={e => setCompany({ ...company, phone: e.target.value })} /></div>
              <div><Label>Email</Label><Input value={company.email} onChange={e => setCompany({ ...company, email: e.target.value })} /></div>
              <div><Label>Website</Label><Input value={company.website} onChange={e => setCompany({ ...company, website: e.target.value })} /></div>
            </div>
            <div className="flex gap-2">
              <Button onClick={saveCompany}>Save</Button>
              <Button variant="ghost" onClick={() => setEditingCompany(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              {company.logo_url && (
                <img src={company.logo_url} alt="Company logo" className="h-14 w-14 rounded-lg object-contain bg-white p-1" />
              )}
              <div>
                <h3 className="text-lg font-bold text-foreground font-display">{company.name || "Set Company Info"}</h3>
                {company.address && <p className="text-sm text-muted-foreground">{company.address}</p>}
                <div className="flex gap-4 mt-1 text-sm text-muted-foreground flex-wrap">
                  {company.phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{company.phone}</span>}
                  {company.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{company.email}</span>}
                  {company.website && <span className="flex items-center gap-1"><Globe className="h-3 w-3" />{company.website}</span>}
                </div>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setEditingCompany(true)}><Pencil className="h-4 w-4" /></Button>
          </div>
        )}
      </div>

      {/* Member Payslips Access Control */}
      <div className="liquid-glass rounded-xl p-5 flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground font-display">Lock Member Payslips</h3>
            <p className="text-sm text-muted-foreground">
              When locked, team members can't view or download their payslips. They'll see a message asking them to contact HR.
            </p>
          </div>
        </div>
        <Switch checked={payslipsLocked} onCheckedChange={togglePayslipsLock} />
      </div>


      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-muted/50 flex-wrap h-auto">
          <TabsTrigger value="structures">Salary Structures</TabsTrigger>
          <TabsTrigger value="monthly-inputs">Monthly Inputs</TabsTrigger>
          <TabsTrigger value="run">Run Payroll</TabsTrigger>
          <TabsTrigger value="history">Payroll History</TabsTrigger>
          <TabsTrigger value="report">Payslip Report</TabsTrigger>
          <TabsTrigger value="compliance">Statutory Compliance</TabsTrigger>
        </TabsList>

        {/* Salary Structures Tab */}
        <TabsContent value="structures" className="space-y-4 mt-4">
          {/* Components Accordion */}
          <div className="liquid-glass rounded-xl overflow-hidden">
            <button
              onClick={() => setShowComponentsAccordion(!showComponentsAccordion)}
              className="w-full flex items-center justify-between p-4 text-left"
            >
              <span className="font-semibold text-foreground flex items-center gap-2">
                {showComponentsAccordion ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                Salary Components
              </span>
              <Button size="sm" variant="outline" onClick={e => { e.stopPropagation(); setCompForm({ name: "", type: "earning", calc_type: "fixed", default_value: 0, is_monthly_input: false }); setEditCompId(null); setShowCompDialog(true); }}>
                <Plus className="h-4 w-4 mr-1" /> Add
              </Button>
            </button>
            {showComponentsAccordion && (
              <div className="px-4 pb-4 space-y-2">
                {components.map(c => (
                  <div key={c.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                    <div>
                      <span className="font-medium text-foreground">{c.name}</span>
                      <span className="text-xs text-muted-foreground ml-2">
                        {c.type === "earning" ? "Earning" : "Deduction"}
                        {c.calc_type === "percent_of_basic" && " · % of Basic"}
                      </span>
                      {c.is_monthly_input && (
                        <Badge variant="outline" className="ml-2 text-amber-400 border-amber-400/30 bg-amber-400/10 text-[10px]">Monthly variable</Badge>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" onClick={() => { setCompForm({ name: c.name, type: c.type, calc_type: c.calc_type, default_value: c.default_value, is_monthly_input: c.is_monthly_input }); setEditCompId(c.id); setShowCompDialog(true); }}>
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => deleteComponent(c.id)}>
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
                {components.length === 0 && <p className="text-sm text-muted-foreground">No components yet. Add earnings and deductions.</p>}
              </div>
            )}
          </div>

          {/* Active / Inactive switch — keeps structure management tidy */}
          <div className="liquid-glass rounded-xl p-1.5 inline-flex gap-1">
            {([
              { key: "active", label: "Active", count: activeProfiles.length },
              { key: "inactive", label: "Inactive", count: inactiveProfiles.length },
            ] as const).map(opt => (
              <button
                key={opt.key}
                onClick={() => setMemberFilter(opt.key)}
                className={
                  "px-4 py-1.5 rounded-lg text-sm font-medium transition-colors " +
                  (memberFilter === opt.key
                    ? "bg-primary/15 text-primary border border-primary/40"
                    : "text-muted-foreground hover:text-foreground border border-transparent")
                }
              >
                {opt.label}
                <span className="ml-2 text-[11px] tabular-nums opacity-80">{opt.count}</span>
              </button>
            ))}
          </div>

          {/* Employee Salary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleProfiles.map(p => {
              const revs = structures[p.id] || [];
              const latest = revs[0];
              return (
                <button
                  key={p.id}
                  onClick={() => openStructure(p.id, latest?.id ?? null)}
                  className="liquid-glass rounded-xl p-4 text-left hover:border-primary/50 transition-colors w-full"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground truncate">{p.full_name}</p>
                      <p className="text-xs text-muted-foreground truncate">{p.email}</p>
                      {p.is_active === false && (
                        <Badge variant="outline" className="mt-1 text-destructive border-destructive/30 bg-destructive/10 text-[10px]">
                          Inactive
                        </Badge>
                      )}
                      {latest && (
                        <p className="text-[11px] text-muted-foreground mt-1">
                          Effective from {format(new Date(latest.effective_from + "T00:00:00"), "MMM yyyy")}
                          {revs.length > 1 && <span> · {revs.length} revisions</span>}
                        </p>
                      )}
                    </div>
                    {latest ? (
                      <Badge variant="outline" className="text-green-400 border-green-400/30 bg-green-400/10 text-sm shrink-0">
                        ₹{Number(latest.gross_salary).toLocaleString("en-IN")}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground shrink-0">Not Set</Badge>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          {visibleProfiles.length === 0 && (
            <div className="liquid-glass rounded-xl p-8 text-center text-sm text-muted-foreground">
              {memberFilter === "active"
                ? "No active team members."
                : "No inactive team members — everyone is currently active."}
            </div>
          )}
        </TabsContent>


        {/* Monthly Inputs Tab */}
        <TabsContent value="monthly-inputs" className="space-y-4 mt-4">
          <div className="liquid-glass rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap gap-4 items-end justify-between">
              <div className="flex gap-3 items-end flex-wrap">
                <div>
                  <Label>Month</Label>
                  <Select value={String(inputsMonth)} onValueChange={v => setInputsMonth(Number(v))}>
                    <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MONTHS.map((m, i) => <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Year</Label>
                  <Input type="number" className="w-28" value={inputsYear} onChange={e => setInputsYear(Number(e.target.value))} />
                </div>
              </div>
              <Button onClick={saveMonthlyInputs} disabled={savingInputs || monthlyComponents.length === 0}>
                <Save className="h-4 w-4 mr-2" /> {savingInputs ? "Saving..." : "Save Entries"}
              </Button>
            </div>

            {monthlyComponents.length === 0 ? (
              <div className="text-sm text-muted-foreground p-4 rounded-md bg-muted/30">
                No monthly variable components configured. Mark a component as <span className="font-semibold text-foreground">Monthly variable input</span> from the Salary Structures tab to enter per-employee amounts here every month.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40">
                    <tr>
                      <th className="text-left p-3 font-medium text-muted-foreground sticky left-0 bg-muted/40">Employee</th>
                      {monthlyComponents.map(c => (
                        <th key={c.id} className="text-right p-3 font-medium text-muted-foreground whitespace-nowrap">
                          {c.name}
                          <span className="block text-[10px] font-normal text-muted-foreground/70">{c.type === "earning" ? "Earning" : "Deduction"}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {profiles.map(p => (
                      <tr key={p.id} className="border-t border-border hover:bg-muted/20">
                        <td className="p-3 sticky left-0 bg-background/80">
                          <p className="font-medium text-foreground">{p.full_name}</p>
                          <p className="text-xs text-muted-foreground">{p.email}</p>
                        </td>
                        {monthlyComponents.map(c => (
                          <td key={c.id} className="p-2">
                            <Input
                              type="number"
                              className="w-28 text-right tabular-nums"
                              value={monthlyInputs[`${p.id}|${c.id}`] ?? ""}
                              onChange={e => setInputValue(p.id, c.id, Number(e.target.value))}
                              placeholder="0"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Leave a field blank or 0 if the employee does not receive that component this month. Remember to <span className="font-semibold text-foreground">Save Entries</span> before running payroll for {MONTHS[inputsMonth - 1]} {inputsYear}.
            </p>
          </div>
        </TabsContent>

        {/* Run Payroll Tab */}
        <TabsContent value="run" className="space-y-4 mt-4">
          <div className="liquid-glass rounded-xl p-6 space-y-4">
            <h3 className="font-semibold text-foreground">Generate Payroll</h3>
            <div className="flex gap-4 flex-wrap items-end">
              <div>
                <Label>Month</Label>
                <Select value={String(runMonth)} onValueChange={v => setRunMonth(Number(v))}>
                  <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m, i) => <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Year</Label>
                <Input type="number" className="w-28" value={runYear} onChange={e => setRunYear(Number(e.target.value))} />
              </div>
              <Button onClick={runPayroll} disabled={running}>
                <Play className="h-4 w-4 mr-2" /> {running ? "Generating..." : "Run Payroll"}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              This will generate payslips for employees with configured salary structures ({Object.keys(structures).length} employees). Mid-month joiners and exits are prorated from their service dates; existing payslips are not changed.
            </p>
          </div>
        </TabsContent>

        {/* History Tab */}
        <TabsContent value="history" className="space-y-4 mt-4">
          <div className="flex gap-4 flex-wrap items-end">
            <div>
              <Label>Month</Label>
              <Select value={String(histMonth)} onValueChange={v => setHistMonth(Number(v))}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MONTHS.map((m, i) => <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Year</Label>
              <Input type="number" className="w-28" value={histYear} onChange={e => setHistYear(Number(e.target.value))} />
            </div>
          </div>

          {filteredPayslips.length === 0 ? (
            <div className="liquid-glass rounded-xl p-8 text-center text-muted-foreground">No payslips for this period.</div>
          ) : (
            <div className="space-y-3">
              {filteredPayslips.map(ps => (
                <div key={ps.id} className="liquid-glass rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-foreground">{getProfileName(ps.user_id)}</p>
                    <p className="text-xs text-muted-foreground">{getProfileEmail(ps.user_id)}</p>
                    {ps.employment_note && <p className="text-xs text-primary mt-1">{ps.employment_note}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-green-400">₹{ps.net_pay.toLocaleString("en-IN")}</p>
                    <p className="text-xs text-muted-foreground">Net Pay</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Payslip Report Tab */}
        <TabsContent value="report" className="space-y-4 mt-4">
          <div className="liquid-glass rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap gap-4 items-end justify-between">
              <div className="flex gap-3 items-end flex-wrap">
                <div>
                  <Label>Month</Label>
                  <Select value={String(histMonth)} onValueChange={v => setHistMonth(Number(v))}>
                    <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MONTHS.map((m, i) => <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Year</Label>
                  <Input type="number" className="w-28" value={histYear} onChange={e => setHistYear(Number(e.target.value))} />
                </div>
              </div>
              <Button onClick={exportPayslipsExcel} disabled={filteredPayslips.length === 0}>
                <FileSpreadsheet className="h-4 w-4 mr-2" /> Download Excel
              </Button>
            </div>

            {filteredPayslips.length === 0 ? (
              <div className="text-center text-muted-foreground p-8">No payslips for {MONTHS[histMonth - 1]} {histYear}. Run payroll first.</div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40">
                    <tr className="text-muted-foreground">
                      <th className="text-left p-3 font-medium">Employee</th>
                      <th className="text-right p-3 font-medium">Gross</th>
                      <th className="text-right p-3 font-medium">Days (P / L / A)</th>
                      <th className="text-right p-3 font-medium">Earnings</th>
                      <th className="text-right p-3 font-medium">Deductions</th>
                      <th className="text-right p-3 font-medium">Net Pay</th>
                      <th className="text-right p-3 font-medium">Payslip</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPayslips.map(ps => (
                      <tr key={ps.id} className="border-t border-border hover:bg-muted/20">
                        <td className="p-3">
                          <p className="font-medium text-foreground">{getProfileName(ps.user_id)}</p>
                          <p className="text-xs text-muted-foreground">{getProfileEmail(ps.user_id)}</p>
                          {ps.employment_note && <p className="text-xs text-primary mt-1">{ps.employment_note}</p>}
                        </td>
                        <td className="p-3 text-right tabular-nums">₹{ps.gross_salary.toLocaleString("en-IN")}</td>
                        <td className="p-3 text-right tabular-nums text-xs text-muted-foreground">
                          {ps.present_days} / {ps.leave_days} / {ps.absent_days}
                          {ps.total_working_days && ps.total_working_days !== ps.working_days && (
                            <span className="block text-[10px] text-primary mt-1">{ps.working_days} active of {ps.total_working_days}</span>
                          )}
                        </td>
                        <td className="p-3 text-right tabular-nums">₹{ps.total_earnings.toLocaleString("en-IN")}</td>
                        <td className="p-3 text-right tabular-nums text-destructive">₹{ps.total_deductions.toLocaleString("en-IN")}</td>
                        <td className="p-3 text-right tabular-nums font-semibold text-green-400">₹{ps.net_pay.toLocaleString("en-IN")}</td>
                        <td className="p-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => downloadPayslipForUser(ps)}
                            disabled={downloadingId === ps.id}
                            title="Download payslip PDF"
                          >
                            {downloadingId === ps.id
                              ? <Loader2 className="h-4 w-4 animate-spin" />
                              : <FileDown className="h-4 w-4" />}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-muted/30 font-semibold">
                    <tr className="border-t border-border">
                      <td className="p-3 text-right" colSpan={3}>Totals</td>
                      <td className="p-3 text-right tabular-nums">₹{payslipTotals.earnings.toLocaleString("en-IN")}</td>
                      <td className="p-3 text-right tabular-nums text-destructive">₹{payslipTotals.deductions.toLocaleString("en-IN")}</td>
                      <td className="p-3 text-right tabular-nums text-green-400">₹{payslipTotals.net.toLocaleString("en-IN")}</td>

                      <td className="p-3" />

                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="compliance" className="space-y-4 mt-4">
          <Suspense fallback={<div className="flex items-center justify-center py-12 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>}>
            <StatutoryCompliance />
          </Suspense>

        </TabsContent>
      </Tabs>

      {/* Component Dialog */}
      <Dialog open={showCompDialog} onOpenChange={setShowCompDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editCompId ? "Edit" : "Add"} Salary Component</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Name</Label><Input value={compForm.name} onChange={e => setCompForm({ ...compForm, name: e.target.value })} /></div>
            <div>
              <Label>Type</Label>
              <Select value={compForm.type} onValueChange={v => setCompForm({ ...compForm, type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="earning">Earning</SelectItem>
                  <SelectItem value="deduction">Deduction</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Calculation</Label>
              <Select value={compForm.calc_type} onValueChange={v => setCompForm({ ...compForm, calc_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed">Fixed Amount (₹)</SelectItem>
                  <SelectItem value="percent_of_basic">% of Basic</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Default Value</Label><Input type="number" value={compForm.default_value} onChange={e => setCompForm({ ...compForm, default_value: Number(e.target.value) })} /></div>
            <label className="flex items-start gap-2 cursor-pointer rounded-md border border-border p-3 bg-muted/30">
              <Checkbox checked={compForm.is_monthly_input} onCheckedChange={v => setCompForm({ ...compForm, is_monthly_input: !!v })} />
              <div className="text-sm">
                <p className="font-medium text-foreground">Monthly variable input</p>
                <p className="text-xs text-muted-foreground">Amount is entered manually for each team member every month (e.g. Incentive, Bonus, Overtime). It will not appear in the salary structure.</p>
              </div>
            </label>
            <Button onClick={saveComponent} className="w-full">Save Component</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Structure Dialog */}
      <Dialog open={!!editStructUserId} onOpenChange={v => { if (!v) { setEditStructUserId(null); setEditingRevisionId(null); } }}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Salary Structure — {profiles.find(p => p.id === editStructUserId)?.full_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {/* Revision history */}
            {editStructUserId && (structures[editStructUserId] || []).length > 0 && (
              <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Revision history</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openStructure(editStructUserId!, null)}
                  >
                    <Plus className="h-3 w-3 mr-1" /> New revision
                  </Button>
                </div>
                <div className="space-y-1">
                  {(structures[editStructUserId] || []).map((r) => {
                    const active = editingRevisionId === r.id;
                    return (
                      <div key={r.id} className={`flex items-center justify-between rounded-md px-2 py-1.5 text-sm ${active ? "bg-primary/15 border border-primary/40" : "hover:bg-muted/40"}`}>
                        <button
                          type="button"
                          className="flex-1 text-left"
                          onClick={() => openStructure(editStructUserId!, r.id)}
                        >
                          <span className="font-medium text-foreground">
                            {format(new Date(r.effective_from + "T00:00:00"), "MMM yyyy")} onwards
                          </span>
                          <span className="ml-2 text-muted-foreground">
                            ₹{Number(r.gross_salary).toLocaleString("en-IN")}
                          </span>
                        </button>
                        <Button size="icon" variant="ghost" onClick={() => deleteRevision(r.id)} title="Delete revision">
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Past payslips already generated won't change — they store their own snapshot.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Effective From (Month)</Label>
                <Select value={String(structEffectiveMonth)} onValueChange={v => setStructEffectiveMonth(Number(v))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m, i) => <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Year</Label>
                <Input type="number" value={structEffectiveYear} onChange={e => setStructEffectiveYear(Number(e.target.value))} />
              </div>
            </div>

            <div>
              <Label>Gross Salary (₹/month)</Label>
              <Input type="number" value={structGross} onChange={e => setStructGross(Number(e.target.value))} />
            </div>
            <div>
              <h4 className="font-semibold text-foreground mb-3">Components</h4>
              <div className="space-y-3">
                {components.filter(c => c.is_active && !c.is_monthly_input).map(c => (
                  <div key={c.id} className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-foreground">{c.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.type === "earning" ? "Earning" : "Deduction"}
                        {c.calc_type === "percent_of_basic" && " · % of Basic"}
                      </p>
                    </div>
                    <Input
                      type="number"
                      className="w-28 text-right"
                      value={structCompValues[c.id] || 0}
                      onChange={e => setStructCompValues({ ...structCompValues, [c.id]: Number(e.target.value) })}
                      placeholder={c.calc_type === "percent_of_basic" ? "%" : "₹"}
                    />
                  </div>
                ))}
              </div>
            </div>
            <Button onClick={saveStructure} className="w-full gradient-primary text-primary-foreground">
              {editingRevisionId ? "Update Revision" : "Save New Revision"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
