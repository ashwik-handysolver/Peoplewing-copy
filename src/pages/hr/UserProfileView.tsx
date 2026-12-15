import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, User, Building2, CreditCard, Mail, Phone, Calendar, MapPin } from "lucide-react";
import { format } from "date-fns";
import UserDocuments from "@/components/UserDocuments";

interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  date_of_birth: string | null;
  employee_id: string | null;
  designation: string | null;
  joined_at: string | null;
  pan: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  is_active: boolean;
  bio: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  country: string | null;
}

export default function UserProfileView() {
  const { id } = useParams<{ id: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    supabase.from("profiles").select("*").eq("id", id).single().then(({ data }) => {
      setProfile(data as any);
      setLoading(false);
    });
  }, [id]);

  if (loading) return <p className="p-6 text-sm text-muted-foreground">Loading...</p>;
  if (!profile) return <p className="p-6 text-sm text-muted-foreground">Member not found.</p>;

  const initials = (profile.full_name || "U").charAt(0).toUpperCase();

  return (
    <div className="space-y-6 max-w-4xl">
      <Link to="/hr/team">
        <Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4 mr-1" /> Back to Team</Button>
      </Link>

      <div className="flex items-center gap-5">
        <Avatar className="h-20 w-20">
          <AvatarImage src={profile.avatar_url || undefined} alt={profile.full_name} />
          <AvatarFallback className="text-2xl bg-primary/20 text-primary">{initials}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <h1 className="text-2xl font-display font-bold text-foreground truncate">{profile.full_name}</h1>
          <p className="text-sm text-muted-foreground">{profile.designation || "—"}</p>
          {!profile.is_active && (
            <span className="inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-destructive/10 text-destructive border border-destructive/20">
              Former Employee
            </span>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2"><User className="h-4 w-4" /> Personal Information</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field icon={<Mail className="h-3.5 w-3.5" />} label="Email" value={profile.email} />
          <Field icon={<Phone className="h-3.5 w-3.5" />} label="Phone" value={profile.phone} />
          <Field icon={<Calendar className="h-3.5 w-3.5" />} label="Date of Birth" value={profile.date_of_birth ? format(new Date(profile.date_of_birth), "dd MMM yyyy") : null} />
          <div className="sm:col-span-2 space-y-1">
            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" /> Address
            </p>
            <p className="text-sm font-medium text-foreground whitespace-pre-wrap">{formatAddress(profile)}</p>
          </div>
          <div className="sm:col-span-2 space-y-1">
            <p className="text-xs text-muted-foreground">Bio</p>
            <p className="text-sm text-foreground whitespace-pre-wrap">{profile.bio || "—"}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2"><Building2 className="h-4 w-4" /> Employment Details</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Employee ID" value={profile.employee_id} />
          <Field label="Designation" value={profile.designation} />
          <Field label="Date of Joining" value={profile.joined_at ? format(new Date(profile.joined_at), "dd MMM yyyy") : null} />
          <Field label="PAN" value={profile.pan} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2"><CreditCard className="h-4 w-4" /> Bank Details</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Bank Name" value={profile.bank_name} />
          <Field label="Account Number" value={profile.bank_account_number} />
          <Field label="IFSC" value={profile.bank_ifsc} />
        </CardContent>
      </Card>

      <div>
        <h2 className="text-lg font-display font-semibold text-foreground mb-3">Documents</h2>
        <UserDocuments userId={profile.id} readOnly />
      </div>
    </div>
  );
}

function formatAddress(p: Profile) {
  return [
    [p.address_line1, p.address_line2].filter(Boolean).join(", "),
    [p.city, p.state, p.pincode].filter(Boolean).join(", "),
    p.country || "",
  ]
    .filter(Boolean)
    .join("\n") || "—";
}

function Field({ label, value, icon }: { label: string; value: string | null; icon?: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground flex items-center gap-1.5">{icon}{label}</p>
      <p className="text-sm font-medium text-foreground">{value || "—"}</p>
    </div>
  );
}
