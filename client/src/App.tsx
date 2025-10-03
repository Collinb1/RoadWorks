import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import Dashboard from "@/pages/Dashboard";
import NewNotification from "@/pages/NewNotification";
import MapView from "@/pages/MapView";
import DocumentManager from "@/pages/DocumentManager";
import NdwImport from "@/pages/NdwImport";
import MelvinImports from "@/pages/MelvinImports";
import ViewNotification from "@/pages/ViewNotification";
import Settings from "@/pages/Settings";
import Email from "./pages/Email";
import NotFound from "@/pages/not-found";
import EditNotification from "@/pages/EditNotification";
import Notifications from "@/pages/Notifications";
import PublicNotification from "@/pages/PublicNotification";
import PublicWhatsApp from "@/pages/PublicWhatsApp";
import PublicWhatsAppPlain from "@/pages/PublicWhatsAppPlain";
import WorkTypeCategories from './pages/WorkTypeCategories';
import PublicOverview from './pages/PublicOverview';
import PublicNarrowCasting from './pages/PublicNarrowCasting';
import PublicIframe from './pages/PublicIframe';

function Router() {
  return (
    <Switch>
      {/* Public routes - accessible without authentication */}
      <Route path="/public/overview" component={PublicOverview} />
      <Route path="/public/narrowcasting" component={PublicNarrowCasting} />
      <Route path="/narrowcasting" component={PublicNarrowCasting} />
      <Route path="/public/iframe" component={PublicIframe} />
      <Route path="/iframe" component={PublicIframe} />
      <Route path="/public/notification/:id" component={PublicNotification} />
      <Route path="/public/whatsapp/:id" component={PublicWhatsApp} />
      <Route path="/public/whatsapp/:id/plain" component={PublicWhatsAppPlain} />
      <Route path="/notification/:id" component={PublicNotification} />

      {/* All other routes go through Layout which handles auth */}
      <Route path="/not-found" component={NotFound} />
      <Route>
        {() => (
          <Layout>
            <Switch>
              <Route path="/" component={Dashboard} />
              <Route path="/dashboard" component={Dashboard} />
              <Route path="/new" component={NewNotification} />
              <Route path="/map" component={MapView} />
              <Route path="/documents" component={DocumentManager} />
              <Route path="/ndw-import" component={NdwImport} />
              <Route path="/melvin-imports" component={MelvinImports} />
              <Route path="/notifications" component={Notifications} />
              <Route path="/notifications/:id" component={ViewNotification} />
              <Route path="/notifications/:id/edit" component={EditNotification} />
              <Route path="/work-type-categories" component={WorkTypeCategories} />
              <Route path="/notifications/new" component={NewNotification} />
              <Route path="/email" component={Email} />
              <Route path="/settings" component={Settings} />
              <Route component={NotFound} />
            </Switch>
          </Layout>
        )}
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;