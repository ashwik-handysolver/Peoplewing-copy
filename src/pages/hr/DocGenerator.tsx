import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileBadge, Download, Loader2, History, Trash2 } from "lucide-react";

type LogRow = { id: string; doc_type: string; ref_no: string | null; employee_name: string; issue_date: string | null; data: Record<string, string>; created_at: string };
import { format } from "date-fns";
import { toast } from "sonner";

type Company = { name: string; address: string; phone: string; email: string; website: string; logo_url: string | null };
type Member = { id: string; full_name: string; employee_id: string | null; designation: string | null; joined_at: string | null; last_working_day: string | null };

const COLORS = ["#4c1d95", "#1e3a8a", "#065f46", "#7f1d1d", "#92400e", "#111827"];

const DOC_TYPES = [
  { value: "internship", label: "Internship Completion Certificate" },
  { value: "experience", label: "Experience Letter" },
];

const fmt = (d: string) => (d ? format(new Date(d), "dd MMMM yyyy") : "—");

const defaultRemarks = (name: string, type = "internship") => type === "experience"
  ? `During ${name ? "their" : "the"} tenure with us, ${name || "the employee"} was sincere, hardworking and dependable, and displayed a high level of professionalism. ${name ? "They" : "The employee"} maintained good conduct and were a valued member of the team. We wish them every success in their future career.`
  : `During the internship, ${name || "the intern"} demonstrated sincerity, a strong willingness to learn and a professional attitude. ${name ? "Their" : "The"} contributions were valuable to the team, and we wish them every success in their future endeavours.`;

interface CertData {
  company: Company | null;
  name: string; internId: string; role: string; department: string;
  start: string; end: string; issueDate: string; refNo: string;
  remarks: string; signName: string; signTitle: string; color: string;
  layout: string; signImage?: string; docType?: string; bodyText?: string;
}

/** Plain-text version of the letter body, used as the editable starting point. */
const autoBody = (d: CertData) => {
  const co = d.company?.name || "our company";
  const dept = d.department ? ` in the ${d.department} department` : "";
  if (d.docType === "experience") {
    const id = d.internId ? ` (Employee ID: ${d.internId})` : "";
    return `This is to certify that ${d.name || "Employee Name"}${id} was employed with ${co} as ${d.role || "Designation"}${dept} from ${fmt(d.start)} to ${fmt(d.end)}.\n\n${d.remarks}\n\nThis letter is issued upon request for whatever purpose it may serve.`;
  }
  return `has successfully completed an internship with ${co} as ${d.role || "Intern"}${dept}, from ${fmt(d.start)} to ${fmt(d.end)}.\n\n${d.remarks}`;
};

const CustomText = ({ text }: { text: string }) => (
  <>{text.split(/\n\s*\n/).map((para, i) => (
    <p key={i} style={{ fontSize: 15, lineHeight: 1.8, marginTop: i === 0 ? 20 : 12, whiteSpace: "pre-wrap" }}>{para}</p>
  ))}</>
);

/** Downscale a signature to a small PNG data URL so it travels with the saved document. */
const shrinkSignature = (file: File) => new Promise<string>((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 600 / img.width, 200 / img.height);
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    resolve(c.toDataURL("image/png"));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
  img.src = url;
});

const Signature = ({ d }: { d: CertData }) => (
  <div style={{ marginTop: "auto", paddingTop: d.signImage ? 24 : 60 }}>
    {d.signImage && <img src={d.signImage} alt="" style={{ height: 56, maxWidth: 220, objectFit: "contain", display: "block", marginBottom: 4 }} />}
    <div style={{ width: 220, borderTop: "1px solid #374151", paddingTop: 8 }}>
      <div style={{ fontWeight: 700, fontSize: 14 }}>{d.signName || "Authorised Signatory"}</div>
      <div style={{ fontSize: 12, color: "#6b7280" }}>{d.signTitle}</div>
      <div style={{ fontSize: 12, color: "#6b7280" }}>{d.company?.name}</div>
    </div>
  </div>
);

