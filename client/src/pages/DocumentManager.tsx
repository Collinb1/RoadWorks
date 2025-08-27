import { useQuery } from "@tanstack/react-query";
import Layout from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ObjectUploader } from "@/components/ObjectUploader";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

export default function DocumentManager() {
  const { toast } = useToast();

  const { data: notifications, isLoading } = useQuery({
    queryKey: ["/api/notifications"],
  });

  return (
    <Layout>
      <div className="max-w-6xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900" data-testid="text-page-title">Document Beheer</h1>
          <p className="mt-2 text-gray-600">Beheer documenten gekoppeld aan meldingen</p>
        </div>

        {/* Upload Section */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Nieuwe Documenten Uploaden</CardTitle>
          </CardHeader>
          <CardContent>
            <ObjectUploader
              maxNumberOfFiles={10}
              maxFileSize={52428800} // 50MB
              onGetUploadParameters={async () => {
                const response = await apiRequest("POST", "/api/objects/upload");
                const data = await response.json();
                return {
                  method: "PUT" as const,
                  url: data.uploadURL,
                };
              }}
              onComplete={(result) => {
                toast({
                  title: "Documenten geüpload",
                  description: `${result.successful.length} bestand(en) succesvol geüpload`,
                });
              }}
            >
              <div className="flex items-center gap-2" data-testid="button-upload-documents">
                <i className="fas fa-cloud-upload-alt text-lg"></i>
                <span>Documenten Selecteren</span>
              </div>
            </ObjectUploader>
          </CardContent>
        </Card>

        {/* Documents by Notification */}
        <div className="space-y-6">
          {isLoading ? (
            <Card>
              <CardContent className="py-8 text-center">
                <div className="text-muted-foreground">Meldingen laden...</div>
              </CardContent>
            </Card>
          ) : notifications && notifications.length > 0 ? (
            notifications.map((notification: any) => (
              <DocumentNotificationCard
                key={notification.id}
                notification={notification}
              />
            ))
          ) : (
            <Card>
              <CardContent className="py-8 text-center">
                <i className="fas fa-folder-open text-4xl text-muted-foreground mb-4"></i>
                <div className="text-muted-foreground">Geen meldingen gevonden</div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </Layout>
  );
}

function DocumentNotificationCard({ notification }: { notification: any }) {
  const { data: documents, isLoading } = useQuery({
    queryKey: ["/api/notifications", notification.id, "documents"],
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{notification.title}</CardTitle>
        <p className="text-sm text-muted-foreground">{notification.location}</p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-muted-foreground">Documenten laden...</div>
        ) : documents && documents.length > 0 ? (
          <div className="space-y-3">
            {documents.map((document: any) => (
              <div
                key={document.id}
                className="flex items-center justify-between p-3 border rounded-lg"
              >
                <div className="flex items-center space-x-3">
                  <i className="fas fa-file-alt text-muted-foreground"></i>
                  <div>
                    <div className="font-medium">{document.originalName || document.name}</div>
                    <div className="text-sm text-muted-foreground">
                      {document.originalName && document.originalName !== document.name && (
                        <span>ID: {document.name} • </span>
                      )}
                      {document.size && `${Math.round(parseInt(document.size) / 1024)} KB`}
                    </div>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => window.open(`/d/${document.id}`, '_blank')}
                    data-testid={`button-download-${document.id}`}
                  >
                    <i className="fas fa-download mr-1"></i>
                    Download
                  </Button>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => {
                      const shortUrl = `${window.location.origin}/d/${document.id}`;
                      navigator.clipboard.writeText(shortUrl);
                      toast({
                        title: "Link gekopieerd",
                        description: "Download link is naar klembord gekopieerd",
                      });
                    }}
                    data-testid={`button-share-${document.id}`}
                  >
                    <i className="fas fa-share-alt mr-1"></i>
                    Delen
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-4 text-muted-foreground">
            Geen documenten gevonden voor deze melding
          </div>
        )}
      </CardContent>
    </Card>
  );
}
