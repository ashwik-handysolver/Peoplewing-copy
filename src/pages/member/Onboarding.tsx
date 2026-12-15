import { useAuth } from "@/contexts/AuthContext";
import UserDocuments from "@/components/UserDocuments";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { User } from "lucide-react";

export default function MemberOnboarding() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">Onboarding</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Complete your profile by uploading your identification and education documents.
          </p>
        </div>
        <Link to="/profile">
          <Button variant="outline" size="sm"><User className="h-4 w-4 mr-1.5" /> Edit Profile</Button>
        </Link>
      </div>

      <UserDocuments userId={user.id} />
    </div>
  );
}
