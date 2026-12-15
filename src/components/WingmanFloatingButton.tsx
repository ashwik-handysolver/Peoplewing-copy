import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import wingmanMark from "@/assets/wingman-ai.png";

export default function WingmanFloatingButton() {
  const navigate = useNavigate();
  return (
    <Button variant="ghost" className="wingman-floating h-14 gap-3 rounded-full pl-2 pr-5 text-sm" onClick={() => navigate("/assistant")} aria-label="Ask Wingman" title="Ask Wingman">
      <span className="wingman-orb">
        <img src={wingmanMark} alt="" className="h-6 w-6 object-contain" />
      </span>
      <span className="wingman-floating-label">Ask Wingman</span>
    </Button>
  );
}