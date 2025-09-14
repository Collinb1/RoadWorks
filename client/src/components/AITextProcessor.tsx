import { useState, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { isUnauthorizedError } from "@/lib/authUtils";

export default function AITextProcessor() {
  const [inputText, setInputText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [processingMode, setProcessingMode] = useState<'text' | 'file'>('text');
  const [previewMode, setPreviewMode] = useState(false);
  const [previewData, setPreviewData] = useState<any>(null);
  const [originalText, setOriginalText] = useState("");
  const [fileInfo, setFileInfo] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const previewFileMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/ai/preview-file', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Unknown error' }));
        throw new Error(errorData.message || `HTTP ${response.status}: Failed to preview file`);
      }

      const data = await response.json();

      if (data.skipped === true || data.success === false) {
        throw new Error(data.message || "Bestand bevat geen informatie over wegwerkzaamheden");
      }

      if (data.success && data.data) {
        return data;
      }

      throw new Error(data.message || "Onverwachte response van server");
    },
    onSuccess: (data) => {
      setPreviewData(data.data);
      setOriginalText(data.extractedText || "Tekst geëxtraheerd uit bestand");
      setFileInfo(data.fileInfo || null);
      setPreviewMode(true);
    },
    onError: (error) => {
      console.error("File preview error:", error);

      if (isUnauthorizedError(error)) {
        toast({
          title: "Niet geautoriseerd",
          description: "Je bent uitgelogd. Opnieuw inloggen...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }

      const errorMessage = error instanceof Error ? error.message : String(error);

      if (errorMessage.includes('quota') || errorMessage.includes('429')) {
        toast({
          title: "AI Quota Overschreden",
          description: "OpenAI quota is overschreden. Stel een geldige API key in via Secrets of probeer later opnieuw.",
          variant: "destructive",
        });
      } else if (errorMessage.includes('skipped') || errorMessage.includes('geen informatie') || errorMessage.includes('niet relevant')) {
        toast({
          title: "Bestand niet relevant",
          description: "Het bestand bevat geen informatie over wegwerkzaamheden met wegafsluitingen.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Fout bij preview",
          description: "Kon bestand niet preview met AI: " + errorMessage,
          variant: "destructive",
        });
      }
    },
  });

  const previewTextMutation = useMutation({
    mutationFn: async (text: string) => {
      const response = await apiRequest("POST", "/api/ai/preview-text", { text });
      const data = await response.json();

      // Check if the response indicates the text was skipped or explicitly marked as failed
      if (data.skipped === true || data.success === false) {
        throw new Error(data.message || "Tekst bevat geen informatie over wegwerkzaamheden");
      }

      if (data.success && data.data) {
        return data;
      }

      throw new Error(data.message || "Onverwachte response van server");
    },
    onSuccess: (data) => {
      setPreviewData(data.data);
      setOriginalText(data.originalText);
      setPreviewMode(true);
    },
    onError: (error) => {
      console.error("Preview error:", error);

      if (isUnauthorizedError(error)) {
        toast({
          title: "Niet geautoriseerd",
          description: "Je bent uitgelogd. Opnieuw inloggen...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }

      const errorMessage = error instanceof Error ? error.message : String(error);

      if (errorMessage.includes('quota') || errorMessage.includes('429')) {
        toast({
          title: "AI Quota Overschreden",
          description: "OpenAI quota is overschreden. Stel een geldige API key in via Secrets of probeer later opnieuw.",
          variant: "destructive",
        });
      } else if (errorMessage.includes('skipped') || errorMessage.includes('geen informatie') || errorMessage.includes('niet relevant')) {
        toast({
          title: "Tekst niet relevant",
          description: "De ingevoerde tekst bevat geen informatie over wegwerkzaamheden met wegafsluitingen.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Fout bij verwerking",
          description: "Kon tekst niet verwerken met AI: " + errorMessage,
          variant: "destructive",
        });
      }
    },
  });

  const saveNotificationMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiRequest("POST", "/api/ai/save-notification", { 
        data, 
        fileInfo: fileInfo 
      });
      return await response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Melding opgeslagen",
        description: "Nieuwe melding is aangemaakt op basis van de AI-analyse",
      });
      handleClear();
      setPreviewMode(false);
      setPreviewData(null);
      // Invalidate queries to refresh data
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
    },
    onError: (error) => {
      console.error("Save error:", error);
      toast({
        title: "Fout bij opslaan",
        description: "Kon melding niet opslaan: " + (error instanceof Error ? error.message : String(error)),
        variant: "destructive",
      });
    },
  });

  const processTextMutation = useMutation({
    mutationFn: async (text: string) => {
      const response = await apiRequest("POST", "/api/ai/process-text", { text });
      const data = await response.json();

      // Check if the response indicates the text was skipped or explicitly marked as failed
      if (data.skipped === true || data.success === false) {
        throw new Error(data.message || "Tekst bevat geen informatie over wegwerkzaamheden");
      }

      // If we have notification data (ID field), it's a success
      if (data.id) {
        return data;
      }

      // If no ID field and no explicit success/skip markers, throw error
      throw new Error(data.message || "Onverwachte response van server");
    },
    onSuccess: (data) => {
      toast({
        title: "Tekst succesvol verwerkt",
        description: "Nieuwe melding is aangemaakt op basis van de AI-analyse",
      });
      setInputText("");
      // Invalidate queries to refresh data
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
    },
    onError: (error) => {
      console.error("Text processing error:", error);

      if (isUnauthorizedError(error)) {
        toast({
          title: "Niet geautoriseerd",
          description: "Je bent uitgelogd. Opnieuw inloggen...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }

      const errorMessage = error instanceof Error ? error.message : String(error);

      // Check if it's a quota error
      if (errorMessage.includes('quota') || errorMessage.includes('429')) {
        toast({
          title: "AI Quota Overschreden",
          description: "OpenAI quota is overschreden. Stel een geldige API key in via Secrets of probeer later opnieuw.",
          variant: "destructive",
        });
      } else if (errorMessage.includes('skipped') || errorMessage.includes('geen informatie') || errorMessage.includes('niet relevant')) {
        toast({
          title: "Tekst niet relevant",
          description: "De ingevoerde tekst bevat geen informatie over wegwerkzaamheden met wegafsluitingen.",
          variant: "destructive",
        });
      } else if (errorMessage.includes('Failed to save AI prompts') || errorMessage.includes('500')) {
        toast({
          title: "Server fout",
          description: "Er is een serverfout opgetreden. Probeer het opnieuw.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Fout bij verwerking",
          description: "Kon tekst niet verwerken met AI: " + errorMessage,
          variant: "destructive",
        });
      }
    },
  });

  const processFileMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);

      // Use apiRequest instead of direct fetch to ensure proper headers
      const response = await fetch('/api/ai/process-file', {
        method: 'POST',
        body: formData,
        credentials: 'include', // Include cookies for authentication
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Unknown error' }));
        throw new Error(errorData.message || `HTTP ${response.status}: Failed to process file`);
      }

      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Bestand succesvol verwerkt",
        description: `Nieuwe melding is aangemaakt. ${data.documentUploaded ? 'Origineel bestand is toegevoegd.' : ''}`,
      });
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      // Invalidate queries to refresh data
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
    },
    onError: (error) => {
      console.error("File processing error:", error);

      if (isUnauthorizedError(error)) {
        toast({
          title: "Niet geautoriseerd",
          description: "Je bent uitgelogd. Opnieuw inloggen...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }

      // Check if it's a quota error
      if (error.message && (error.message.includes('quota') || error.message.includes('429'))) {
        toast({
          title: "AI Quota Overschreden",
          description: "OpenAI quota is overschreden. Bestand is wel geüpload maar als basis melding. Controleer en bewerk handmatig.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Fout bij bestandsverwerking",
          description: "Kon bestand niet verwerken: " + (error.message || "Onbekende fout"),
          variant: "destructive",
        });
      }
    },
  });

  const handlePreview = () => {
    if (processingMode === 'text') {
      if (!inputText.trim()) {
        toast({
          title: "Geen tekst",
          description: "Voer eerst tekst in voor preview",
          variant: "destructive",
        });
        return;
      }
      previewTextMutation.mutate(inputText.trim());
    } else {
      if (!selectedFile) {
        toast({
          title: "Geen bestand",
          description: "Selecteer eerst een bestand voor preview",
          variant: "destructive",
        });
        return;
      }
      previewFileMutation.mutate(selectedFile);
    }
  };

  const handleProcess = () => {
    if (processingMode === 'text') {
      if (!inputText.trim()) {
        toast({
          title: "Geen tekst",
          description: "Voer eerst tekst in om te verwerken",
          variant: "destructive",
        });
        return;
      }
      processTextMutation.mutate(inputText.trim());
    } else {
      if (!selectedFile) {
        toast({
          title: "Geen bestand",
          description: "Selecteer eerst een bestand om te verwerken",
          variant: "destructive",
        });
        return;
      }
      processFileMutation.mutate(selectedFile);
    }
  };

  const handleAcceptPreview = () => {
    if (previewData) {
      saveNotificationMutation.mutate(previewData);
    }
  };

  const handleRejectPreview = () => {
    setPreviewMode(false);
    setPreviewData(null);
    setOriginalText("");
  };

  const handleClear = () => {
    setInputText("");
    setSelectedFile(null);
    setPreviewMode(false);
    setPreviewData(null);
    setOriginalText("");
    setFileInfo(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    // Reset input value to allow re-selecting the same file
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    const allowedTypes = [
      'application/pdf',
      'text/plain',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-powerpoint'
    ];

    const fileExtension = file.name.toLowerCase().split('.').pop();
    const allowedExtensions = ['pdf', 'txt', 'docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt'];

    if (!allowedTypes.includes(file.type) && !allowedExtensions.includes(fileExtension || '')) {
      toast({
        title: "Ongeldig bestandstype",
        description: `Bestandstype '${fileExtension}' wordt niet ondersteund. Ondersteunde formaten: PDF, Word, Excel, PowerPoint, TXT`,
        variant: "destructive",
      });
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: "Bestand te groot",
        description: `Bestand is ${(file.size / 1024 / 1024).toFixed(1)}MB. Maximum bestandsgrootte is 10MB`,
        variant: "destructive",
      });
      return;
    }

    console.log("File selected:", {
      name: file.name,
      type: file.type,
      size: file.size,
      extension: fileExtension
    });

    setSelectedFile(file);
  };

  const isProcessing = processTextMutation.isPending || processFileMutation.isPending || previewTextMutation.isPending || previewFileMutation.isPending || saveNotificationMutation.isPending;
  const canProcess = processingMode === 'text'
    ? inputText.trim().length > 10 && !isProcessing
    : selectedFile && !isProcessing;
  const canPreview = (processingMode === 'text' && inputText.trim().length > 10 && !isProcessing) || 
                    (processingMode === 'file' && selectedFile && !isProcessing);

  const formatDateTime = (date: Date | string | null | undefined) => {
    if (!date) {
      return 'Niet gespecificeerd';
    }
    if (typeof date === 'string') {
      const dateObj = new Date(date);
      return !isNaN(dateObj.getTime()) ? dateObj.toLocaleString('nl-NL', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }) : 'Ongeldig datum formaat';
    }
    if (date instanceof Date) {
      return date.toLocaleString('nl-NL', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    }
    return 'Ongeldig datum formaat';
  };


  if (previewMode && previewData) {
    return (
      <Card className="w-full max-w-none">
        <CardHeader>
          <CardTitle className="flex items-center text-lg font-medium">
            <i className="fas fa-eye text-blue-500 mr-2"></i>
            AI Verwerking - Controle
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-muted-foreground">Titel</label>
                <p className="mt-1 font-medium">{previewData.title}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-muted-foreground">Type werk</label>
                <p className="mt-1">{previewData.workType}</p>
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-muted-foreground">Beschrijving</label>
              <p className="mt-1 text-sm">{previewData.description}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="text-sm font-medium text-muted-foreground">Locatie</label>
                <p className="mt-1">{previewData.location}</p>
                {previewData.latitude && previewData.longitude && (
                  <p className="text-xs text-green-600 mt-1">
                    ✓ Locatie automatisch gevonden
                  </p>
                )}
              </div>
              <div>
                <label className="text-sm font-medium text-muted-foreground">Startdatum</label>
                <p className="mt-1 font-bold">
                  {previewData.startDate && previewData.startDate !== 'null' && typeof previewData.startDate === 'string' ? (
                    (() => {
                      const dateObj = new Date(previewData.startDate);
                      return !isNaN(dateObj.getTime()) ? dateObj.toLocaleString('nl-NL', {
                        day: '2-digit',
                        month: 'long',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      }) : 'Ongeldig datum formaat';
                    })()
                  ) : previewData.startDate && previewData.startDate !== 'null' && previewData.startDate instanceof Date ? (
                    previewData.startDate.toLocaleString('nl-NL', {
                      day: '2-digit',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })
                  ) : (
                    'Geen startdatum opgegeven'
                  )}
                </p>
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-muted-foreground">Einddatum</label>
              <p className="mt-1">
                {previewData.endDate && previewData.endDate !== 'null' && typeof previewData.endDate === 'string' ? (
                  (() => {
                    const dateObj = new Date(previewData.endDate);
                    return !isNaN(dateObj.getTime()) ? dateObj.toLocaleString('nl-NL', {
                      day: '2-digit',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    }) : 'Ongeldig datum formaat';
                  })()
                ) : previewData.endDate && previewData.endDate !== 'null' && previewData.endDate instanceof Date ? (
                  previewData.endDate.toLocaleString('nl-NL', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })
                ) : (
                  'Geen einddatum opgegeven'
                )}
              </p>
            </div>

            {previewData.alternativeRoute && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">Alternatieve route</label>
                <p className="mt-1 text-sm">{previewData.alternativeRoute}</p>
              </div>
            )}

            {previewData.specialNotes && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">Bijzonderheden</label>
                <p className="mt-1 text-sm">{previewData.specialNotes}</p>
              </div>
            )}

            {previewData.emergencyServicesAccess && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">Toegang hulpdiensten</label>
                <p className="mt-1 text-sm">{previewData.emergencyServicesAccess}</p>
              </div>
            )}

            {previewData.whatsappTemplate && (
              <div className="mt-6 border-t pt-6">
                <label className="text-sm font-medium text-muted-foreground">
                  <i className="fab fa-whatsapp mr-2 text-green-500"></i>
                  WhatsApp Template (AI gegenereerd)
                </label>
                <div className="mt-2 p-3 bg-green-50 border border-green-200 rounded-md">
                  <pre className="whitespace-pre-wrap text-sm text-gray-800 font-mono">
                    {previewData.whatsappTemplate}
                  </pre>
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-4 border-t">
            <Button
              onClick={handleAcceptPreview}
              disabled={saveNotificationMutation.isPending}
              className="flex-1 bg-green-500 hover:bg-green-600 text-white"
            >
              {saveNotificationMutation.isPending ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Opslaan...
                </>
              ) : (
                <>
                  <i className="fas fa-check mr-2"></i>
                  Accepteren & Opslaan
                </>
              )}
            </Button>
            <Button
              onClick={handleRejectPreview}
              variant="outline"
              disabled={saveNotificationMutation.isPending}
            >
              <i className="fas fa-times mr-2"></i>
              Afwijzen
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-none">
      <CardHeader>
        <CardTitle className="flex items-center text-lg font-medium">
          <i className="fas fa-robot text-green-500 mr-2"></i>
          AI Tekst Verwerking
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground mb-4">
          Plak tekst of upload een bestand om automatisch een melding te genereren.
        </p>

        <div className="mb-4">
          <div className="flex gap-2 mb-3">
            <Button
              variant={processingMode === 'text' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setProcessingMode('text')}
              disabled={isProcessing}
            >
              <i className="fas fa-keyboard mr-1"></i>
              Tekst
            </Button>
            <Button
              variant={processingMode === 'file' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setProcessingMode('file')}
              disabled={isProcessing}
            >
              <i className="fas fa-file-upload mr-1"></i>
              Bestand
            </Button>
          </div>
        </div>

        {processingMode === 'text' ? (
          <Textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            className="w-full h-40 lg:h-48 resize-none focus:ring-2 focus:ring-primary focus:border-primary"
            placeholder="Plak hier de tekst van een e-mail of andere bron met informatie over wegwerkzaamheden..."
            disabled={isProcessing}
            data-testid="textarea-ai-input"
          />
        ) : (
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileSelect}
              accept=".pdf,.txt,.docx,.doc,.xlsx,.xls,.pptx,.ppt"
              className="hidden"
              disabled={isProcessing}
            />
            {selectedFile ? (
              <div className="space-y-2">
                <i className="fas fa-file-alt text-green-500 text-2xl"></i>
                <p className="text-sm font-medium">{selectedFile.name}</p>
                <p className="text-xs text-muted-foreground">
                  {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessing}
                >
                  Ander bestand kiezen
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <i className="fas fa-cloud-upload-alt text-gray-400 text-2xl"></i>
                <p className="text-sm">Klik om een bestand te uploaden</p>
                <p className="text-xs text-muted-foreground">
                  PDF, Word, Excel, PowerPoint, TXT (max 10MB)
                </p>
                <Button
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessing}
                >
                  Bestand selecteren
                </Button>
              </div>
            )}
          </div>
        )}

        <div className="mt-3 space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <Button
              onClick={handlePreview}
              disabled={!canPreview}
              className="flex-1 bg-blue-500 hover:bg-blue-600 text-white"
              data-testid="button-preview-ai"
            >
              {(previewTextMutation.isPending || previewFileMutation.isPending) ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  AI analyseert...
                </>
              ) : (
                <>
                  <i className="fas fa-eye mr-2"></i>
                  Preview met AI
                </>
              )}
            </Button>

            <Button
              onClick={handleProcess}
              disabled={!canProcess}
              variant="outline"
              className="flex-1"
              data-testid="button-process-ai"
            >
              {(processTextMutation.isPending || processFileMutation.isPending) ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  {processingMode === 'text' ? 'Direct opslaan...' : 'Bestand verwerken...'}
                </>
              ) : (
                <>
                  <i className="fas fa-magic mr-2"></i>
                  {processingMode === 'text' ? 'Direct Opslaan' : 'Bestand verwerken'}
                </>
              )}
            </Button>
          </div>

          {(inputText || selectedFile) && (
            <Button
              variant="outline"
              onClick={handleClear}
              disabled={isProcessing}
              data-testid="button-clear-ai"
              className="w-full"
            >
              <i className="fas fa-eraser mr-1"></i>
              Wissen
            </Button>
          )}
        </div>

        {processingMode === 'text' && inputText.length > 0 && (
          <div className="mt-2 text-xs text-muted-foreground">
            {inputText.length} karakters
            {inputText.length < 10 && " (minimaal 10 karakters vereist)"}
          </div>
        )}

        {processingMode === 'file' && selectedFile && (
          <div className="mt-2 text-xs text-muted-foreground">
            Bestand geselecteerd: {selectedFile.name}
          </div>
        )}

        <div className="mt-4 p-3 bg-muted/30 rounded-lg">
          <div className="text-xs text-muted-foreground space-y-1">
            <p><strong>Tips voor betere resultaten:</strong></p>
            {processingMode === 'text' ? (
              <ul className="list-disc list-inside space-y-1 ml-2">
                <li>Zorg voor duidelijke informatie over locatie en timing</li>
                <li>Vermeld het soort werkzaamheden expliciet</li>
                <li>Geef aan of er omleidingen zijn</li>
                <li>Beschrijf de impact op verkeer en hulpdiensten</li>
              </ul>
            ) : (
              <ul className="list-disc list-inside space-y-1 ml-2">
                <li>Upload bestanden met gestructureerde informatie</li>
                <li>PDF bestanden met tekst werken het beste</li>
                <li>Het originele bestand wordt automatisch toegevoegd aan de melding</li>
                <li>Ondersteunde formaten: PDF, Word, Excel, PowerPoint, TXT</li>
              </ul>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}