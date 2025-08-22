
import { useState } from "react";
import Layout from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

export default function Settings() {
  const { toast } = useToast();
  const [selectedFeedType, setSelectedFeedType] = useState("all");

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

  return (
    <Layout>
      <div className="max-w-4xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Instellingen</h1>
          <p className="mt-2 text-gray-600">Configureer je JSON feeds en andere instellingen</p>
        </div>

        {/* JSON Feed Settings */}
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

        {/* Export Settings */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center">
              <i className="fas fa-download text-green-500 mr-2"></i>
              Export Instellingen
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                <div className="flex items-center">
                  <i className="fas fa-file-code text-blue-500 mr-2"></i>
                  <span className="text-sm font-medium">JSON Feed</span>
                </div>
                <Button 
                  variant="secondary" 
                  size="sm"
                  onClick={() => window.open('/api/feed/json', '_blank')}
                >
                  Open
                </Button>
              </div>
              
              <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                <div className="flex items-center">
                  <i className="fas fa-tv text-green-500 mr-2"></i>
                  <span className="text-sm font-medium">Yodeck Display</span>
                </div>
                <Button 
                  variant="secondary" 
                  size="sm"
                  onClick={() => window.open('/api/feed/yodeck', '_blank')}
                >
                  Open
                </Button>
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
      </div>
    </Layout>
  );
}
