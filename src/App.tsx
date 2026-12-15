import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import HRRoute from "@/components/HRRoute";
import AppLayout from "@/components/layout/AppLayout";
import HealthWatchdog from "@/components/HealthWatchdog";
import { Suspense, useEffect } from "react";
import { lazyWithRetry as lazy } from "@/lib/lazyWithRetry";

// Eager: auth entrypoints (small, needed instantly)
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import NotFound from "./pages/NotFound";

// Lazy-loaded routes — each becomes its own chunk, slashing initial bundle
const MemberDashboard = lazy(() => import("./pages/member/MemberDashboard"));
const ApplyLeave = lazy(() => import("./pages/member/ApplyLeave"));
const MyLeaves = lazy(() => import("./pages/member/MyLeaves"));
const Attendance = lazy(() => import("./pages/member/Attendance"));
const HRDashboard = lazy(() => import("./pages/hr/HRDashboard"));
const LeaveRequests = lazy(() => import("./pages/hr/LeaveRequests"));
const LeaveTypes = lazy(() => import("./pages/hr/LeaveTypes"));
const LeaveBalances = lazy(() => import("./pages/hr/LeaveBalances"));
const TeamMembers = lazy(() => import("./pages/hr/TeamMembers"));
const TeamCalendar = lazy(() => import("./pages/hr/TeamCalendar"));
const AllUsersCalendar = lazy(() => import("./pages/hr/AllUsersCalendar"));
const WorkTimeConfig = lazy(() => import("./pages/hr/WorkTimeConfig"));
const WeekendConfig = lazy(() => import("./pages/hr/WeekendConfig"));
const Holidays = lazy(() => import("./pages/hr/Holidays"));
const TeamAttendance = lazy(() => import("./pages/hr/TeamAttendance"));
const PayrollManagement = lazy(() => import("./pages/hr/PayrollManagement"));
const Onboarding = lazy(() => import("./pages/hr/Onboarding"));
const MyPayslips = lazy(() => import("./pages/member/MyPayslips"));
const MyProfile = lazy(() => import("./pages/member/MyProfile"));
const Reimbursements = lazy(() => import("./pages/member/Reimbursements"));
const ReimbursementManagement = lazy(() => import("./pages/hr/ReimbursementManagement"));
const WFHManagement = lazy(() => import("./pages/hr/WFHManagement"));
const MyGoals = lazy(() => import("./pages/member/MyGoals"));
const GoalManagement = lazy(() => import("./pages/hr/GoalManagement"));
const MemberOnboarding = lazy(() => import("./pages/member/Onboarding"));
const MeetTheTeam = lazy(() => import("./pages/member/MeetTheTeam"));
const MyReviews = lazy(() => import("./pages/member/MyReviews"));
const PerformanceReviews = lazy(() => import("./pages/hr/PerformanceReviews"));
const UserProfileView = lazy(() => import("./pages/hr/UserProfileView"));
const ReportCardManagement = lazy(() => import("./pages/hr/ReportCardManagement"));
const MyReportCard = lazy(() => import("./pages/member/MyReportCard"));
const GradingScale = lazy(() => import("./pages/hr/GradingScale"));
const TeamFocus = lazy(() => import("./pages/member/TeamFocus"));
const MyTasks = lazy(() => import("./pages/member/MyTasks"));
const Appraisals = lazy(() => import("./pages/hr/Appraisals"));
const Playground = lazy(() => import("./pages/member/Playground"));
const PlaygroundAdmin = lazy(() => import("./pages/hr/PlaygroundAdmin"));
const FeatherStore = lazy(() => import("./pages/member/FeatherStore"));
const FeatherStoreAdmin = lazy(() => import("./pages/hr/FeatherStoreAdmin"));
const WFHRequest = lazy(() => import("./pages/member/WFHRequest"));
const Events = lazy(() => import("./pages/member/Events"));
const Docket = lazy(() => import("./pages/member/Docket"));
const DocketAdmin = lazy(() => import("./pages/hr/DocketAdmin"));
const DocGenerator = lazy(() => import("./pages/hr/DocGenerator"));
const FeatureRoadmap = lazy(() => import("./pages/member/FeatureRoadmap"));
const AIInsights = lazy(() => import("./pages/hr/AIInsights"));
const Assistant = lazy(() => import("./pages/member/Assistant"));
const GoogleCalendarReturn = lazy(() => import("./pages/oauth/GoogleCalendarReturn"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,        // treat data as fresh for 60s
      gcTime: 10 * 60 * 1000,      // keep cache in memory 10m
      refetchOnWindowFocus: false, // huge cut to request volume
      retry: (failureCount, error) => {
        const message = String((error as { message?: string })?.message ?? error).toLowerCase();
        const upstreamFailure = /\b(500|502|503|504)\b|timeout|upstream|failed to fetch/.test(message);
        return !upstreamFailure && failureCount < 1;
      },
    },
  },
});

const RouteFallback = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <div className="h-10 w-10 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
  </div>
);

