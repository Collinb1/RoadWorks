import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import CalendarFeedManager from "@/components/CalendarFeedManager";


export default function Settings() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [selectedFeedType, setSelectedFeedType] = useState("all");
  const [emailSettings, setEmailSettings] = useState({
    smtpHost: "smtp.gmail.com",
    smtpPort: "587",
    imapHost: "imap.gmail.com",
    imapPort: "993",
    emailUser: "",
    emailPass: ""
  });

  const [aiPrompts, setAiPrompts] = useState({
    email: '',
    text: '',
    file: ''
  });

  // Get email status
  const emailStatusQuery = useQuery({
    queryKey: ["/api/email/status"],
    queryFn: async () => {
      const response = await fetch("/api/email/status");
      if (!response.ok) throw new Error("Failed to fetch email status");
      return response.json();
    },
    refetchInterval: 5000,
  });
  const { data: emailStatus } = emailStatusQuery;


  const feedOptions = [
    { value: "all", label: "Alle actieve meldingen", endpoint: "/api/feeds/iphone" },
    { value: "today", label: "Alleen meldingen van vandaag", endpoint: "/api/feeds/iphone/today" },
    { value: "tomorrow", label: "Alleen meldingen van morgen", endpoint: "/api/feeds/iphone/tomorrow" }
  ];

  const getCurrentFeedUrl = () => {
    const baseUrl = window.location.origin;
    const selectedOption = feedOptions.find(option => option.value === selectedFeedType);
    return `${baseUrl}${selectedOption?.endpoint}`;
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: "Gekopieerd",
      description: "URL is gekopieerd naar klembord",
    });
  };

  const openFeed = () => {
    window.open(getCurrentFeedUrl(), '_blank');
  };

  // Calculate if there are any changes from the default or loaded settings
  const hasChanges =
    emailSettings.emailUser !== (emailStatus?.config?.user || "") ||
    emailSettings.emailPass !== (emailStatus?.config?.pass || "") ||
    emailSettings.smtpHost !== (emailStatus?.config?.smtpHost || "smtp.gmail.com") ||
    emailSettings.smtpPort !== (emailStatus?.config?.smtpPort || "587") ||
    emailSettings.imapHost !== (emailStatus?.config?.imapHost || "imap.gmail.com") ||
    emailSettings.imapPort !== (emailStatus?.config?.imapPort || "993");


  // Save email settings mutation
  const saveEmailSettingsMutation = useMutation({
    mutationFn: async (settings: any) => {
      const response = await apiRequest("POST", "/api/settings/email", settings);
      return await response.json();
    },
    onSuccess: () => {
      toast({
        title: "Instellingen opgeslagen",
        description: "Email instellingen zijn succesvol opgeslagen",
      });
    },
    onError: (error) => {
      toast({
        title: "Fout bij opslaan",
        description: "Kon instellingen niet opslaan: " + error.message,
        variant: "destructive",
      });
    },
  });

  // Fetch AI prompts
  const { data: aiPromptsData } = useQuery({
    queryKey: ["/api/settings/ai-prompts"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/settings/ai-prompts");
      return response.json();
    }
  });

  // Update AI prompts when data changes
  useEffect(() => {
    if (aiPromptsData) {
      setAiPrompts({
        email: aiPromptsData.email || '',
        text: aiPromptsData.text || '',
        file: aiPromptsData.file || ''
      });
    }
  }, [aiPromptsData]);

  // Save AI prompts mutation
  const saveAiPromptsMutation = useMutation({
    mutationFn: async (prompts: typeof aiPrompts) => {
      const response = await apiRequest("PUT", "/api/settings/ai-prompts", prompts);
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "AI Prompts Opgeslagen",
        description: "De aangepaste AI prompts zijn succesvol opgeslagen",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/settings/ai-prompts"] });
    },
    onError: (error) => {
      toast({
        title: "Fout bij opslaan",
        description: "Kon AI prompts niet opslaan: " + error.message,
        variant: "destructive",
      });
    },
  });

  const handleSaveEmailSettings = () => {
    saveEmailSettingsMutation.mutate(emailSettings);
  };

  const handleSaveAiPrompts = () => {
    saveAiPromptsMutation.mutate(aiPrompts);
  };

  // Load current settings on component mount
  useEffect(() => {
    const loadSettings = async () => {
      try {
        // Load AI settings
        const aiResponse = await apiRequest("GET", "/api/settings/ai");
        const aiData = await aiResponse.json();
        if (aiData) {
          setAiPrompts({
            email: aiData.email || '',
            text: aiData.text || '',
            file: aiData.file || ''
          });
        }
      } catch (error) {
        console.log("Could not load AI settings:", error);
      }
    };
    loadSettings();
  }, []);

  // Auto-expiration setting
  const { data: autoExpirationData } = useQuery({
    queryKey: ['/api/settings/auto-expiration'],
    queryFn: async () => {
      const response = await fetch('/api/settings/auto-expiration');
      if (!response.ok) throw new Error('Failed to fetch auto-expiration setting');
      return response.json();
    }
  });

  const autoExpirationMutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      const response = await fetch('/api/settings/auto-expiration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled })
      });
      if (!response.ok) throw new Error('Failed to update auto-expiration setting');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/settings/auto-expiration'] });
      toast({
        title: "Succes",
        description: "Automatische vervaldatum instelling bijgewerkt",
      });
    },
    onError: () => {
      toast({
        title: "Fout",
        description: "Kon instelling niet bijwerken",
        variant: "destructive",
      });
    }
  });


  return (
    <div className="max-w-4xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Instellingen</h1>
          <p className="mt-2 text-gray-600">Configureer je JSON feeds en andere instellingen</p>
        </div>


        {/* Email Configuration Settings */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center">
              <i className="fas fa-envelope text-blue-500 mr-2"></i>
              Email Configuratie
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex items-center justify-between">
                <span>Email geconfigureerd:</span>
                <Badge variant={emailStatus?.configured ? "default" : "secondary"}>
                  {emailStatus?.configured ? "Ja" : "Nee"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>SMTP verbinding:</span>
                <Badge variant={emailStatus?.smtpReady ? "default" : "secondary"}>
                  {emailStatus?.smtpReady ? "Verbonden" : "Niet verbonden"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>IMAP verbinding:</span>
                <Badge variant={emailStatus?.imapConnected ? "default" : "secondary"}>
                  {emailStatus?.imapConnected ? "Verbonden" : "Niet verbonden"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Email monitoring:</span>
                <Badge variant={emailStatus?.isMonitoring ? "default" : "secondary"}>
                  {emailStatus?.isMonitoring ? "Actief" : "Inactief"}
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="email-user">Email Gebruiker</Label>
                <Input
                  id="email-user"
                  type="email"
                  value={emailSettings.emailUser}
                  onChange={(e) => setEmailSettings({...emailSettings, emailUser: e.target.value})}
                  placeholder="jouw@email.com"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email-pass">Email Wachtwoord</Label>
                <Input
                  id="email-pass"
                  type="password"
                  value={emailSettings.emailPass}
                  onChange={(e) => setEmailSettings({...emailSettings, emailPass: e.target.value})}
                  placeholder="jouw_app_wachtwoord"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="smtp-host">SMTP Host</Label>
                <Input
                  id="smtp-host"
                  value={emailSettings.smtpHost}
                  onChange={(e) => setEmailSettings({...emailSettings, smtpHost: e.target.value})}
                  placeholder="smtp.gmail.com"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="smtp-port">SMTP Poort</Label>
                <Input
                  id="smtp-port"
                  value={emailSettings.smtpPort}
                  onChange={(e) => setEmailSettings({...emailSettings, smtpPort: e.target.value})}
                  placeholder="587"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="imap-host">IMAP Host</Label>
                <Input
                  id="imap-host"
                  value={emailSettings.imapHost}
                  onChange={(e) => setEmailSettings({...emailSettings, imapHost: e.target.value})}
                  placeholder="imap.gmail.com"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="imap-port">IMAP Poort</Label>
                <Input
                  id="imap-port"
                  value={emailSettings.imapPort}
                  onChange={(e) => setEmailSettings({...emailSettings, imapPort: e.target.value})}
                  placeholder="993"
                />
              </div>
            </div>

            <div className="bg-muted/50 p-4 rounded-lg">
              <h4 className="font-medium mb-2">Configuratie Instructies</h4>
              <p className="text-sm text-muted-foreground mb-2">
                Om email functionaliteit te gebruiken, stel de volgende environment variables in:
              </p>
              <div className="space-y-1 text-sm font-mono bg-background p-2 rounded">
                <div>EMAIL_USER=jouw@email.com</div>
                <div>EMAIL_PASS=jouw_app_wachtwoord</div>
                <div>SMTP_HOST={emailSettings.smtpHost}</div>
                <div>SMTP_PORT={emailSettings.smtpPort}</div>
                <div>IMAP_HOST={emailSettings.imapHost}</div>
                <div>IMAP_PORT={emailSettings.imapPort}</div>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Voor Gmail: gebruik 2-factor authentication en een app-specific password.
              </p>
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={!hasChanges}
                onClick={async () => {
                  try {
                    const response = await fetch('/api/email/configure', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                      },
                      body: JSON.stringify(emailSettings),
                    });

                    if (response.ok) {
                      toast({
                        title: "Email Instellingen Opgeslagen",
                        description: "Email configuratie is bijgewerkt.",
                      });
                      // Refresh email status
                      emailStatusQuery.refetch();
                    } else {
                      const error = await response.json();
                      toast({
                        title: "Fout",
                        description: `Kon email instellingen niet opslaan: ${error.message || 'Onbekende fout'}`,
                        variant: "destructive",
                      });
                    }
                  } catch (error) {
                    toast({
                      title: "Fout",
                      description: "Kon email instellingen niet opslaan. Probeer opnieuw.",
                      variant: "destructive",
                    });
                  }
                }}
              >
                <i className="fas fa-save mr-2"></i>
                Configuratie Opslaan
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    const response = await fetch("/api/email/test", { method: "POST" });
                    const result = await response.json();
                    toast({
                      title: response.ok ? "Test Geslaagd" : "Test Gefaald",
                      description: result.message,
                      variant: response.ok ? "default" : "destructive"
                    });
                  } catch (error) {
                    toast({
                      title: "Test Fout",
                      description: "Kon test email niet versturen",
                      variant: "destructive",
                    });
                  }
                }}
                className="flex-1"
              >
                <i className="fas fa-paper-plane mr-2"></i>
                Test Email
              </Button>
              <Button
                variant="outline"
                onClick={() => window.open('/email', '_blank')}
                className="flex-1"
              >
                <i className="fas fa-external-link-alt mr-2"></i>
                Email Beheer
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* AI Prompt Configuration */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center">
              <i className="fas fa-robot text-green-500 mr-2"></i>
              AI Prompt Configuratie
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="ai-email-prompt">AI Prompt voor Email</Label>
                <Input
                  id="ai-email-prompt"
                  value={aiPrompts.email}
                  onChange={(e) => setAiPrompts({...aiPrompts, email: e.target.value})}
                  placeholder="Verwerk deze e-mail met de volgende instructies: ..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ai-text-prompt">AI Prompt voor Tekst</Label>
                <Input
                  id="ai-text-prompt"
                  value={aiPrompts.text}
                  onChange={(e) => setAiPrompts({...aiPrompts, text: e.target.value})}
                  placeholder="Analyseer deze tekst met de volgende instructies: ..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ai-file-prompt">AI Prompt voor Bestanden</Label>
                <Input
                  id="ai-file-prompt"
                  value={aiPrompts.file}
                  onChange={(e) => setAiPrompts({...aiPrompts, file: e.target.value})}
                  placeholder="Verwerk dit bestand met de volgende instructies: ..."
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={handleSaveAiPrompts}>
                <i className="fas fa-save mr-2"></i>
                AI Prompts Opslaan
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Export Settings */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center">
              <i className="fas fa-download text-green-500 mr-2"></i>
              Export Instellingen
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {/* API Feeds */}
              <div>
                <h4 className="font-medium mb-3">API Feeds</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div className="flex items-center">
                      <i className="fas fa-mobile-alt text-blue-500 mr-2"></i>
                      <span className="text-sm font-medium">Scriptable Feed</span>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => copyToClipboard(`${window.location.origin}/api/feeds/scriptable`)}
                      >
                        <i className="fas fa-copy"></i>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => window.open('/api/feeds/scriptable', '_blank')}
                      >
                        Open
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div className="flex items-center">
                      <i className="fas fa-calendar-day text-orange-500 mr-2"></i>
                      <span className="text-sm font-medium">Morgen Feed</span>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => copyToClipboard(`${window.location.origin}/api/feeds/scriptable/tomorrow`)}
                      >
                        <i className="fas fa-copy"></i>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => window.open('/api/feeds/scriptable/tomorrow', '_blank')}
                      >
                        Open
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div className="flex items-center">
                      <i className="fas fa-calendar text-blue-500 mr-2"></i>
                      <span className="text-sm font-medium">Agenda Feed (Actief)</span>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => copyToClipboard(`${window.location.origin}/api/calendar/feed/active.ics`)}
                      >
                        <i className="fas fa-copy"></i>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => window.open('/api/calendar/feed/active.ics', '_blank')}
                      >
                        Download
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div className="flex items-center">
                      <i className="fas fa-calendar-alt text-green-500 mr-2"></i>
                      <span className="text-sm font-medium">Agenda Feed (Alle)</span>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => copyToClipboard(`${window.location.origin}/api/calendar/feed/all.ics`)}
                      >
                        <i className="fas fa-copy"></i>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => window.open('/api/calendar/feed/all.ics', '_blank')}
                      >
                        Download
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div className="flex items-center">
                      <i className="fas fa-file-code text-blue-500 mr-2"></i>
                      <span className="text-sm font-medium">JSON Feed</span>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => copyToClipboard(`${window.location.origin}/api/feed/json`)}
                      >
                        <i className="fas fa-copy"></i>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => window.open('/api/feed/json', '_blank')}
                      >
                        Open
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div className="flex items-center">
                      <i className="fas fa-tv text-green-500 mr-2"></i>
                      <span className="text-sm font-medium">Yodeck Display</span>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => copyToClipboard(`${window.location.origin}/api/feed/yodeck`)}
                      >
                        <i className="fas fa-copy"></i>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => window.open('/api/feed/yodeck', '_blank')}
                      >
                        Open
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div className="flex items-center">
                      <i className="fas fa-file-pdf text-red-500 mr-2"></i>
                      <span className="text-sm font-medium">PDF Export</span>
                    </div>
                    <Button variant="secondary" size="sm">
                      Export
                    </Button>
                  </div>
                </div>
              </div>

              {/* Quick Links */}
              <div>
                <h4 className="font-medium mb-3">Snelle Toegang</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>iPhone/Scriptable URL (Alle actieve meldingen)</Label>
                    <div className="flex gap-2">
                      <Input
                        value={`${window.location.origin}/api/feeds/scriptable`}
                        readOnly
                        className="font-mono text-sm"
                      />
                      <Button
                        variant="outline"
                        onClick={() => copyToClipboard(`${window.location.origin}/api/feeds/scriptable`)}
                        className="flex-shrink-0"
                      >
                        <i className="fas fa-copy"></i>
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>iPhone/Scriptable URL (Morgen)</Label>
                    <div className="flex gap-2">
                      <Input
                        value={`${window.location.origin}/api/feeds/scriptable/tomorrow`}
                        readOnly
                        className="font-mono text-sm"
                      />
                      <Button
                        variant="outline"
                        onClick={() => copyToClipboard(`${window.location.origin}/api/feeds/scriptable/tomorrow`)}
                        className="flex-shrink-0"
                      >
                        <i className="fas fa-copy"></i>
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Usage Instructions */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <i className="fas fa-info-circle text-purple-500 mr-2"></i>
              Gebruiksinstructies
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <h4 className="font-medium mb-2">iPhone/iOS Gebruik</h4>
                <p className="text-sm text-muted-foreground mb-2">
                  Gebruik de JSON feed URL in je iPhone apps of shortcut automations om wegwerkmeldingen op te halen.
                </p>
                <div className="bg-muted/50 p-3 rounded font-mono text-xs">
                  fetch('{getCurrentFeedUrl()}')
                </div>
              </div>

              <div>
                <h4 className="font-medium mb-2">API Response Format</h4>
                <p className="text-sm text-muted-foreground">
                  De JSON response bevat een items array met melding details zoals titel, locatie, start/einddatum, werktype en coördinaten.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="feeds" className="w-full">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="feeds">API Feeds</TabsTrigger>
            <TabsTrigger value="calendar">Calendar</TabsTrigger>
            <TabsTrigger value="ai">AI Prompts</TabsTrigger>
            <TabsTrigger value="email">Email</TabsTrigger>
            <TabsTrigger value="system">Systeem</TabsTrigger>
          </TabsList>
          <TabsContent value="feeds">
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <i className="fas fa-mobile-alt text-blue-500 mr-2"></i>
                  JSON Feed Instellingen
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="feed-type">Feed Type</Label>
                  <Select value={selectedFeedType} onValueChange={setSelectedFeedType}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecteer feed type" />
                    </SelectTrigger>
                    <SelectContent>
                      {feedOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="feed-url">Feed URL</Label>
                  <div className="flex gap-2">
                    <Input
                      id="feed-url"
                      value={getCurrentFeedUrl()}
                      readOnly
                      className="font-mono text-sm"
                    />
                    <Button
                      variant="outline"
                      onClick={() => copyToClipboard(getCurrentFeedUrl())}
                      className="flex-shrink-0"
                    >
                      <i className="fas fa-copy mr-2"></i>
                      Kopieer
                    </Button>
                    <Button
                      variant="outline"
                      onClick={openFeed}
                      className="flex-shrink-0"
                    >
                      <i className="fas fa-external-link-alt mr-2"></i>
                      Open
                    </Button>
                  </div>
                </div>

                <div className="bg-muted/50 p-4 rounded-lg">
                  <h4 className="font-medium mb-2">Feed Beschrijving</h4>
                  <p className="text-sm text-muted-foreground">
                    {selectedFeedType === "all"
                      ? "Deze feed bevat alle actieve wegwerkmeldingen en wordt continu bijgewerkt."
                      : selectedFeedType === "today"
                      ? "Deze feed bevat alleen meldingen waarvan de startdatum vandaag is. Ideaal voor dagelijkse updates."
                      : "Deze feed bevat alleen meldingen waarvan de startdatum morgen is. Handig voor planning van morgenwerkzaamheden."
                    }
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="calendar">
            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <i className="fas fa-calendar-alt text-blue-500 mr-2"></i>
                  Agenda Feed Instellingen
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CalendarFeedManager />
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="ai">
            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <i className="fas fa-robot text-green-500 mr-2"></i>
                  AI Prompt Configuratie
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="ai-email-prompt">AI Prompt voor Email</Label>
                    <Input
                      id="ai-email-prompt"
                      value={aiPrompts.email}
                      onChange={(e) => setAiPrompts({...aiPrompts, email: e.target.value})}
                      placeholder="Verwerk deze e-mail met de volgende instructies: ..."
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ai-text-prompt">AI Prompt voor Tekst</Label>
                    <Input
                      id="ai-text-prompt"
                      value={aiPrompts.text}
                      onChange={(e) => setAiPrompts({...aiPrompts, text: e.target.value})}
                      placeholder="Analyseer deze tekst met de volgende instructies: ..."
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ai-file-prompt">AI Prompt voor Bestanden</Label>
                    <Input
                      id="ai-file-prompt"
                      value={aiPrompts.file}
                      onChange={(e) => setAiPrompts({...aiPrompts, file: e.target.value})}
                      placeholder="Verwerk dit bestand met de volgende instructies: ..."
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button onClick={handleSaveAiPrompts}>
                    <i className="fas fa-save mr-2"></i>
                    AI Prompts Opslaan
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="email">
            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <i className="fas fa-envelope text-blue-500 mr-2"></i>
                  Email Configuratie
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex items-center justify-between">
                    <span>Email geconfigureerd:</span>
                    <Badge variant={emailStatus?.configured ? "default" : "secondary"}>
                      {emailStatus?.configured ? "Ja" : "Nee"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>SMTP verbinding:</span>
                    <Badge variant={emailStatus?.smtpReady ? "default" : "secondary"}>
                      {emailStatus?.smtpReady ? "Verbonden" : "Niet verbonden"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>IMAP verbinding:</span>
                    <Badge variant={emailStatus?.imapConnected ? "default" : "secondary"}>
                      {emailStatus?.imapConnected ? "Verbonden" : "Niet verbonden"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Email monitoring:</span>
                    <Badge variant={emailStatus?.isMonitoring ? "default" : "secondary"}>
                      {emailStatus?.isMonitoring ? "Actief" : "Inactief"}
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="email-user">Email Gebruiker</Label>
                    <Input
                      id="email-user"
                      type="email"
                      value={emailSettings.emailUser}
                      onChange={(e) => setEmailSettings({...emailSettings, emailUser: e.target.value})}
                      placeholder="jouw@email.com"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email-pass">Email Wachtwoord</Label>
                    <Input
                      id="email-pass"
                      type="password"
                      value={emailSettings.emailPass}
                      onChange={(e) => setEmailSettings({...emailSettings, emailPass: e.target.value})}
                      placeholder="jouw_app_wachtwoord"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="smtp-host">SMTP Host</Label>
                    <Input
                      id="smtp-host"
                      value={emailSettings.smtpHost}
                      onChange={(e) => setEmailSettings({...emailSettings, smtpHost: e.target.value})}
                      placeholder="smtp.gmail.com"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="smtp-port">SMTP Poort</Label>
                    <Input
                      id="smtp-port"
                      value={emailSettings.smtpPort}
                      onChange={(e) => setEmailSettings({...emailSettings, smtpPort: e.target.value})}
                      placeholder="587"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="imap-host">IMAP Host</Label>
                    <Input
                      id="imap-host"
                      value={emailSettings.imapHost}
                      onChange={(e) => setEmailSettings({...emailSettings, imapHost: e.target.value})}
                      placeholder="imap.gmail.com"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="imap-port">IMAP Poort</Label>
                    <Input
                      id="imap-port"
                      value={emailSettings.imapPort}
                      onChange={(e) => setEmailSettings({...emailSettings, imapPort: e.target.value})}
                      placeholder="993"
                    />
                  </div>
                </div>

                <div className="bg-muted/50 p-4 rounded-lg">
                  <h4 className="font-medium mb-2">Configuratie Instructies</h4>
                  <p className="text-sm text-muted-foreground mb-2">
                    Om email functionaliteit te gebruiken, stel de volgende environment variables in:
                  </p>
                  <div className="space-y-1 text-sm font-mono bg-background p-2 rounded">
                    <div>EMAIL_USER=jouw@email.com</div>
                    <div>EMAIL_PASS=jouw_app_wachtwoord</div>
                    <div>SMTP_HOST={emailSettings.smtpHost}</div>
                    <div>SMTP_PORT={emailSettings.smtpPort}</div>
                    <div>IMAP_HOST={emailSettings.imapHost}</div>
                    <div>IMAP_PORT={emailSettings.imapPort}</div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Voor Gmail: gebruik 2-factor authentication en een app-specific password.
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={!hasChanges}
                    onClick={async () => {
                      try {
                        const response = await fetch('/api/email/configure', {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                          },
                          body: JSON.stringify(emailSettings),
                        });

                        if (response.ok) {
                          toast({
                            title: "Email Instellingen Opgeslagen",
                            description: "Email configuratie is bijgewerkt.",
                          });
                          // Refresh email status
                          emailStatusQuery.refetch();
                        } else {
                          const error = await response.json();
                          toast({
                            title: "Fout",
                            description: `Kon email instellingen niet opslaan: ${error.message || 'Onbekende fout'}`,
                            variant: "destructive",
                          });
                        }
                      } catch (error) {
                        toast({
                          title: "Fout",
                          description: "Kon email instellingen niet opslaan. Probeer opnieuw.",
                          variant: "destructive",
                        });
                      }
                    }}
                  >
                    <i className="fas fa-save mr-2"></i>
                    Configuratie Opslaan
                  </Button>
                  <Button
                    variant="outline"
                    onClick={async () => {
                      try {
                        const response = await fetch("/api/email/test", { method: "POST" });
                        const result = await response.json();
                        toast({
                          title: response.ok ? "Test Geslaagd" : "Test Gefaald",
                          description: result.message,
                          variant: response.ok ? "default" : "destructive"
                        });
                      } catch (error) {
                        toast({
                          title: "Test Fout",
                          description: "Kon test email niet versturen",
                          variant: "destructive",
                        });
                      }
                    }}
                    className="flex-1"
                  >
                    <i className="fas fa-paper-plane mr-2"></i>
                    Test Email
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => window.open('/email', '_blank')}
                    className="flex-1"
                  >
                    <i className="fas fa-external-link-alt mr-2"></i>
                    Email Beheer
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="system" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <i className="fas fa-cogs mr-2 text-gray-600"></i>
                  Systeem Instellingen
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 border rounded-lg">
                    <div className="space-y-1">
                      <h3 className="text-sm font-medium">Automatische Vervaldatum Updates</h3>
                      <p className="text-sm text-muted-foreground">
                        Zet actieve meldingen automatisch op 'voltooid' wanneer de einddatum is verstreken
                      </p>
                    </div>
                    <Switch
                      checked={autoExpirationData?.enabled ?? true}
                      onCheckedChange={(enabled) => autoExpirationMutation.mutate(enabled)}
                      disabled={autoExpirationMutation.isPending}
                    />
                  </div>

                  <div className="p-4 bg-muted/50 rounded-lg">
                    <div className="flex items-start space-x-2">
                      <i className="fas fa-info-circle text-blue-500 mt-0.5"></i>
                      <div className="text-sm text-muted-foreground">
                        <p className="font-medium mb-1">Hoe het werkt:</p>
                        <ul className="list-disc list-inside space-y-1">
                          <li>Wanneer ingeschakeld: Meldingen met status 'actief' worden automatisch op 'voltooid' gezet als de einddatum in het verleden ligt</li>
                          <li>Wanneer uitgeschakeld: Meldingen blijven op 'actief' staan, ook na de einddatum</li>
                          <li>Dit wordt gecontroleerd wanneer de update-expired endpoint wordt aangeroepen</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}