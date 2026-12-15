import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Upload, FileText, Download, Trash2, CheckCircle2, AlertCircle, IdCard, GraduationCap } from "lucide-react";
import { format } from "date-fns";

const MAX_BYTES = 2 * 1024 * 1024;

const ID_TYPES = [
  { value: "aadhaar", label: "Aadhaar Card" },
  { value: "passport", label: "Passport" },
  { value: "voter", label: "Voter ID" },
  { value: "pan", label: "PAN Card" },
];
const ID_VALUES = ID_TYPES.map((t) => t.value);

const EDU_TYPES = [
  { value: "marksheet_10", label: "10th Marksheet" },
  { value: "marksheet_12", label: "12th Marksheet" },
  { value: "degree", label: "Degree" },
];

const ALL_LABELS: Record<string, string> = {
  ...Object.fromEntries(ID_TYPES.map((t) => [t.value, t.label])),
  ...Object.fromEntries(EDU_TYPES.map((t) => [t.value, t.label])),
};

interface UserDocRow {
  id: string;
  user_id: string;
  category: string;
  doc_type: string;
  file_path: string;
  file_name: string;
  file_size: number;
  mime_type: string | null;
  uploaded_at: string;
}

interface Props {
  userId: string;
  readOnly?: boolean;
}

export default function UserDocuments({ userId, readOnly = false }: Props) {
  const { toast } = useToast();
  const [docs, setDocs] = useState<UserDocRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingType, setUploadingType] = useState<string | null>(null);
  const [idType, setIdType] = useState<string>("aadhaar");

  useEffect(() => { load(); }, [userId]);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("user_documents")
      .select("*")
      .eq("user_id", userId)
      .order("uploaded_at", { ascending: false });
    setDocs((data as UserDocRow[]) || []);
    setLoading(false);
  };

  const byType = (t: string) => docs.find((d) => d.doc_type === t);
  const currentIdDoc = docs.find((d) => d.category === "id");

  const handleUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    category: "id" | "education",
    docType: string,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_BYTES) {
      toast({ title: "File too large", description: "Maximum file size is 2 MB.", variant: "destructive" });
      return;
    }
    setUploadingType(docType);

    // If replacing ID with a different sub-type, remove the old ID doc
    if (category === "id" && currentIdDoc && currentIdDoc.doc_type !== docType) {
      await supabase.storage.from("user-documents").remove([currentIdDoc.file_path]);
      await supabase.from("user_documents").delete().eq("id", currentIdDoc.id);
    }

    const ext = file.name.split(".").pop() || "bin";
    const path = `${userId}/${docType}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("user-documents")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (upErr) {
      toast({ title: "Upload failed", description: upErr.message, variant: "destructive" });
      setUploadingType(null);
      return;
    }

    // Remove old file for same doc_type if exists
    const existing = byType(docType);
    if (existing && existing.file_path !== path) {
      await supabase.storage.from("user-documents").remove([existing.file_path]);
    }

    const { error: dbErr } = await supabase
      .from("user_documents")
      .upsert(
        {
          user_id: userId,
          category,
          doc_type: docType,
          file_path: path,
          file_name: file.name,
          file_size: file.size,
          mime_type: file.type,
          uploaded_at: new Date().toISOString(),
        },
        { onConflict: "user_id,doc_type" },
      );
    if (dbErr) {
      toast({ title: "Error", description: dbErr.message, variant: "destructive" });
    } else {
      toast({ title: "Uploaded", description: `${ALL_LABELS[docType]} saved.` });
      load();
    }
    setUploadingType(null);
  };

  const handleDownload = async (doc: UserDocRow) => {
    const { data, error } = await supabase.storage
      .from("user-documents")
      .createSignedUrl(doc.file_path, 60);
    if (error || !data) {
      toast({ title: "Error", description: error?.message || "Could not get file", variant: "destructive" });
      return;
    }
    window.open(data.signedUrl, "_blank");
  };

  const handleDelete = async (doc: UserDocRow) => {
    if (!confirm(`Remove ${ALL_LABELS[doc.doc_type]}?`)) return;
    await supabase.storage.from("user-documents").remove([doc.file_path]);
    await supabase.from("user_documents").delete().eq("id", doc.id);
    toast({ title: "Removed" });
    load();
  };

  const DocRow = ({ docType, doc }: { docType: string; doc?: UserDocRow }) => (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className={`h-9 w-9 rounded-md flex items-center justify-center shrink-0 ${doc ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
          {doc ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{ALL_LABELS[docType]}</p>
          {doc ? (
            <p className="text-[11px] text-muted-foreground truncate">
              {doc.file_name} · {(doc.file_size / 1024).toFixed(0)} KB · {format(new Date(doc.uploaded_at), "dd MMM yyyy")}
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">Not uploaded</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {doc && (
          <Button variant="ghost" size="sm" className="h-8 px-2" onClick={() => handleDownload(doc)}>
            <Download className="h-3.5 w-3.5" />
          </Button>
        )}
        {!readOnly && (
          <>
            <label className="inline-flex items-center justify-center h-8 px-2 text-xs rounded-md cursor-pointer hover:bg-muted text-muted-foreground">
              <Upload className="h-3.5 w-3.5 mr-1" />
              {doc ? "Replace" : "Upload"}
              <input
                type="file"
                className="hidden"
                accept="application/pdf,image/*"
                onChange={(e) => handleUpload(e, EDU_TYPES.some((t) => t.value === docType) ? "education" : "id", docType)}
                disabled={uploadingType === docType}
              />
            </label>
            {doc && (
              <Button variant="ghost" size="sm" className="h-8 px-2 text-destructive hover:text-destructive" onClick={() => handleDelete(doc)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );

  if (loading) return <p className="text-sm text-muted-foreground">Loading documents...</p>;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <IdCard className="h-4 w-4" /> Identity Proof
          </CardTitle>
          <p className="text-xs text-muted-foreground">Upload any one of the listed documents (Max 2 MB).</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {!readOnly && (
            <div className="flex items-end gap-2">
              <div className="space-y-1.5 flex-1">
                <Label className="text-xs">Document Type</Label>
                <Select value={currentIdDoc?.doc_type || idType} onValueChange={setIdType} disabled={!!currentIdDoc}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ID_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {currentIdDoc && (
                  <p className="text-[11px] text-muted-foreground">Remove existing ID to switch type.</p>
                )}
              </div>
            </div>
          )}
          {readOnly ? (
            currentIdDoc ? (
              <DocRow docType={currentIdDoc.doc_type} doc={currentIdDoc} />
            ) : (
              <p className="text-sm text-muted-foreground">No identity proof uploaded.</p>
            )
          ) : (
            <DocRow docType={currentIdDoc?.doc_type || idType} doc={currentIdDoc} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <GraduationCap className="h-4 w-4" /> Education Documents
          </CardTitle>
          <p className="text-xs text-muted-foreground">Upload each of the following (Max 2 MB).</p>
        </CardHeader>
        <CardContent className="space-y-2">
          {EDU_TYPES.map((t) => (
            <DocRow key={t.value} docType={t.value} doc={byType(t.value)} />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