const ExperienceBody = ({ d }: { d: CertData }) => (
  <>
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 18, fontFamily: "Arial, sans-serif" }}>
      <span>Date: {fmt(d.issueDate)}</span><span>Ref: {d.refNo || "—"}</span>
    </div>
    <div style={{ textAlign: "center", marginTop: 44 }}>
      <div style={{ fontSize: 26, color: d.color, fontWeight: 700, letterSpacing: 2 }}>EXPERIENCE LETTER</div>
      <div style={{ width: 80, height: 2, background: d.color, margin: "10px auto 0" }} />
    </div>
    <div style={{ marginTop: 36, fontSize: 15, fontWeight: 700 }}>TO WHOM IT MAY CONCERN</div>
    {d.bodyText?.trim() ? <CustomText text={d.bodyText} /> : (<>
    <p style={{ fontSize: 15, lineHeight: 1.8, marginTop: 20 }}>
      This is to certify that <b>{d.name || "Employee Name"}</b>{d.internId ? <> (Employee ID: <b>{d.internId}</b>)</> : null} was employed with{" "}
      <b>{d.company?.name || "our company"}</b> as <b>{d.role || "Designation"}</b>
      {d.department ? <> in the <b>{d.department}</b> department</> : null} from <b>{fmt(d.start)}</b> to <b>{fmt(d.end)}</b>.
    </p>
    <p style={{ fontSize: 15, lineHeight: 1.8, marginTop: 12, whiteSpace: "pre-wrap" }}>{d.remarks}</p>
    <p style={{ fontSize: 15, lineHeight: 1.8, marginTop: 12 }}>This letter is issued upon request for whatever purpose it may serve.</p>
    </>)}
    <div style={{ fontSize: 15, marginTop: 28 }}>For <b>{d.company?.name || "Company Name"}</b>,</div>
    <Signature d={d} />
  </>
);

const Body = ({ d }: { d: CertData }) => d.docType === "experience" ? <ExperienceBody d={d} /> : (
  <>
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 18, fontFamily: "Arial, sans-serif" }}>
      <span>Date: {fmt(d.issueDate)}</span><span>Ref: {d.refNo || "—"}</span>
    </div>
    <div style={{ textAlign: "center", marginTop: 48 }}>
      <div style={{ fontSize: 30, color: d.color, fontWeight: 700 }}>CERTIFICATE</div>
      <div style={{ fontSize: 15, color: "#6b7280", marginTop: 4 }}>OF INTERNSHIP COMPLETION</div>
    </div>
    <div style={{ textAlign: "center", marginTop: 40, fontSize: 15 }}>This is to certify that</div>
    <div style={{ textAlign: "center", fontSize: 28, fontStyle: "italic", fontWeight: 700, marginTop: 10, color: "#111827" }}>{d.name || "Intern Name"}</div>
    {d.internId && <div style={{ textAlign: "center", fontSize: 12, color: "#6b7280", marginTop: 4 }}>ID: {d.internId}</div>}
    {d.bodyText?.trim() ? <CustomText text={d.bodyText} /> : (<>
    <p style={{ fontSize: 15, lineHeight: 1.8, marginTop: 28 }}>
      has successfully completed an internship with <b>{d.company?.name || "our company"}</b> as <b>{d.role || "Intern"}</b>
      {d.department ? <> in the <b>{d.department}</b> department</> : null}, from <b>{fmt(d.start)}</b> to <b>{fmt(d.end)}</b>.
    </p>
    <p style={{ fontSize: 15, lineHeight: 1.8, marginTop: 12, whiteSpace: "pre-wrap" }}>{d.remarks}</p>
    </>)}
    <Signature d={d} />
  </>
);

