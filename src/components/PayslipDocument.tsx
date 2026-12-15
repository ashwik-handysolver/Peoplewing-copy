import { forwardRef } from "react";

export interface PayslipData {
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
  unpaid_leave_days?: number;
  absent_days: number;
  earnings_breakdown: { name: string; amount: number }[];
  deductions_breakdown: { name: string; amount: number }[];
}

export interface PayslipCompany {
  name: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  logo_url: string | null;
}

export interface PayslipProfile {
  full_name: string;
  employee_id: string | null;
  designation: string | null;
  joined_at: string | null;
  bank_account_number: string | null;
}

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export function numberToWordsINR(n: number): string {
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
  const parts: number[] = [];
  parts.push(n % 1000); n = Math.floor(n / 1000);
  while (n > 0) { parts.push(n % 100); n = Math.floor(n / 100); }
  let result = "";
  for (let i = parts.length - 1; i >= 0; i--) {
    if (parts[i] > 0) result += chunk(parts[i]) + scales[i] + " ";
  }
  return result.trim() + " Rupees Only";
}

interface Props {
  payslip: PayslipData;
  company: PayslipCompany;
  profile: PayslipProfile;
}

const PayslipDocument = forwardRef<HTMLDivElement, Props>(({ payslip, company, profile }, ref) => {
  return (
    <div ref={ref} data-payslip-pdf="" className="max-w-2xl mx-auto rounded-xl overflow-hidden" style={{ background: "#ffffff", color: "#1f2937", padding: "32px", fontFamily: "Inter, Arial, sans-serif", border: "1px solid #e5e7eb" }}>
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
          PAYSLIP FOR THE MONTH OF {MONTHS[payslip.month - 1].toUpperCase()} {payslip.year}
        </h3>
      </div>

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

      {payslip.employment_note && (
        <p style={{ fontSize: 11, color: "#4b5563", margin: "-4px 0 16px", textAlign: "center" }}>
          {payslip.employment_note}
        </p>
      )}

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
              {payslip.total_working_days && payslip.total_working_days !== payslip.working_days
                ? `${payslip.working_days} / ${payslip.total_working_days}`
                : payslip.working_days || "-"}
            </td>
            <td style={{ padding: "8px 12px", color: "#111827" }}>{payslip.present_days || "-"}</td>
            <td style={{ padding: "8px 12px", color: "#111827" }}>{payslip.leave_days || "-"}</td>
            <td style={{ padding: "8px 12px", color: "#111827" }}>{payslip.unpaid_leave_days ?? 0}</td>
            <td style={{ padding: "8px 12px", color: "#111827" }}>{payslip.absent_days || "-"}</td>
            <td style={{ padding: "8px 12px", color: "#111827", textAlign: "right", fontWeight: 600 }}>Rs. {payslip.gross_salary.toLocaleString("en-IN")}</td>
          </tr>
        </tbody>
      </table>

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
          {Array.from({ length: Math.max(payslip.earnings_breakdown.length, payslip.deductions_breakdown.length, 1) }).map((_, i) => {
            const e = payslip.earnings_breakdown[i];
            const d = payslip.deductions_breakdown[i];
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
            <td style={{ padding: "8px 12px", color: "#111827", textAlign: "right", borderRight: "1px solid #e5e7eb", borderTop: "1px solid #e5e7eb" }}>Rs. {payslip.total_earnings.toLocaleString("en-IN")}</td>
            <td style={{ padding: "8px 12px", color: "#111827", borderRight: "1px solid #e5e7eb", borderTop: "1px solid #e5e7eb" }}>Total Deductions</td>
            <td style={{ padding: "8px 12px", color: "#111827", textAlign: "right", borderTop: "1px solid #e5e7eb" }}>Rs. {payslip.total_deductions.toLocaleString("en-IN")}</td>
          </tr>
        </tbody>
      </table>

      <div style={{ background: "#ecfdf5", border: "1px solid #10b981", borderRadius: 4, padding: "12px 16px", textAlign: "center", marginBottom: 8 }}>
        <p style={{ fontSize: 15, fontWeight: 700, color: "#065f46", margin: 0, letterSpacing: 0.3 }}>NET PAY: Rs. {payslip.net_pay.toLocaleString("en-IN")}</p>
      </div>

      <p style={{ fontSize: 11, color: "#4b5563", textAlign: "center", margin: "8px 0", fontStyle: "italic" }}>
        Amount in words: {numberToWordsINR(payslip.net_pay)}
      </p>

      <hr style={{ border: "none", borderTop: "1px solid #e5e7eb", margin: "16px 0" }} />
      <p style={{ fontSize: 10, color: "#6b7280", textAlign: "center", margin: 0 }}>
        This is a system-generated payslip and does not require a signature.
      </p>
      {company.name && <p style={{ fontSize: 10, color: "#9ca3af", textAlign: "center", marginTop: 4 }}>© {company.name}</p>}
    </div>
  );
});
PayslipDocument.displayName = "PayslipDocument";
export default PayslipDocument;