const SplashHider = () => {
  useEffect(() => {
    const el = document.getElementById("app-splash");
    if (!el) return;
    el.classList.add("splash-hide");
    const t = setTimeout(() => el.remove(), 600);
    return () => clearTimeout(t);
  }, []);
  return null;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <TooltipProvider>
      <SplashHider />
      <HealthWatchdog />
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<ProtectedRoute><Navigate to="/dashboard" replace /></ProtectedRoute>} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/oauth/google-calendar/return" element={<GoogleCalendarReturn />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Member Routes */}
            <Route path="/dashboard" element={<ProtectedRoute><AppLayout><MemberDashboard /></AppLayout></ProtectedRoute>} />
            <Route path="/attendance" element={<ProtectedRoute><AppLayout><Attendance /></AppLayout></ProtectedRoute>} />
            <Route path="/apply-leave" element={<ProtectedRoute><AppLayout><ApplyLeave /></AppLayout></ProtectedRoute>} />
            <Route path="/my-leaves" element={<ProtectedRoute><AppLayout><MyLeaves /></AppLayout></ProtectedRoute>} />
            <Route path="/my-payslips" element={<ProtectedRoute><AppLayout><MyPayslips /></AppLayout></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><AppLayout><MyProfile /></AppLayout></ProtectedRoute>} />
            <Route path="/team-calendar" element={<ProtectedRoute><AppLayout><TeamCalendar /></AppLayout></ProtectedRoute>} />
            <Route path="/reimbursements" element={<ProtectedRoute><AppLayout><Reimbursements /></AppLayout></ProtectedRoute>} />
            <Route path="/my-goals" element={<ProtectedRoute><AppLayout><MyGoals /></AppLayout></ProtectedRoute>} />
            <Route path="/onboarding" element={<ProtectedRoute><AppLayout><MemberOnboarding /></AppLayout></ProtectedRoute>} />
            <Route path="/meet-the-team" element={<ProtectedRoute><AppLayout><MeetTheTeam /></AppLayout></ProtectedRoute>} />
            <Route path="/my-reviews" element={<ProtectedRoute><AppLayout><MyReviews /></AppLayout></ProtectedRoute>} />
            <Route path="/my-report-card" element={<ProtectedRoute><AppLayout><MyReportCard /></AppLayout></ProtectedRoute>} />
            <Route path="/team-focus" element={<ProtectedRoute><AppLayout><TeamFocus /></AppLayout></ProtectedRoute>} />
            <Route path="/my-tasks" element={<ProtectedRoute><AppLayout><MyTasks /></AppLayout></ProtectedRoute>} />
            <Route path="/playground" element={<ProtectedRoute><AppLayout><Playground /></AppLayout></ProtectedRoute>} />
            <Route path="/feather-store" element={<ProtectedRoute><AppLayout><FeatherStore /></AppLayout></ProtectedRoute>} />
            <Route path="/wfh-request" element={<ProtectedRoute><AppLayout><WFHRequest /></AppLayout></ProtectedRoute>} />
            <Route path="/events" element={<ProtectedRoute><AppLayout><Events /></AppLayout></ProtectedRoute>} />
            <Route path="/docket" element={<ProtectedRoute><AppLayout><Docket /></AppLayout></ProtectedRoute>} />
            <Route path="/feature-roadmap" element={<ProtectedRoute><AppLayout><FeatureRoadmap /></AppLayout></ProtectedRoute>} />
            <Route path="/assistant" element={<ProtectedRoute><AppLayout><Assistant /></AppLayout></ProtectedRoute>} />
            <Route path="/hr/docket" element={<ProtectedRoute><HRRoute allowHRRole><AppLayout><DocketAdmin /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/doc-generator" element={<ProtectedRoute><HRRoute><AppLayout><DocGenerator /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/team/:id" element={<ProtectedRoute><HRRoute><AppLayout><UserProfileView /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/goals" element={<ProtectedRoute><AppLayout><GoalManagement /></AppLayout></ProtectedRoute>} />

            {/* HR Routes */}
            <Route path="/hr" element={<ProtectedRoute><HRRoute allowHRRole><AppLayout><HRDashboard /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/ai-insights" element={<ProtectedRoute><HRRoute><AppLayout><AIInsights /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/leave-requests" element={<ProtectedRoute><HRRoute allowHRRole><AppLayout><LeaveRequests /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/leave-types" element={<ProtectedRoute><HRRoute><AppLayout><LeaveTypes /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/leave-balances" element={<ProtectedRoute><HRRoute><AppLayout><LeaveBalances /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/team" element={<ProtectedRoute><HRRoute><AppLayout><TeamMembers /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/calendar" element={<ProtectedRoute><HRRoute><AppLayout><TeamCalendar /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/users-calendar" element={<ProtectedRoute><HRRoute><AppLayout><AllUsersCalendar /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/work-time" element={<ProtectedRoute><HRRoute><AppLayout><WorkTimeConfig /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/weekend" element={<ProtectedRoute><HRRoute><AppLayout><WeekendConfig /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/holidays" element={<ProtectedRoute><HRRoute><AppLayout><Holidays /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/attendance" element={<ProtectedRoute><HRRoute><AppLayout><TeamAttendance /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/payroll" element={<ProtectedRoute><HRRoute><AppLayout><PayrollManagement /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/reimbursements" element={<ProtectedRoute><HRRoute><AppLayout><ReimbursementManagement /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/wfh" element={<ProtectedRoute><HRRoute><AppLayout><WFHManagement /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/onboarding" element={<ProtectedRoute><HRRoute><AppLayout><Onboarding /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/reviews" element={<ProtectedRoute><HRRoute><AppLayout><PerformanceReviews /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/report-cards" element={<ProtectedRoute><HRRoute><AppLayout><ReportCardManagement /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/grading-scale" element={<ProtectedRoute><HRRoute><AppLayout><GradingScale /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/appraisals" element={<ProtectedRoute><HRRoute><AppLayout><Appraisals /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/playground" element={<ProtectedRoute><HRRoute><AppLayout><PlaygroundAdmin /></AppLayout></HRRoute></ProtectedRoute>} />
            <Route path="/hr/feather-store" element={<ProtectedRoute><HRRoute><AppLayout><FeatherStoreAdmin /></AppLayout></HRRoute></ProtectedRoute>} />

            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