const Certificate = forwardRef<HTMLDivElement, { d: CertData }>(({ d }, ref) => {
  const contact = [d.company?.address, d.company?.phone, d.company?.email, d.company?.website].filter(Boolean);
  if (d.layout === "letterhead") {
    return (
      <div ref={ref} data-cert-pdf style={{ width: 794, height: 1123, background: "#ffffff", color: "#1f2937", fontFamily: "Georgia, 'Times New Roman', serif", boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
        <div style={{ height: 10, background: d.color }} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "28px 56px 20px", borderBottom: `2px solid ${d.color}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {d.company?.logo_url && <img src={d.company.logo_url} crossOrigin="anonymous" alt="" style={{ height: 64, width: 64, objectFit: "contain" }} />}
            <div style={{ fontSize: 26, fontWeight: 700, color: d.color, fontFamily: "Arial, sans-serif" }}>{d.company?.name || "Company Name"}</div>
          </div>
          <div style={{ textAlign: "right", fontSize: 11, color: "#4b5563", fontFamily: "Arial, sans-serif", lineHeight: 1.6 }}>
            {d.company?.phone && <div>{d.company.phone}</div>}
            {d.company?.email && <div>{d.company.email}</div>}
            {d.company?.website && <div>{d.company.website}</div>}
          </div>
        </div>
        <div style={{ flex: 1, padding: "8px 56px 32px", display: "flex", flexDirection: "column" }}>
          <Body d={d} />
        </div>
        <div style={{ borderTop: `1px solid ${d.color}60`, padding: "12px 56px", fontSize: 10, color: "#6b7280", textAlign: "center", fontFamily: "Arial, sans-serif" }}>
          {contact.join(" | ") || " "}
        </div>
        <div style={{ height: 10, background: d.color }} />
      </div>
    );
  }
  return (
    <div ref={ref} data-cert-pdf style={{ width: 794, minHeight: 1123, background: "#ffffff", color: "#1f2937", fontFamily: "Georgia, 'Times New Roman', serif", padding: 56, boxSizing: "border-box", position: "relative" }}>
      <div style={{ border: `2px solid ${d.color}`, padding: 40, minHeight: 1011, boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, borderBottom: `1px solid ${d.color}40`, paddingBottom: 18 }}>
          {d.company?.logo_url && <img src={d.company.logo_url} crossOrigin="anonymous" alt="" style={{ height: 56, width: 56, objectFit: "contain" }} />}
          <div>
            <div style={{ fontSize: 24, fontWeight: 700, color: d.color, fontFamily: "Arial, sans-serif" }}>{d.company?.name || "Company Name"}</div>
            <div style={{ fontSize: 11, color: "#6b7280", fontFamily: "Arial, sans-serif" }}>{contact.join(" | ")}</div>
          </div>
        </div>
        <Body d={d} />
      </div>
    </div>
  );
});
Certificate.displayName = "Certificate";

export default function DocGenerator() {
  const [docType, setDocType] = useState("internship");
  const [company, setCompany] = useState<Company | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [memberId, setMemberId] = useState("manual");
  const [busy, setBusy] = useState(false);
  const today = format(new Date(), "yyyy-MM-dd");
  const [f, setF] = useState({
    name: "", internId: "", role: "", department: "", start: "", end: today, issueDate: today,
    refNo: `INT/${new Date().getFullYear()}/001`, remarks: defaultRemarks(""), signName: "", signTitle: "HR Manager", color: "#4c1d95", layout: "classic", signImage: "", bodyText: "",
  });
  const [remarksEdited, setRemarksEdited] = useState(false);
  const certRef = useRef<HTMLDivElement>(null);
  const [log, setLog] = useState<LogRow[] | null>(null);
  const [logError, setLogError] = useState(false);
  const [pendingRedownload, setPendingRedownload] = useState<LogRow | null>(null);

  const loadLog = async () => {
    setLogError(false);
    const { data, error } = await supabase.from("generated_documents" as any)
      .select("id, doc_type, ref_no, employee_name, issue_date, data, created_at")
      .order("created_at", { ascending: false }).limit(100);
    if (error) { setLogError(true); return; }
    setLog((data || []) as unknown as LogRow[]);
  };

  useEffect(() => {
    supabase.from("company_info").select("*").limit(1).maybeSingle().then(({ data }) => setCompany(data as Company | null));
    supabase.from("profiles").select("id, full_name, employee_id, designation, joined_at, last_working_day").order("full_name").limit(500)
      .then(({ data, error }) => {
        if (error) toast.error("Couldn't load team members", { description: error.message });
        setMembers((data || []) as Member[]);
      });
    loadLog();
  }, []);

  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const pickMember = (id: string) => {
    setMemberId(id);
    const m = members.find((x) => x.id === id);
    if (!m) return;
    setF((p) => ({
      ...p, name: m.full_name, internId: m.employee_id || "", role: m.designation || p.role,
      start: m.joined_at || p.start, end: m.last_working_day || p.end,
      remarks: remarksEdited ? p.remarks : defaultRemarks(m.full_name, docType),
    }));
  };

  const data: CertData = useMemo(() => ({ company, ...f, docType }), [company, f, docType]);
  const isExp = docType === "experience";
  const changeType = (t: string) => {
    setDocType(t);
    setF((p) => ({
      ...p,
      refNo: `${t === "experience" ? "EXP" : "INT"}/${new Date().getFullYear()}/001`,
      remarks: remarksEdited ? p.remarks : defaultRemarks(p.name, t),
    }));
  };

  const renderPdf = async (name: string, type = docType) => {
    if (!certRef.current) throw new Error("Preview not ready");
    const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
    const fix = document.createElement("style");
    fix.textContent = `[data-cert-pdf], [data-cert-pdf] * { letter-spacing: normal !important; word-spacing: normal !important; font-kerning: none !important; font-feature-settings: normal !important; text-rendering: geometricPrecision !important; }`;
    document.head.appendChild(fix);
    void certRef.current.offsetHeight;
    let canvas: HTMLCanvasElement;
    try {
      canvas = await html2canvas(certRef.current, { scale: 2, backgroundColor: "#ffffff", useCORS: true, letterRendering: true } as any);
    } finally { fix.remove(); }
    const pdf = new jsPDF("p", "mm", "a4");
    const w = pdf.internal.pageSize.getWidth();
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, w, (canvas.height * w) / canvas.width);
    pdf.save(`${type === "experience" ? "Experience_Letter" : "Internship_Certificate"}_${name.replace(/[^a-z0-9]+/gi, "_")}.pdf`);
  };

  const download = async () => {
    if (!f.name.trim() || !f.start || !f.end) { toast.error(isExp ? "Add the employee's name and employment dates first." : "Add the intern's name and internship dates first."); return; }
    if (f.end < f.start) { toast.error(isExp ? "Relieving date can't be before the joining date." : "Completion date can't be before the start date."); return; }
    setBusy(true);
    try {
      await renderPdf(f.name);
      const { error } = await supabase.from("generated_documents" as any).insert({
        doc_type: docType, ref_no: f.refNo || null, employee_name: f.name.trim(),
        employee_id: memberId !== "manual" ? memberId : null, issue_date: f.issueDate || null, data: f,
      } as any);
      if (error) toast.warning("Document downloaded, but couldn't save it to the log", { description: error.message });
      else { toast.success("Document downloaded"); loadLog(); }
    } catch (e: any) {
      toast.error("Couldn't create the PDF", { description: e?.message });
    }
    setBusy(false);
  };

  const redownload = (r: LogRow) => {
    setBusy(true);
    setDocType(r.doc_type);
    setF((p) => ({ ...p, ...(r.data as Partial<typeof f>) }));
    setPendingRedownload(r);
  };

  useEffect(() => {
    if (!pendingRedownload) return;
    const r = pendingRedownload;
    const t = setTimeout(async () => {
      try { await renderPdf(r.employee_name, r.doc_type); toast.success("Document downloaded"); }
      catch (e: any) { toast.error("Couldn't create the PDF", { description: e?.message }); }
      setPendingRedownload(null);
      setBusy(false);
    }, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRedownload]);

  const removeLog = async (id: string) => {
    const { error } = await supabase.from("generated_documents" as any).delete().eq("id", id);
    if (error) toast.error("Couldn't remove entry", { description: error.message });
    else setLog((l) => (l || []).filter((x) => x.id !== id));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
          <FileBadge className="h-6 w-6 text-primary" /> Doc Generator
        </h1>
        <p className="text-sm text-muted-foreground">Create official letters and certificates from team records.</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
        <Card className="liquid-glass p-5 space-y-4 h-fit">
          <div className="space-y-1.5">
            <Label>Document type</Label>
            <Select value={docType} onValueChange={changeType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{DOC_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{isExp ? "Employee" : "Intern"}</Label>
            <Select value={memberId} onValueChange={pickMember}>
              <SelectTrigger><SelectValue placeholder="Select team member" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">Enter details manually</SelectItem>
                {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5 col-span-2"><Label>Full name</Label><Input value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>{isExp ? "Employee ID" : "Intern ID"}</Label><Input value={f.internId} onChange={(e) => set("internId", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>{isExp ? "Designation" : "Role"}</Label><Input value={f.role} placeholder={isExp ? "Software Engineer" : "Design Intern"} onChange={(e) => set("role", e.target.value)} /></div>
            <div className="space-y-1.5 col-span-2"><Label>Department</Label><Input value={f.department} placeholder="Optional" onChange={(e) => set("department", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>{isExp ? "Joining date" : "Start date"}</Label><Input type="date" value={f.start} onChange={(e) => set("start", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>{isExp ? "Relieving date" : "Completion date"}</Label><Input type="date" value={f.end} onChange={(e) => set("end", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Issue date</Label><Input type="date" value={f.issueDate} onChange={(e) => set("issueDate", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Reference no.</Label><Input value={f.refNo} onChange={(e) => set("refNo", e.target.value)} /></div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Letter text</Label>
              {f.bodyText && <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => set("bodyText", "")}>Reset to auto text</Button>}
            </div>
            <Textarea rows={10} value={f.bodyText || autoBody(data)} onChange={(e) => set("bodyText", e.target.value)} />
            <p className="text-xs text-muted-foreground">Edit any part of the letter. Leave a blank line between paragraphs. Reset to refill from the fields above.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Signatory name</Label><Input value={f.signName} onChange={(e) => set("signName", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Signatory title</Label><Input value={f.signTitle} onChange={(e) => set("signTitle", e.target.value)} /></div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sign-upload">Signature image</Label>
            {f.signImage ? (
              <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/30 p-2">
                <img src={f.signImage} alt="Signature" className="h-12 max-w-[160px] object-contain rounded bg-background p-1" />
                <Button type="button" variant="ghost" size="sm" onClick={() => set("signImage", "")}>Remove</Button>
              </div>
            ) : (
              <Input id="sign-upload" type="file" accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (file.size > 5 * 1024 * 1024) { toast.error("Signature image must be under 5 MB."); return; }
                  try { set("signImage", await shrinkSignature(file)); }
                  catch { toast.error("Couldn't read that image."); }
                }} />
            )}
            <p className="text-xs text-muted-foreground">PNG with a transparent background looks best.</p>
          </div>
          <div className="space-y-1.5">
            <Label>Layout</Label>
            <Select value={f.layout} onValueChange={(v) => set("layout", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="classic">Classic certificate (bordered)</SelectItem>
                <SelectItem value="letterhead">Company letterhead</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Certificate colour</Label>
            <div className="flex items-center gap-2 flex-wrap">
              {COLORS.map((c) => (
                <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => set("color", c)}
                  className={`h-8 w-8 rounded-full border-2 transition ${f.color === c ? "border-foreground scale-110" : "border-border"}`}
                  style={{ background: c }} />
              ))}
              <input type="color" aria-label="Custom colour" value={f.color} onChange={(e) => set("color", e.target.value)}
                className="h-8 w-10 cursor-pointer rounded border border-border bg-transparent" />
            </div>
          </div>
          <Button className="w-full" onClick={download} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />} Download PDF
          </Button>
        </Card>

        <div className="overflow-auto rounded-xl border border-border bg-muted/30 p-4">
          <div className="origin-top-left" style={{ width: 794 }}>
            <Certificate ref={certRef} d={data} />
          </div>
        </div>
      </div>

      <Card className="liquid-glass p-5">
        <div className="flex items-center gap-2 mb-4">
          <History className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-display font-semibold text-foreground">Document log</h2>
        </div>
        {logError ? (
          <div className="text-sm text-destructive flex items-center gap-3">
            Couldn't load the document log. <Button size="sm" variant="outline" onClick={loadLog}>Retry</Button>
          </div>
        ) : log === null ? (
          <div className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
        ) : log.length === 0 ? (
          <p className="text-sm text-muted-foreground">No documents generated yet. Downloaded certificates will appear here.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground border-b border-border">
                <tr><th className="py-2 pr-3">Ref no.</th><th className="py-2 pr-3">Employee</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Issue date</th><th className="py-2 pr-3">Generated</th><th className="py-2 text-right">Actions</th></tr>
              </thead>
              <tbody>
                {log.map((r) => (
                  <tr key={r.id} className="border-b border-border/50 last:border-0">
                    <td className="py-2 pr-3 font-mono text-xs">{r.ref_no || "—"}</td>
                    <td className="py-2 pr-3 text-foreground">{r.employee_name}</td>
                    <td className="py-2 pr-3">{DOC_TYPES.find((t) => t.value === r.doc_type)?.label || r.doc_type}</td>
                    <td className="py-2 pr-3">{r.issue_date ? fmt(r.issue_date) : "—"}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{format(new Date(r.created_at), "dd MMM yyyy, h:mm a")}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => redownload(r)}><Download className="h-4 w-4 mr-1" /> Download</Button>
                      <Button size="sm" variant="ghost" aria-label="Remove from log" onClick={() => removeLog(r.id)}><Trash2 className="h-4 w-4" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
