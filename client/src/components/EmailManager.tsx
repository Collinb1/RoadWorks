
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/hooks/use-toast";
import { Send, Mail, PlayCircle, StopCircle, Settings } from "lucide-react";

export function EmailManager() {
  const queryClient = useQueryClient();
  const [emailForm, setEmailForm] = useState({
    to: "",
    subject: "",
    text: "",
  });

  // Get email status
  const { data: emailStatus, refetch: refetchStatus } = useQuery({
    queryKey: ["/api/email/status"],
    queryFn: async () => {
      const response = await fetch("/api/email/status");
      if (!response.ok) throw new Error("Failed to fetch email status");
      return response.json();
    },
    refetchInterval: 5000, // Refresh every 5 seconds
  });

  // Send email mutation
  const sendEmailMutation = useMutation({
    mutationFn: async (emailData: { to: string; subject: string; text: string }) => {
      const response = await fetch("/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(emailData),
      });
      if (!response.ok) throw new Error("Failed to send email");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Email verzonden",
        description: "Email is succesvol verzonden",
      });
      setEmailForm({ to: "", subject: "", text: "" });
    },
    onError: (error) => {
      toast({
        title: "Fout bij verzenden",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Start monitoring mutation
  const startMonitoringMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/email/start-monitoring", {
        method: "POST",
      });
      if (!response.ok) throw new Error("Failed to start monitoring");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Email monitoring gestart",
        description: "Inkomende emails worden nu automatisch verwerkt",
      });
      refetchStatus();
    },
    onError: (error) => {
      toast({
        title: "Fout bij starten monitoring",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Stop monitoring mutation
  const stopMonitoringMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/email/stop-monitoring", {
        method: "POST",
      });
      if (!response.ok) throw new Error("Failed to stop monitoring");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Email monitoring gestopt",
        description: "Inkomende emails worden niet meer automatisch verwerkt",
      });
      refetchStatus();
    },
    onError: (error) => {
      toast({
        title: "Fout bij stoppen monitoring",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSendEmail = () => {
    if (!emailForm.to || !emailForm.subject || !emailForm.text) {
      toast({
        title: "Ontbrekende gegevens",
        description: "Vul alle velden in",
        variant: "destructive",
      });
      return;
    }
    sendEmailMutation.mutate(emailForm);
  };

  return (
    <div className="space-y-6">
      {/* Email Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" />
            Email Configuratie Status
          </CardTitle>
          <CardDescription>
            Status van email configuratie en monitoring
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-center justify-between">
              <span>Email geconfigureerd:</span>
              <Badge variant={emailStatus?.configured ? "default" : "secondary"}>
                {emailStatus?.configured ? "Ja" : "Nee"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>SMTP server:</span>
              <Badge variant={emailStatus?.smtpReady ? "default" : "secondary"}>
                {emailStatus?.smtpReady ? "Verbonden" : "Niet verbonden"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>IMAP monitoring:</span>
              <Badge variant={emailStatus?.isMonitoring ? "default" : "secondary"}>
                {emailStatus?.isMonitoring ? "Actief" : "Inactief"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>IMAP verbinding:</span>
              <Badge variant={emailStatus?.imapConnected ? "default" : "secondary"}>
                {emailStatus?.imapConnected ? "Verbonden" : "Niet verbonden"}
              </Badge>
            </div>
          </div>

          {emailStatus?.config && (
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>SMTP: {emailStatus.config.smtpHost}:{emailStatus.config.smtpPort}</p>
              <p>IMAP: {emailStatus.config.imapHost}:{emailStatus.config.imapPort}</p>
              <p>Gebruiker: {emailStatus.config.user}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Email Monitoring Controls */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Email Monitoring
          </CardTitle>
          <CardDescription>
            Beheer automatische verwerking van inkomende emails naar meldingen
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Button
              onClick={() => startMonitoringMutation.mutate()}
              disabled={emailStatus?.isMonitoring || startMonitoringMutation.isPending || !emailStatus?.configured}
              className="flex items-center gap-2"
            >
              <PlayCircle className="h-4 w-4" />
              Start Monitoring
            </Button>
            <Button
              variant="outline"
              onClick={() => stopMonitoringMutation.mutate()}
              disabled={!emailStatus?.isMonitoring || stopMonitoringMutation.isPending}
              className="flex items-center gap-2"
            >
              <StopCircle className="h-4 w-4" />
              Stop Monitoring
            </Button>
          </div>
          {!emailStatus?.configured && (
            <p className="text-sm text-muted-foreground mt-2">
              Configureer eerst EMAIL_USER en EMAIL_PASS omgevingsvariabelen om email functionaliteit te gebruiken.
            </p>
          )}
        </CardContent>
      </Card>

      <Separator />

      {/* Send Email Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Send className="h-5 w-5" />
            Email Versturen
          </CardTitle>
          <CardDescription>
            Verstuur een email naar gebruikers of belanghebbenden
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label htmlFor="to" className="block text-sm font-medium mb-1">
              Naar (email adres)
            </label>
            <Input
              id="to"
              type="email"
              value={emailForm.to}
              onChange={(e) => setEmailForm({ ...emailForm, to: e.target.value })}
              placeholder="gebruiker@voorbeeld.nl"
            />
          </div>
          
          <div>
            <label htmlFor="subject" className="block text-sm font-medium mb-1">
              Onderwerp
            </label>
            <Input
              id="subject"
              value={emailForm.subject}
              onChange={(e) => setEmailForm({ ...emailForm, subject: e.target.value })}
              placeholder="Onderwerp van de email"
            />
          </div>
          
          <div>
            <label htmlFor="text" className="block text-sm font-medium mb-1">
              Bericht
            </label>
            <Textarea
              id="text"
              value={emailForm.text}
              onChange={(e) => setEmailForm({ ...emailForm, text: e.target.value })}
              placeholder="Typ hier je bericht..."
              rows={6}
            />
          </div>
          
          <Button
            onClick={handleSendEmail}
            disabled={sendEmailMutation.isPending || !emailStatus?.configured}
            className="w-full"
          >
            {sendEmailMutation.isPending ? "Versturen..." : "Email Versturen"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
