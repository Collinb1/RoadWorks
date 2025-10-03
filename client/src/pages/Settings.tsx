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
import AnalyticsOverview from "@/components/AnalyticsOverview";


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
    file: '',
    whatsapp: ''
  });

  const [weblinks, setWeblinks] = useState([
    {
      id: 1,
      name: 'Verkeersinformatie',
      url: 'https://www.rijkswaterstaat.nl/verkeersinformatie',
      icon: 'fas fa-road',
      buttonText: 'Open',
      buttonColor: 'default'
    },
    {
      id: 2,
      name: 'Bereikbaarheidskaart',
      url: 'https://www.bereikbaarheidskaart.nl',
      icon: 'fas fa-map-marked-alt',
      buttonText: 'Kaart',
      buttonColor: 'green'
    },
    {
      id: 3,
      name: 'Wegwerkzaamheden',
      url: 'https://www.wegwerkzaamheden.nl',
      icon: 'fas fa-info-circle',
      buttonText: 'Info',
      buttonColor: 'blue'
    }
  ]);

  // Get email status
  const emailStatusQuery = useQuery({
    queryKey: ["/api/email/status"],
    queryFn: async () => {
      const response = await fetch("/api/email/status");
      if (!response.ok) throw new Error("Failed to fetch email status");
      return response.json();
    },
    refetchInterval: 5000,
    retry: false,
  });
  const { data: emailStatus } = emailStatusQuery;

  // Get AI settings
  const aiSettingsQuery = useQuery({
    queryKey: ["/api/settings/ai"],
    queryFn: async () => {
      const response = await fetch("/api/settings/ai");
      if (!response.ok) throw new Error("Failed to fetch AI settings");
      return response.json();
    },
    retry: false,
  });

  // Get AI prompts
  const aiPromptsQuery = useQuery({
    queryKey: ["/api/settings/ai-prompts"],
    queryFn: async () => {
      const response = await fetch("/api/settings/ai-prompts");
      if (!response.ok) throw new Error("Failed to fetch AI prompts");
      return response.json();
    },
    retry: false,
  });


  const feedOptions = [
    { value: "all", label: "Alle actieve meldingen", endpoint: "/api/feeds/scriptable" },
    { value: "tomorrow", label: "Alle geplande meldingen", endpoint: "/api/feeds/scriptable/tomorrow" }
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

  // Fetch weblinks
  const { data: weblinksData } = useQuery({
    queryKey: ['/api/settings/weblinks'],
    queryFn: async () => {
      const response = await fetch('/api/settings/weblinks');
      if (!response.ok) throw new Error('Failed to fetch weblinks');
      return response.json();
    }
  });

  // Save AI prompts mutation
  const saveAiPromptsMutation = useMutation({
    mutationFn: async (prompts: typeof aiPrompts) => {
      console.log('Saving AI prompts:', prompts);
      const response = await apiRequest("PUT", "/api/settings/ai-prompts", prompts);
      if (!response.ok) {
        const errorData = await response.json();
        console.error('Save AI prompts error response:', errorData);
        throw new Error(errorData.error || errorData.message || 'Onbekende fout');
      }
      const result = await response.json();
      console.log('Save AI prompts success:', result);
      return result;
    },
    onSuccess: (data) => {
      console.log('AI prompts saved successfully:', data);
      toast({
        title: "AI Prompts Opgeslagen",
        description: "De aangepaste AI prompts zijn succesvol opgeslagen",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/settings/ai-prompts"] });
    },
    onError: (error) => {
      console.error('AI prompts save error:', error);
      toast({
        title: "Fout bij opslaan",
        description: "Kon AI prompts niet opslaan: " + error.message,
        variant: "destructive",
      });
    },
  });

  const handleSaveAiPrompts = () => {
    // Validate required fields
    if (!aiPrompts.email.trim() || !aiPrompts.text.trim() || !aiPrompts.file.trim()) {
      toast({
        title: "Validatiefout",
        description: "Email, tekst en bestand prompts zijn verplicht",
        variant: "destructive",
      });
      return;
    }

    saveAiPromptsMutation.mutate(aiPrompts);
  };

  const addWeblink = () => {
    const newId = Math.max(...weblinks.map(w => w.id), 0) + 1;
    setWeblinks([...weblinks, {
      id: newId,
      name: '',
      url: '',
      icon: 'fas fa-link',
      buttonText: 'Open',
      buttonColor: 'default'
    }]);
  };

  const updateWeblink = (id: number, field: string, value: string) => {
    setWeblinks(weblinks.map(link => 
      link.id === id ? { ...link, [field]: value } : link
    ));
  };

  const removeWeblink = (id: number) => {
    setWeblinks(weblinks.filter(link => link.id !== id));
  };

  const handleSaveWeblinks = () => {
    // Validate required fields
    const invalidLinks = weblinks.filter(link => !link.name.trim() || !link.url.trim());
    if (invalidLinks.length > 0) {
      toast({
        title: "Validatiefout",
        description: "Alle weblinks moeten een naam en URL hebben",
        variant: "destructive",
      });
      return;
    }

    saveWeblinksMutation.mutate(weblinks);
  };

  // Load current settings on component mount
  useEffect(() => {
    const loadSettings = async () => {
      try {
        // Load AI prompts
        const aiPromptsResponse = await apiRequest("GET", "/api/settings/ai-prompts");
        const aiPromptsData = await aiPromptsResponse.json();
        if (aiPromptsData) {
          setAiPrompts({
            email: aiPromptsData.email || '',
            text: aiPromptsData.text || '',
            file: aiPromptsData.file || '',
            whatsapp: aiPromptsData.whatsapp || 'Maak Wegbeheer melding voor whatsapp'
          });
        }
      } catch (error) {
        console.log("Could not load AI prompts:", error);
        // Set default values if loading fails
        setAiPrompts({
          email: '',
          text: '',
          file: '',
          whatsapp: 'Maak Wegbeheer melding voor whatsapp'
        });
      }
    };
    loadSettings();
  }, []);

  // Update AI prompts when data changes
  useEffect(() => {
    console.log('AI prompts data changed:', aiPromptsData);
    if (aiPromptsData) {
      const newPrompts = {
        email: aiPromptsData.email || '',
        text: aiPromptsData.text || '',
        file: aiPromptsData.file || '',
        whatsapp: aiPromptsData.whatsapp || 'Maak Wegbeheer melding voor whatsapp'
      };
      console.log('Setting AI prompts state:', newPrompts);
      setAiPrompts(newPrompts);
    }
  }, [aiPromptsData]);

  // Load weblinks data when available
  useEffect(() => {
    if (weblinksData?.weblinks) {
      setWeblinks(weblinksData.weblinks);
    }
  }, [weblinksData]);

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

  // Weblinks mutation
  const saveWeblinksMutation = useMutation({
    mutationFn: async (links: typeof weblinks) => {
      const response = await fetch('/api/settings/weblinks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weblinks: links })
      });
      if (!response.ok) throw new Error('Failed to save weblinks');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/settings/weblinks'] });
      toast({
        title: "Succes",
        description: "Weblinks zijn opgeslagen",
      });
    },
    onError: () => {
      toast({
        title: "Fout",
        description: "Kon weblinks niet opslaan",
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

      <Tabs defaultValue="feeds" className="w-full">
        <TabsList className="grid w-full grid-cols-8">
          <TabsTrigger value="feeds">API Feeds</TabsTrigger>
          <TabsTrigger value="calendar">Calendar</TabsTrigger>
          <TabsTrigger value="ai">AI Prompts</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="email">Email</TabsTrigger>
          <TabsTrigger value="weblinks">Weblinks</TabsTrigger>
          <TabsTrigger value="melvin">Melvin</TabsTrigger>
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

              <div className="space-y-2">
                <Label>Narrow Casting Pagina</Label>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => window.open('/narrowcasting', '_blank')}
                    className="flex-1"
                  >
                    <i className="fas fa-tv mr-2"></i>
                    Open Narrow Casting Pagina
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => copyToClipboard(`${window.location.origin}/narrowcasting`)}
                    className="flex-shrink-0"
                  >
                    <i className="fas fa-copy mr-2"></i>
                    Kopieer Link
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Iframe Pagina</Label>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => window.open('/iframe', '_blank')}
                    className="flex-1"
                  >
                    <i className="fas fa-window-maximize mr-2"></i>
                    Open Iframe Pagina
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => copyToClipboard(`${window.location.origin}/iframe`)}
                    className="flex-shrink-0"
                  >
                    <i className="fas fa-copy mr-2"></i>
                    Kopieer Link
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Iframe Widget</Label>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => window.open('/public/iframe', '_blank')}
                    className="flex-1"
                  >
                    <i className="fas fa-code mr-2"></i>
                    Open Iframe Pagina
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => copyToClipboard(`<iframe src="${window.location.origin}/public/iframe" width="100%" height="600" frameborder="0"></iframe>`)}
                    className="flex-shrink-0"
                  >
                    <i className="fas fa-copy mr-2"></i>
                    Kopieer HTML Code
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Compact overzicht voor inbedding op externe websites
                </p>
              </div>

              <div className="bg-muted/50 p-4 rounded-lg">
                <h4 className="font-medium mb-2">Feed Beschrijving</h4>
                <p className="text-sm text-muted-foreground">
                  {selectedFeedType === "all"
                    ? "Deze feed bevat alle actieve wegwerkmeldingen en wordt continu bijgewerkt."
                    : selectedFeedType === "tomorrow"
                    ? "Deze feed bevat alle geplande meldingen die nog niet actief zijn, ongeacht de startdatum. Handig voor planning van werkzaamheden."
                    : "Deze feed bevat alle actieve wegwerkmeldingen en wordt continu bijgewerkt."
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

        <TabsContent value="analytics">
          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="flex items-center">
                <i className="fas fa-chart-bar text-purple-500 mr-2"></i>
                Bezoekersstatistieken
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Overzicht van bezoekers op publieke pagina's
              </p>
            </CardHeader>
            <CardContent>
              <AnalyticsOverview />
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
                <div className="space-y-2">
                  <Label htmlFor="ai-whatsapp-prompt">WhatsApp Template</Label>
                  <textarea
                    id="ai-whatsapp-prompt"
                    value={aiPrompts.whatsapp}
                    onChange={(e) => setAiPrompts({...aiPrompts, whatsapp: e.target.value})}
                    placeholder="Maak Wegbeheer melding voor whatsapp"
                    className="min-h-32 w-full p-2 border border-gray-300 rounded-md text-sm"
                  />
                  <p className="text-xs text-muted-foreground">
                    Tip: Je kunt deze template gebruiken als basis voor je WhatsApp berichten
                  </p>
                </div>
              </div>
              <div className="flex justify-between items-center">
                <Button 
                  onClick={async () => {
                    try {
                      const response = await fetch('/api/settings/cleanup-ai-prompts', {
                        method: 'DELETE'
                      });
                      const result = await response.json();

                      if (result.success) {
                        toast({
                          title: "Opgeruimd",
                          description: result.message,
                        });
                        queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
                      } else {
                        throw new Error(result.message);
                      }
                    } catch (error) {
                      toast({
                        title: "Fout",
                        description: "Kon AI prompt notificaties niet opruimen",
                        variant: "destructive",
                      });
                    }
                  }}
                  variant="outline"
                  size="sm"
                >
                  <i className="fas fa-trash mr-2"></i>
                  Ruim AI Prompt Meldingen Op
                </Button>

                <Button 
                  onClick={handleSaveAiPrompts}
                  disabled={saveAiPromptsMutation.isPending}
                >
                  {saveAiPromptsMutation.isPending ? (
                    <>
                      <i className="fas fa-spinner fa-spin mr-2"></i>
                      Opslaan...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-save mr-2"></i>
                      AI Prompts Opslaan
                    </>
                  )}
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

        <TabsContent value="weblinks">
          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="flex items-center">
                <i className="fas fa-external-link-alt text-blue-500 mr-2"></i>
                Bereikbaarheids Weblinks
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Configureer de weblinks die worden weergegeven in het dashboard
              </p>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                {weblinks.map((link) => (
                  <Card key={link.id} className="p-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor={`name-${link.id}`}>Naam</Label>
                        <Input
                          id={`name-${link.id}`}
                          value={link.name}
                          onChange={(e) => updateWeblink(link.id, 'name', e.target.value)}
                          placeholder="Bijv. Verkeersinformatie"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor={`url-${link.id}`}>URL</Label>
                        <Input
                          id={`url-${link.id}`}
                          value={link.url}
                          onChange={(e) => updateWeblink(link.id, 'url', e.target.value)}
                          placeholder="https://..."
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor={`icon-${link.id}`}>Icoon</Label>
                        <Select value={link.icon} onValueChange={(value) => updateWeblink(link.id, 'icon', value)}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="fas fa-road">
                              <i className="fas fa-road mr-2"></i>
                              Weg
                            </SelectItem>
                            <SelectItem value="fas fa-map-marked-alt">
                              <i className="fas fa-map-marked-alt mr-2"></i>
                              Kaart
                            </SelectItem>
                            <SelectItem value="fas fa-info-circle">
                              <i className="fas fa-info-circle mr-2"></i>
                              Info
                            </SelectItem>
                            <SelectItem value="fas fa-link">
                              <i className="fas fa-link mr-2"></i>
                              Link
                            </SelectItem>
                            <SelectItem value="fas fa-external-link-alt">
                              <i className="fas fa-external-link-alt mr-2"></i>
                              Externe Link
                            </SelectItem>
                            <SelectItem value="fas fa-globe">
                              <i className="fas fa-globe mr-2"></i>
                              Website
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor={`button-${link.id}`}>Button Tekst</Label>
                        <div className="flex gap-2">
                          <Input
                            id={`button-${link.id}`}
                            value={link.buttonText}
                            onChange={(e) => updateWeblink(link.id, 'buttonText', e.target.value)}
                            placeholder="Open"
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => removeWeblink(link.id)}
                            className="text-red-600 hover:text-red-800"
                          >
                            <i className="fas fa-trash"></i>
                          </Button>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2">
                      <Label htmlFor={`color-${link.id}`}>Button Kleur</Label>
                      <Select value={link.buttonColor} onValueChange={(value) => updateWeblink(link.id, 'buttonColor', value)}>
                        <SelectTrigger className="w-48">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="default">Standaard</SelectItem>
                          <SelectItem value="green">Groen</SelectItem>
                          <SelectItem value="blue">Blauw</SelectItem>
                          <SelectItem value="red">Rood</SelectItem>
                          <SelectItem value="yellow">Geel</SelectItem>
                          <SelectItem value="purple">Paars</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Preview */}
                    <div className="mt-4 p-3 bg-muted/30 rounded-lg">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center">
                          <i className={`${link.icon} text-muted-foreground mr-2`}></i>
                          <span className="text-sm font-medium">{link.name || 'Naam'}</span>
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          className={
                            link.buttonColor === 'green' ? 'bg-green-100 text-green-800 hover:bg-green-200' :
                            link.buttonColor === 'blue' ? 'bg-blue-100 text-blue-800 hover:bg-blue-200' :
                            link.buttonColor === 'red' ? 'bg-red-100 text-red-800 hover:bg-red-200' :
                            link.buttonColor === 'yellow' ? 'bg-yellow-100 text-yellow-800 hover:bg-yellow-200' :
                            link.buttonColor === 'purple' ? 'bg-purple-100 text-purple-800 hover:bg-purple-200' :
                            ''
                          }
                          disabled
                        >
                          {link.buttonText || 'Open'}
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>

              <div className="flex justify-between items-center">
                <Button
                  variant="outline"
                  onClick={addWeblink}
                >
                  <i className="fas fa-plus mr-2"></i>
                  Nieuwe Weblink Toevoegen
                </Button>

                <Button
                  onClick={handleSaveWeblinks}
                  disabled={saveWeblinksMutation.isPending}
                >
                  {saveWeblinksMutation.isPending ? (
                    <>
                      <i className="fas fa-spinner fa-spin mr-2"></i>
                      Opslaan...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-save mr-2"></i>
                      Weblinks Opslaan
                    </>
                  )}
                </Button>
              </div>

              <div className="p-4 bg-muted/50 rounded-lg">
                <div className="flex items-start space-x-2">
                  <i className="fas fa-info-circle text-blue-500 mt-0.5"></i>
                  <div className="text-sm text-muted-foreground">
                    <p className="font-medium mb-1">Informatie:</p>
                    <ul className="list-disc list-inside space-y-1">
                      <li>Deze weblinks worden weergegeven in de "Bereikbaarheids weblinks" sectie van het dashboard</li>
                      <li>Alle velden zijn verplicht voor elke weblink</li>
                      <li>De preview toont hoe de weblink eruit zal zien in het dashboard</li>
                      <li>Links openen in een nieuw tabblad wanneer gebruikers erop klikken</li>
                    </ul>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="melvin">
          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="flex items-center">
                <i className="fas fa-road text-orange-500 mr-2"></i>
                Melvin NDW Integratie
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-start space-x-2">
                  <i className="fas fa-info-circle text-blue-500 mt-0.5"></i>
                  <div className="text-sm text-blue-900">
                    <p className="font-medium mb-1">Over Melvin NDW</p>
                    <p className="mb-2">
                      Melvin is het NDW (Nationale Databank Wegverkeersgegevens) systeem voor wegwerkzaamheden in Nederland. 
                      Met deze integratie kun je automatisch wegwerkzaamheden importeren vanuit Melvin in je Wegbeheer app.
                    </p>
                    <p className="font-medium text-red-700">
                      <i className="fas fa-exclamation-triangle mr-1"></i>
                      Let op: Je hebt een geldig Melvin account nodig van NDW om deze functie te gebruiken.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <Label htmlFor="melvin-username">Melvin Gebruikersnaam</Label>
                  <Input
                    id="melvin-username"
                    placeholder="Voer je Melvin gebruikersnaam in"
                    defaultValue="C.barning@ravgooi.nl"
                    data-testid="input-melvin-username"
                  />
                </div>

                <div>
                  <Label htmlFor="melvin-password">Melvin Wachtwoord</Label>
                  <Input
                    id="melvin-password"
                    type="password"
                    placeholder="Voer je Melvin wachtwoord in"
                    defaultValue="kosgen-tykhef-bitV67"
                    data-testid="input-melvin-password"
                  />
                </div>

                <div>
                  <Label htmlFor="melvin-client-id">Client ID</Label>
                  <Input
                    id="melvin-client-id"
                    placeholder="melvin-frontend-prod"
                    defaultValue="melvin-frontend-prod"
                    data-testid="input-melvin-client-id"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Standaard: melvin-frontend-prod
                  </p>
                </div>

                <Button
                  className="w-full"
                  data-testid="button-import-melvin"
                  onClick={() => {
                    const username = (document.getElementById('melvin-username') as HTMLInputElement)?.value;
                    const password = (document.getElementById('melvin-password') as HTMLInputElement)?.value;
                    const clientId = (document.getElementById('melvin-client-id') as HTMLInputElement)?.value || 'melvin';

                    if (!username || !password) {
                      toast({
                        title: "Validatiefout",
                        description: "Gebruikersnaam en wachtwoord zijn verplicht",
                        variant: "destructive",
                      });
                      return;
                    }

                    // Import Melvin data for Gooi en Vechtstreek region - next 7 days
                    // Filter: alleen werkzaamheden waarbij hulpdiensten geen doorgang hebben
                    const today = new Date();
                    const sevenDaysFromNow = new Date(today.getTime() + (7 * 24 * 60 * 60 * 1000));
                    
                    fetch('/api/melvin/import', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        username,
                        password,
                        clientId,
                        params: {
                          startPeriod: today.toISOString(),
                          endPeriod: sevenDaysFromNow.toISOString(),
                          areaIds: [39], // RAV Gooi en Vechtstreek
                          published: true,
                          includeDetours: false
                        }
                      })
                    })
                      .then(async res => {
                        const data = await res.json();
                        if (res.ok && data.success) {
                          toast({
                            title: "✓ Import Succesvol",
                            description: `${data.imported} meldingen geïmporteerd naar wachtlijst, ${data.skipped} overgeslagen`,
                          });
                          queryClient.invalidateQueries({ queryKey: ['/api/melvin/pending'] });
                        } else {
                          const errorMsg = data.error || "Er ging iets mis bij het importeren";
                          const details = data.details ? `\n\nDetails: ${data.details}` : '';
                          toast({
                            title: "Import Mislukt",
                            description: errorMsg + details,
                            variant: "destructive",
                          });
                          console.error('Melvin import error:', data);
                        }
                      })
                      .catch(error => {
                        console.error('Melvin import error:', error);
                        let errorMessage = "Er ging iets mis bij het importeren. Probeer het later opnieuw.";
                        
                        if (error.message?.includes('401') || error.message?.includes('Authentication')) {
                          errorMessage = "Authenticatie mislukt. Controleer je Melvin gebruikersnaam en wachtwoord.";
                        } else if (error.message?.includes('500') || error.message?.includes('Internal server')) {
                          errorMessage = "Melvin server fout. Probeer het later opnieuw of neem contact op met NDW support.";
                        } else if (error.message) {
                          errorMessage = error.message;
                        }
                        
                        toast({
                          title: "Import Mislukt",
                          description: errorMessage,
                          variant: "destructive",
                        });
                      });
                  }}
                >
                  <i className="fas fa-download mr-2"></i>
                  Importeer Meldingen vanuit Melvin
                </Button>
              </div>

              <div className="p-4 bg-muted/50 rounded-lg">
                <div className="flex items-start space-x-2">
                  <i className="fas fa-lightbulb text-yellow-500 mt-0.5"></i>
                  <div className="text-sm text-muted-foreground">
                    <p className="font-medium mb-1">Tips:</p>
                    <ul className="list-disc list-inside space-y-1">
                      <li>Je Melvin inloggegevens worden niet opgeslagen</li>
                      <li>De import haalt alleen actieve en geplande meldingen op</li>
                      <li>Dubbele meldingen worden automatisch overgeslagen</li>
                      <li>Geïmporteerde meldingen krijgen de bron "melvin"</li>
                      <li>Coordinaten en locatie-informatie worden automatisch overgenomen</li>
                      <li>Alleen meldingen met plaatsnamen uit Gooi en Vechtstreek (Hilversum, Bussum, Naarden, Muiden, Laren, Blaricum, Huizen, Ankeveen, Kortenhoef, Loosdrecht, etc.) worden geïmporteerd</li>
                      <li>Meldingen worden gefilterd op basis van de locatie (city/district veld) in plaats van wegbeheerder</li>
                    </ul>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="system">
          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="flex items-center">
                <i className="fas fa-cog text-gray-500 mr-2"></i>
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
  );
}