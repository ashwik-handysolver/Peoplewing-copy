import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AlertTriangle, Download, FileSpreadsheet, Info, Landmark, ShieldCheck, BookOpenCheck } from "lucide-react";
import { toast } from "sonner";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

type Payslip = {
  id: string;
  user_id: string;
  month: number;
  year: number;
  gross_salary: number;
  total_earnings: number;
  total_deductions: number;
  net_pay: number;
  working_days: number;
  present_days: number;
  leave_days: number;
  absent_days: number;
  earnings_breakdown: any;
  deductions_breakdown: any;
  status: string;
};

type Profile = {
  id: string;
  full_name: string | null;
  employee_id: string | null;
  uan_number: string | null;
  pf_number: string | null;
  esi_ip_number: string | null;
  pan: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  designation: string | null;
  joined_at: string | null;
};

const EPS_CAP = 15000;

function pickBasic(breakdown: any): number {
  if (!breakdown || typeof breakdown !== "object") return 0;
  const entries = Array.isArray(breakdown) ? breakdown : Object.entries(breakdown).map(([name, amount]) => ({ name, amount }));
  for (const e of entries as any[]) {
    const name = (e.name || "").toString().toLowerCase();
    if (name.includes("basic")) return Number(e.amount) || 0;
  }
  return 0;
}

function pickDeduction(breakdown: any, key: string): number {
  if (!breakdown || typeof breakdown !== "object") return 0;
  const entries = Array.isArray(breakdown) ? breakdown : Object.entries(breakdown).map(([name, amount]) => ({ name, amount }));
  for (const e of entries as any[]) {
    const name = (e.name || "").toString().toLowerCase();
    if (name.includes(key)) return Number(e.amount) || 0;
  }
  return 0;
}

