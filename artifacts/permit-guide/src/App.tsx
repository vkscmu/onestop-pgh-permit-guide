import { type ReactNode, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import Home from '@/pages/home';
import FencePage from '@/pages/fence';
import EzPage from '@/pages/ez';
import Landing from '@/pages/landing';
import OperatorVoicePage from '@/pages/operator-voice';
import PermitNeedPage from '@/pages/permit-need';
import SignInPage from '@/pages/sign-in';
import WorkflowPage from '@/pages/workflow';
import { WORKFLOWS, WORKFLOW_IDS } from '@workspace/permit-workflows';
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';

const queryClient = new QueryClient();

function Router() {
  return (
    // Keep a shared shell (sidebar, navbar) outside the boundary so it
    // survives a page crash.
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Landing} />
        <Route path="/ez-building" component={FencePage} />
        {/* Retain old bookmarks and the existing draft/file identifiers. */}
        <Route path="/fence" component={FencePage} />
        <Route path="/right-of-way" component={Home} />
        <Route path="/ez-mechanical">{() => <EzPage key="mechanical" trade="mechanical" />}</Route>
        <Route path="/ez-electrical">{() => <EzPage key="electrical" trade="electrical" />}</Route>
        {WORKFLOW_IDS.map(id => <Route key={id} path={WORKFLOWS[id].path}>{() => <WorkflowPage key={id} id={id} />}</Route>)}
        <Route path="/do-i-need-a-permit" component={PermitNeedPage} />
        <Route path="/operator/voice" component={OperatorVoicePage} />
        <Route path="/sign-in" component={SignInPage} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

const ROUTE_META: Record<string, { title: string; description: string }> = {
  "/": { title: "OneStopPGH Permit Practice · Choose a simulator", description: "Practice Pittsburgh EZ Building, right-of-way, EZ Mechanical and EZ Electrical permit questions before using the official City portal. Not affiliated with the City; nothing is submitted or paid." },
  "/ez-building": { title: "OneStopPGH EZ Building · Proof of concept", description: "Prepare a generic building permit practice draft with project-specific questions. No eligibility verification, City submission or payment." },
  "/fence": { title: "OneStopPGH EZ Building · Proof of concept", description: "Prepare a generic building permit practice draft with project-specific questions. No eligibility verification, City submission or payment." },
  "/right-of-way": { title: "OneStopPGH Right-of-Way Guide · Proof of concept", description: "Draft a Pittsburgh right-of-way request with contextual guidance. Not an official City application." },
  "/ez-mechanical": { title: "OneStopPGH EZ Mechanical Simulator · Proof of concept", description: "Practice the captured EZ Mechanical permit questions: eligibility, work scope and license selection. Never filed or paid." },
  "/do-i-need-a-permit": { title: "OneStopPGH · Do I need a permit? Practice guide", description: "Describe your planned work, typed or by voice, and get practice guidance on which simulator fits. Not a City determination or official eligibility decision." },
  "/sign-in": { title: "OneStopPGH Permit Practice · Sign in", description: "Sign in to keep practice permit drafts and files private to you across devices. Not a City of Pittsburgh account." },
  "/operator/voice": { title: "OneStopPGH · Pilot voice capacity (operators)", description: "Operator-only aggregate voice capacity for the permit practice pilot." },
  "/ez-electrical": { title: "OneStopPGH EZ Electrical Simulator · Proof of concept", description: "Practice the captured EZ Electrical permit questions, including SPID and self-performance. Never filed or paid." },
  ...Object.fromEntries(WORKFLOW_IDS.map(id => [WORKFLOWS[id].path, {
    title: `OneStopPGH ${WORKFLOWS[id].title} · Practice`,
    description: `${WORKFLOWS[id].summary} Practice only; nothing is filed, paid, scheduled or verified.`,
  }])),
};

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  useEffect(() => {
    const m = ROUTE_META[location] ?? ROUTE_META["/"];
    document.title = m.title;
    const setMeta = (sel: string, v: string) => document.querySelector(sel)?.setAttribute("content", v);
    setMeta('meta[name="description"]', m.description);
    setMeta('meta[property="og:title"]', m.title);
    setMeta('meta[property="og:description"]', m.description);
    setMeta('meta[name="twitter:title"]', m.title);
    setMeta('meta[name="twitter:description"]', m.description);
  }, [location]);
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
