import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import Dashboard from "@/pages/Dashboard";
import NewNotification from "@/pages/NewNotification";
import MapView from "@/pages/MapView";
import DocumentManager from "@/pages/DocumentManager";
import NdwImport from "@/pages/NdwImport";
import ViewNotification from "@/pages/ViewNotification";
import Settings from "@/pages/Settings";
import Email from "./pages/Email";
import Landing from "@/pages/Landing";
import NotFound from "@/pages/not-found";
import EditNotification from "@/pages/EditNotification";
import Notifications from "@/pages/Notifications";
import PublicNotification from "@/pages/PublicNotification";
import PublicWhatsApp from "@/pages/PublicWhatsApp";
import PublicWhatsAppPlain from "@/pages/PublicWhatsAppPlain";
import Login from "./pages/Login";

function ProtectedRoutes() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p>Laden...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  return (
    <TooltipProvider>
      <Toaster />
      <Layout>
        <Switch>
          <Route path="/" component={Dashboard} />
          <Route path="/dashboard" component={Dashboard} />
          <Route path="/new" component={NewNotification} />
          <Route path="/map" component={MapView} />
          <Route path="/documents" component={DocumentManager} />
          <Route path="/ndw-import" component={NdwImport} />
          <Route path="/notifications" component={Notifications} />
          <Route path="/notifications/:id" component={ViewNotification} />
          <Route path="/notifications/:id/edit" component={EditNotification} />
          <Route path="/notifications/new" component={NewNotification} />
          <Route path="/email" component={Email} />
          <Route path="/settings" component={Settings} />
          <Route path="/not-found" component={NotFound} />
          <Route component={NotFound} />
        </Switch>
      </Layout>
    </TooltipProvider>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Switch>
        {/* Public routes - no layout needed */}
        <Route path="/public/notification/:id" component={PublicNotification} />
        <Route path="/public/whatsapp/:id" component={PublicWhatsApp} />
        <Route path="/public/whatsapp/:id/plain" component={PublicWhatsAppPlain} />
        <Route path="/notification/:id" component={PublicNotification} />

        {/* Protected routes with layout and auth protection */}
        <Route path="/~:rest*">
          {() => <ProtectedRoutes />}
        </Route>
        <Route>
          {() => <ProtectedRoutes />}
        </Route>
      </Switch>
    </QueryClientProvider>
  );
}

export default App;