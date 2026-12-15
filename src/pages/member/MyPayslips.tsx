import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Download, FileText, IndianRupee, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

interface Payslip {
  id: string;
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

interface CompanyInfo {
  name: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  logo_url: string | null;
}

interface ProfileInfo {
  full_name: string;
  employee_id: string | null;
  designation: string | null;
  joined_at: string | null;
  bank_account_number: string | null;
}

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function numberToWords(n: number): string {
  if (n === 0) return "Zero Rupees Only";
  const ones = ["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];
  const tens = ["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
  const scales = ["","Thousand","Lakh","Crore"];

  function chunk(num: number): string {
    if (num === 0) return "";
    if (num < 20) return ones[num] + " ";
    if (num < 100) return tens[Math.floor(num / 10)] + " " + ones[num % 10] + " ";
    return ones[Math.floor(num / 100)] + " Hundred " + chunk(num % 100);
  }

  // Indian numbering
  const parts: number[] = [];
  parts.push(n % 1000); n = Math.floor(n / 1000);
  while (n > 0) { parts.push(n % 100); n = Math.floor(n / 100); }

  let result = "";
  for (let i = parts.length - 1; i >= 0; i--) {
    if (parts[i] > 0) result += chunk(parts[i]) + scales[i] + " ";
  }
  return result.trim() + " Rupees Only";
}

export default function MyPayslips() {
  const { user } = useAuth();
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [selected, setSelected] = useState<Payslip | null>(null);
  const [company, setCompany] = useState<CompanyInfo>({ name: "", address: "", phone: "", email: "", website: "", logo_url: null });
  const [profile, setProfile] = useState<ProfileInfo>({ full_name: "", employee_id: null, designation: null, joined_at: null, bank_account_number: null });
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const payslipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    loadData();
  }, [user]);

  const loadData = async () => {
    const lockRes = await supabase.from("app_settings" as any).select("value").eq("key", "payslips_locked").maybeSingle();
    const isLocked = Boolean((lockRes.data as any)?.value);
    setLocked(isLocked);
    if (isLocked) {
      setLoading(false);
      return;
    }
    const [psRes, coRes, prRes] = await Promise.all([
      supabase.from("payslips").select("*").eq("user_id", user!.id).order("year", { ascending: false }).order("month", { ascending: false }),
      supabase.from("company_info").select("*").limit(1),
      supabase.from("profiles").select("full_name, employee_id, designation, joined_at, bank_account_number").eq("id", user!.id).single()
    ]);
    if (psRes.data) setPayslips(psRes.data as any);
    if (coRes.data?.[0]) {
      const c = coRes.data[0] as any;
      setCompany({ name: c.name, address: c.address, phone: c.phone, email: c.email, website: c.website, logo_url: c.logo_url ?? null });
    }
    if (prRes.data) setProfile(prRes.data as any);
    setLoading(false);
  };

  const downloadPDF = async () => {
    if (!payslipRef.current) return;
    // Ensure web fonts are fully loaded — html2canvas collapses spaces when
    // custom fonts aren't ready at capture time.
    if ((document as any).fonts?.ready) {
      try { await (document as any).fonts.ready; } catch {}
    }
    // Inject a temporary style that normalizes letter/word spacing inside the
    // payslip during capture (html2canvas mis-measures some custom-font glyphs
    // and drops spaces between words like "MedicalAllowance").
    const node = payslipRef.current;
    const styleEl = document.createElement("style");
    styleEl.setAttribute("data-pdf-fix", "1");
    styleEl.textContent = `
      [data-payslip-pdf], [data-payslip-pdf] * {
        letter-spacing: normal !important;
        word-spacing: normal !important;
        font-feature-settings: normal !important;
        font-kerning: none !important;
        font-family: Arial, Helvetica, sans-serif !important;
      }
    `;
    const hadAttr = node.hasAttribute("data-payslip-pdf");
    if (!hadAttr) node.setAttribute("data-payslip-pdf", "");
    document.head.appendChild(styleEl);
    // Force reflow so styles apply before capture
    void node.offsetHeight;

    try {
      const canvas = await html2canvas(node, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
        letterRendering: true,
      } as any);
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const w = pdf.internal.pageSize.getWidth();
      const h = (canvas.height * w) / canvas.width;
      pdf.addImage(imgData, "PNG", 0, 0, w, h);
      pdf.save(`Payslip_${MONTHS[selected!.month - 1]}_${selected!.year}.pdf`);
    } finally {
      styleEl.remove();
      if (!hadAttr) node.removeAttribute("data-payslip-pdf");
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <IndianRupee className="h-7 w-7 text-primary" />
        <h1 className="text-2xl font-bold font-display text-foreground">My Payslips</h1>
      </div>

      {locked ? (
        <div className="liquid-glass rounded-xl p-12 text-center">
          <div className="h-14 w-14 mx-auto rounded-full bg-primary/10 text-primary flex items-center justify-center mb-4">
            <Lock className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-semibold font-display text-foreground mb-1">Payslips are currently unavailable</h2>
          <p className="text-muted-foreground">Please connect with HR for payslips.</p>
        </div>
      ) : payslips.length === 0 ? (
        <div className="liquid-glass rounded-xl p-12 text-center">
          <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground">No payslips available yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Payslip List */}
          {!selected && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {payslips.map(ps => (
                <button
                  key={ps.id}
                  onClick={() => setSelected(ps)}
                  className="liquid-glass rounded-xl p-4 text-left hover:border-primary/50 transition-colors w-full"
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-semibold text-foreground">{MONTHS[ps.month - 1]} {ps.year}</p>
                    <Badge variant="outline" className={ps.status === "paid" ? "text-green-400 border-green-400/30" : "text-yellow-400 border-yellow-400/30"}>
                      {ps.status}
                    </Badge>
                  </div>
                  <p className="text-lg font-bold text-green-400">₹{ps.net_pay.toLocaleString("en-IN")}</p>
                  <p className="text-xs text-muted-foreground">Net Pay</p>
                </button>
              ))}
            </div>
          )}

          {/* Payslip Detail / PDF Preview */}
          {selected && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Button variant="ghost" onClick={() => setSelected(null)}>← Back</Button>
                <Button onClick={downloadPDF}><Download className="h-4 w-4 mr-2" /> Download PDF</Button>
              </div>

              <div ref={payslipRef} className="max-w-2xl mx-auto rounded-xl overflow-hidden" style={{ background: "#ffffff", color: "#1f2937", padding: "32px", fontFamily: "Inter, Arial, sans-serif", border: "1px solid #e5e7eb" }}>
                {/* Header */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 20, paddingBottom: 16, borderBottom: "2px solid #1f2937" }}>
                  {company.logo_url ? (
                    <img src={company.logo_url} alt="Company logo" crossOrigin="anonymous" style={{ height: 64, width: 64, objectFit: "contain" }} />
                  ) : <div style={{ width: 64 }} />}
                  <div style={{ textAlign: "center", flex: 1 }}>
                    <h2 style={{ fontSize: 20, fontWeight: 700, color: "#111827", margin: 0, letterSpacing: 0.3 }}>{company.name || "Company"}</h2>
                    {company.address && <p style={{ fontSize: 11, color: "#4b5563", margin: "4px 0 0" }}>{company.address}</p>}
                    <p style={{ fontSize: 10, color: "#6b7280", margin: "2px 0 0" }}>
                      {[company.phone, company.email, company.website].filter(Boolean).join("  |  ")}
                    </p>
                  </div>
                  <div style={{ width: 64 }} />
                </div>

                <div style={{ background: "#f3f4f6", borderRadius: 4, padding: "10px 16px", textAlign: "center", marginBottom: 20, border: "1px solid #e5e7eb" }}>
                  <h3 style={{ fontSize: 13, fontWeight: 600, color: "#111827", margin: 0, letterSpacing: 0.5 }}>
                    PAYSLIP FOR THE MONTH OF {MONTHS[selected.month - 1].toUpperCase()} {selected.year}
                  </h3>
                </div>

                {/* Employee Info */}
                <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 16, fontSize: 12, border: "1px solid #e5e7eb" }}>
                  <tbody>
                    <tr>
                      <td style={{ padding: "8px 12px", background: "#f9fafb", color: "#6b7280", width: "20%", borderBottom: "1px solid #e5e7eb" }}>Name</td>
                      <td style={{ padding: "8px 12px", color: "#111827", borderBottom: "1px solid #e5e7eb", borderRight: "1px solid #e5e7eb" }}>{profile.full_name}</td>
                      <td style={{ padding: "8px 12px", background: "#f9fafb", color: "#6b7280", width: "20%", borderBottom: "1px solid #e5e7eb" }}>Employee ID</td>
                      <td style={{ padding: "8px 12px", color: "#111827", borderBottom: "1px solid #e5e7eb" }}>{profile.employee_id || "-"}</td>
                    </tr>
                    <tr>
                      <td style={{ padding: "8px 12px", background: "#f9fafb", color: "#6b7280", borderBottom: "1px solid #e5e7eb" }}>Designation</td>
                      <td style={{ padding: "8px 12px", color: "#111827", borderBottom: "1px solid #e5e7eb", borderRight: "1px solid #e5e7eb" }}>{profile.designation || "-"}</td>
                      <td style={{ padding: "8px 12px", background: "#f9fafb", color: "#6b7280", borderBottom: "1px solid #e5e7eb" }}>Date of Joining</td>
                      <td style={{ padding: "8px 12px", color: "#111827", borderBottom: "1px solid #e5e7eb" }}>{profile.joined_at ? new Date(profile.joined_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-"}</td>
                    </tr>
                    <tr>
                      <td style={{ padding: "8px 12px", background: "#f9fafb", color: "#6b7280" }}>Account Number</td>
                      <td colSpan={3} style={{ padding: "8px 12px", color: "#111827" }}>{profile.bank_account_number || "-"}</td>
                    </tr>
                  </tbody>
                </table>

                {selected.employment_note && (
                  <p style={{ fontSize: 11, color: "#4b5563", margin: "-4px 0 16px", textAlign: "center" }}>
                    {selected.employment_note}
                  </p>
                )}

                {/* Summary Row */}
                <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 16, fontSize: 12, border: "1px solid #e5e7eb" }}>
                  <thead>
                    <tr style={{ background: "#f3f4f6" }}>
                      <th style={{ padding: "8px 12px", textAlign: "left", color: "#374151", borderBottom: "1px solid #e5e7eb", fontWeight: 600 }}>Working Days</th>
                      <th style={{ padding: "8px 12px", textAlign: "left", color: "#374151", borderBottom: "1px solid #e5e7eb", fontWeight: 600 }}>Present</th>
                      <th style={{ padding: "8px 12px", textAlign: "left", color: "#374151", borderBottom: "1px solid #e5e7eb", fontWeight: 600 }}>Paid Leave</th>
                      <th style={{ padding: "8px 12px", textAlign: "left", color: "#374151", borderBottom: "1px solid #e5e7eb", fontWeight: 600 }}>LWP</th>
                      <th style={{ padding: "8px 12px", textAlign: "left", color: "#374151", borderBottom: "1px solid #e5e7eb", fontWeight: 600 }}>Absent</th>
                      <th style={{ padding: "8px 12px", textAlign: "right", color: "#374151", borderBottom: "1px solid #e5e7eb", fontWeight: 600 }}>Gross Pay</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={{ padding: "8px 12px", color: "#111827" }}>
                        {selected.total_working_days && selected.total_working_days !== selected.working_days
                          ? `${selected.working_days} / ${selected.total_working_days}`
                          : selected.working_days || "-"}
                      </td>
                      <td style={{ padding: "8px 12px", color: "#111827" }}>{selected.present_days || "-"}</td>
                      <td style={{ padding: "8px 12px", color: "#111827" }}>{selected.leave_days || "-"}</td>
                      <td style={{ padding: "8px 12px", color: "#111827" }}>{selected.unpaid_leave_days ?? 0}</td>
                      <td style={{ padding: "8px 12px", color: "#111827" }}>{selected.absent_days || "-"}</td>
                      <td style={{ padding: "8px 12px", color: "#111827", textAlign: "right", fontWeight: 600 }}>Rs. {selected.gross_salary.toLocaleString("en-IN")}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Earnings & Deductions */}
                <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 16, fontSize: 12, border: "1px solid #e5e7eb" }}>
                  <thead>
                    <tr style={{ background: "#f3f4f6" }}>
                      <th style={{ padding: "8px 12px", textAlign: "left", color: "#374151", width: "35%", borderBottom: "1px solid #e5e7eb", borderRight: "1px solid #e5e7eb", fontWeight: 600 }}>Earnings</th>
                      <th style={{ padding: "8px 12px", textAlign: "right", color: "#374151", width: "15%", borderBottom: "1px solid #e5e7eb", borderRight: "1px solid #e5e7eb", fontWeight: 600 }}>Amount (Rs.)</th>
                      <th style={{ padding: "8px 12px", textAlign: "left", color: "#374151", width: "35%", borderBottom: "1px solid #e5e7eb", borderRight: "1px solid #e5e7eb", fontWeight: 600 }}>Deductions</th>
                      <th style={{ padding: "8px 12px", textAlign: "right", color: "#374151", width: "15%", borderBottom: "1px solid #e5e7eb", fontWeight: 600 }}>Amount (Rs.)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: Math.max(selected.earnings_breakdown.length, selected.deductions_breakdown.length, 1) }).map((_, i) => {
                      const e = selected.earnings_breakdown[i];
                      const d = selected.deductions_breakdown[i];
                      return (
                        <tr key={i}>
                          <td style={{ padding: "6px 12px", color: "#111827", borderRight: "1px solid #e5e7eb", borderBottom: "1px solid #f3f4f6" }}>{e?.name || ""}</td>
                          <td style={{ padding: "6px 12px", color: "#111827", textAlign: "right", borderRight: "1px solid #e5e7eb", borderBottom: "1px solid #f3f4f6" }}>{e ? `Rs. ${e.amount.toLocaleString("en-IN")}` : ""}</td>
                          <td style={{ padding: "6px 12px", color: "#111827", borderRight: "1px solid #e5e7eb", borderBottom: "1px solid #f3f4f6" }}>{d?.name || ""}</td>
                          <td style={{ padding: "6px 12px", color: "#111827", textAlign: "right", borderBottom: "1px solid #f3f4f6" }}>{d ? `Rs. ${d.amount.toLocaleString("en-IN")}` : ""}</td>
                        </tr>
                      );
                    })}
                    <tr style={{ background: "#f9fafb", fontWeight: 700 }}>
                      <td style={{ padding: "8px 12px", color: "#111827", borderRight: "1px solid #e5e7eb", borderTop: "1px solid #e5e7eb" }}>Total Earnings</td>
                      <td style={{ padding: "8px 12px", color: "#111827", textAlign: "right", borderRight: "1px solid #e5e7eb", borderTop: "1px solid #e5e7eb" }}>Rs. {selected.total_earnings.toLocaleString("en-IN")}</td>
                      <td style={{ padding: "8px 12px", color: "#111827", borderRight: "1px solid #e5e7eb", borderTop: "1px solid #e5e7eb" }}>Total Deductions</td>
                      <td style={{ padding: "8px 12px", color: "#111827", textAlign: "right", borderTop: "1px solid #e5e7eb" }}>Rs. {selected.total_deductions.toLocaleString("en-IN")}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Net Pay */}
                <div style={{ background: "#ecfdf5", border: "1px solid #10b981", borderRadius: 4, padding: "12px 16px", textAlign: "center", marginBottom: 8 }}>
                  <p style={{ fontSize: 15, fontWeight: 700, color: "#065f46", margin: 0, letterSpacing: 0.3 }}>NET PAY: Rs. {selected.net_pay.toLocaleString("en-IN")}</p>
                </div>

                <p style={{ fontSize: 11, color: "#4b5563", textAlign: "center", margin: "8px 0", fontStyle: "italic" }}>
                  Amount in words: {numberToWords(selected.net_pay)}
                </p>

                <hr style={{ border: "none", borderTop: "1px solid #e5e7eb", margin: "16px 0" }} />
                <p style={{ fontSize: 10, color: "#6b7280", textAlign: "center", margin: 0 }}>
                  This is a system-generated payslip and does not require a signature.
                </p>
                {company.name && <p style={{ fontSize: 10, color: "#9ca3af", textAlign: "center", marginTop: 4 }}>© {company.name}</p>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