function downloadFile(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function csvCell(v: any): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function toCSV(rows: (string | number | null | undefined)[][]): string {
  return rows.map(r => r.map(csvCell).join(",")).join("\n");
}

export default function StatutoryCompliance() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [loading, setLoading] = useState(false);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});

  const years = useMemo(() => {
    const y = now.getFullYear();
    return [y - 2, y - 1, y, y + 1];
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data: ps } = await supabase
        .from("payslips")
        .select("*")
        .eq("month", month)
        .eq("year", year);
      const list = (ps || []) as Payslip[];
      setPayslips(list);

      if (list.length > 0) {
        const ids = Array.from(new Set(list.map(p => p.user_id)));
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name, employee_id, uan_number, pf_number, esi_ip_number, pan, bank_account_number, bank_ifsc, designation, joined_at")
          .in("id", ids);
        const map: Record<string, Profile> = {};
        (profs || []).forEach((p: any) => { map[p.id] = p; });
        setProfiles(map);
      } else {
        setProfiles({});
      }
      setLoading(false);
    })();
  }, [month, year]);

  const locked = payslips.length > 0 && payslips.every(p => p.status === "approved" || p.status === "locked" || p.status === "paid");
  const hasData = payslips.length > 0;

  const periodLabel = `${MONTHS[month - 1]} ${year}`;
  const fileTag = `${year}-${String(month).padStart(2, "0")}`;

  // ----- PF ECR (.txt) -----
  const downloadPfEcr = () => {
    const SEP = "#~#";
    const lines: string[] = [];
    for (const p of payslips) {
      const prof = profiles[p.user_id];
      const basic = pickBasic(p.earnings_breakdown);
      const epfWages = Math.round(basic);
      const epsWages = Math.min(epfWages, EPS_CAP);
      const edliWages = Math.min(epfWages, EPS_CAP);
      const epfContribution = Math.round(epfWages * 0.12);
      const epsContribution = Math.round(epsWages * 0.0833);
      const epfErShare = epfContribution - epsContribution;
      const ncpDays = Math.max(0, (p.working_days || 0) - (p.present_days || 0) - (p.leave_days || 0));
      const row = [
        prof?.uan_number || "",
        (prof?.full_name || "").toUpperCase(),
        Math.round(Number(p.gross_salary) || 0),
        epfWages,
        epsWages,
        edliWages,
        epfContribution,
        epsContribution,
        epfErShare,
        0, // EPF/EPS difference
        ncpDays,
        0, // Refund of Advances
      ].join(SEP);
      lines.push(row);
    }
    if (lines.length === 0) { toast.error("No payroll data to export."); return; }
    downloadFile(`PF_ECR_${fileTag}.txt`, lines.join("\n"), "text/plain");
    toast.success("PF ECR file downloaded.");
  };

  // ----- ESI Return (.csv) -----
  const downloadEsiReturn = () => {
    const rows: any[][] = [["IP Number", "IP Name", "No of Days", "Total Monthly Wages", "Reason Code", "Last Working Day"]];
    for (const p of payslips) {
      const prof = profiles[p.user_id];
      const days = (p.present_days || 0) + (p.leave_days || 0);
      rows.push([
        prof?.esi_ip_number || "",
        (prof?.full_name || "").toUpperCase(),
        days,
        Math.round(Number(p.gross_salary) || 0),
        0,
        "",
      ]);
    }
    if (rows.length <= 1) { toast.error("No payroll data to export."); return; }
    downloadFile(`ESI_Return_${fileTag}.csv`, toCSV(rows), "text/csv");
    toast.success("ESI return file downloaded.");
  };

  // ----- Form A: Employee Register -----
  const downloadFormA = () => {
    const rows: any[][] = [["S.No", "Employee ID", "Name", "Designation", "Date of Joining", "UAN", "PF Number", "ESI IP Number", "PAN", "Bank A/C", "IFSC"]];
    const uniqIds = Array.from(new Set(payslips.map(p => p.user_id)));
    uniqIds.forEach((id, idx) => {
      const pr = profiles[id];
      rows.push([
        idx + 1,
        pr?.employee_id || "",
        pr?.full_name || "",
        pr?.designation || "",
        pr?.joined_at || "",
        pr?.uan_number || "",
        pr?.pf_number || "",
        pr?.esi_ip_number || "",
        pr?.pan || "",
        pr?.bank_account_number || "",
        pr?.bank_ifsc || "",
      ]);
    });
    if (rows.length <= 1) { toast.error("No employees to export."); return; }
    downloadFile(`Form_A_Employee_Register_${fileTag}.csv`, toCSV(rows), "text/csv");
  };

  // ----- Form B: Wage Register -----
  const downloadFormB = () => {
    const rows: any[][] = [["S.No", "Employee ID", "Name", "Working Days", "Present", "Leave", "Absent", "Gross Wages", "Total Earnings", "Total Deductions", "Net Pay", "Period"]];
    payslips.forEach((p, idx) => {
      const pr = profiles[p.user_id];
      rows.push([
        idx + 1,
        pr?.employee_id || "",
        pr?.full_name || "",
        p.working_days || 0,
        p.present_days || 0,
        p.leave_days || 0,
        p.absent_days || 0,
        Math.round(Number(p.gross_salary) || 0),
        Math.round(Number(p.total_earnings) || 0),
        Math.round(Number(p.total_deductions) || 0),
        Math.round(Number(p.net_pay) || 0),
        periodLabel,
      ]);
    });
    if (rows.length <= 1) { toast.error("No payroll data to export."); return; }
    downloadFile(`Form_B_Wage_Register_${fileTag}.csv`, toCSV(rows), "text/csv");
  };

  // ----- Form C: Loan / Recovery Register -----
  const downloadFormC = () => {
    const rows: any[][] = [["S.No", "Employee ID", "Name", "PF Deduction", "ESI Deduction", "PT", "TDS", "Loan/Advance Recovery", "Other Deductions", "Total Deductions", "Period"]];
    payslips.forEach((p, idx) => {
      const pr = profiles[p.user_id];
      const pf = pickDeduction(p.deductions_breakdown, "pf") + pickDeduction(p.deductions_breakdown, "provident");
      const esi = pickDeduction(p.deductions_breakdown, "esi");
      const pt = pickDeduction(p.deductions_breakdown, "professional") || pickDeduction(p.deductions_breakdown, "pt");
      const tds = pickDeduction(p.deductions_breakdown, "tds") || pickDeduction(p.deductions_breakdown, "tax");
      const loan = pickDeduction(p.deductions_breakdown, "loan") + pickDeduction(p.deductions_breakdown, "advance");
      const total = Number(p.total_deductions) || 0;
      const other = Math.max(0, total - pf - esi - pt - tds - loan);
      rows.push([
        idx + 1,
        pr?.employee_id || "",
        pr?.full_name || "",
        Math.round(pf),
        Math.round(esi),
        Math.round(pt),
        Math.round(tds),
        Math.round(loan),
        Math.round(other),
        Math.round(total),
        periodLabel,
      ]);
    });
    if (rows.length <= 1) { toast.error("No payroll data to export."); return; }
    downloadFile(`Form_C_Recovery_Register_${fileTag}.csv`, toCSV(rows), "text/csv");
  };

  const Empty = () => (
    <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
      <AlertTriangle className="h-5 w-5 mt-0.5 shrink-0" />
      <div>
        <div className="font-medium">No locked payroll for {periodLabel}</div>
        <div className="text-amber-200/80">Please process and lock this month's payroll before generating compliance reports.</div>
      </div>
    </div>
  );

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" /> Statutory Compliance
            </h3>
            <p className="text-sm text-muted-foreground">Generate PF, ESI and statutory register exports for filing.</p>
          </div>
          <div className="flex items-center gap-2">
            <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                {MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent>
                {years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {loading ? (
          <div className="text-sm text-muted-foreground">Loading payroll for {periodLabel}…</div>
        ) : !hasData ? (
          <Empty />
        ) : (
          <>
            {!locked && (
              <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <Info className="h-4 w-4 mt-0.5" />
                Some payslips for {periodLabel} are still in draft. Lock the payroll for accurate filing.
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-3">
              {/* PF Card */}
              <Card className="p-5 liquid-glass space-y-3">
                <div className="flex items-center gap-2">
                  <Landmark className="h-5 w-5 text-primary" />
                  <h4 className="font-semibold">Provident Fund (PF)</h4>
                </div>
                <p className="text-xs text-muted-foreground">
                  ECR (Electronic Challan-cum-Return) file in EPFO pipe-delimited format for {periodLabel}.
                </p>
                <div className="text-xs text-muted-foreground">
                  Employees: <span className="text-foreground font-medium">{payslips.length}</span>
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button onClick={downloadPfEcr} className="w-full">
                      <Download className="h-4 w-4 mr-2" /> Download Monthly PF ECR (.txt)
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Upload this file directly to the EPFO Unified Portal to generate your challan.</TooltipContent>
                </Tooltip>
              </Card>

              {/* ESI Card */}
              <Card className="p-5 liquid-glass space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  <h4 className="font-semibold">Employee State Insurance (ESI)</h4>
                </div>
                <p className="text-xs text-muted-foreground">
                  Monthly contribution return mapped to ESIC portal upload specs.
                </p>
                <div className="text-xs text-muted-foreground">
                  Employees: <span className="text-foreground font-medium">{payslips.length}</span>
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button onClick={downloadEsiReturn} className="w-full">
                      <Download className="h-4 w-4 mr-2" /> Download ESI Return File (.csv)
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Upload this CSV to the ESIC portal under "Monthly Contribution → File Monthly Contributions".</TooltipContent>
                </Tooltip>
              </Card>

              {/* Statutory Registers Card */}
              <Card className="p-5 liquid-glass space-y-3">
                <div className="flex items-center gap-2">
                  <BookOpenCheck className="h-5 w-5 text-primary" />
                  <h4 className="font-semibold">Statutory Registers</h4>
                </div>
                <p className="text-xs text-muted-foreground">
                  Legal compliance registers pre-filled from this month's payroll data.
                </p>
                <div className="space-y-2 pt-1">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="outline" onClick={downloadFormA} className="w-full justify-start">
                        <FileSpreadsheet className="h-4 w-4 mr-2" /> Form A — Employee Register
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Maintained under Labour Welfare / Shops & Establishment Act.</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="outline" onClick={downloadFormB} className="w-full justify-start">
                        <FileSpreadsheet className="h-4 w-4 mr-2" /> Form B — Wage Register
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Wage register required under the Minimum Wages Act / Payment of Wages Act.</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="outline" onClick={downloadFormC} className="w-full justify-start">
                        <FileSpreadsheet className="h-4 w-4 mr-2" /> Form C — Loan / Recovery Register
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Register of deductions, advances and recoveries.</TooltipContent>
                  </Tooltip>
                </div>
              </Card>
            </div>
          </>
        )}
      </div>
    </TooltipProvider>
  );
}
