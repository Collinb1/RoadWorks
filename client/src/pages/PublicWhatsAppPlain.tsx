
import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";

export default function PublicWhatsAppPlain() {
  const { id } = useParams();

  const { data: whatsappData, isLoading, error } = useQuery({
    queryKey: [`/api/public/notifications/${id}/whatsapp`],
    queryFn: async () => {
      const response = await fetch(`/api/public/notifications/${id}/whatsapp`);
      if (!response.ok) {
        throw new Error('WhatsApp bericht niet gevonden');
      }
      return response.json();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnWindowFocus: false,
  });

  if (isLoading) {
    return (
      <div style={{ padding: '20px', fontFamily: 'monospace' }}>
        Laden...
      </div>
    );
  }

  if (error || !whatsappData) {
    return (
      <div style={{ padding: '20px', fontFamily: 'monospace' }}>
        Fout: WhatsApp bericht niet gevonden
      </div>
    );
  }

  return (
    <div style={{ 
      padding: '20px', 
      fontFamily: 'monospace', 
      fontSize: '14px',
      lineHeight: '1.4',
      backgroundColor: '#f5f5f5',
      minHeight: '100vh',
      color: '#333'
    }}>
      <div style={{ 
        backgroundColor: 'white', 
        padding: '20px', 
        border: '1px solid #ddd',
        maxWidth: '800px',
        margin: '0 auto'
      }}>
        <h1 style={{ 
          fontSize: '18px', 
          marginBottom: '20px',
          borderBottom: '1px solid #ddd',
          paddingBottom: '10px'
        }}>
          WhatsApp Bericht - Platte Tekst
        </h1>
        
        <div style={{ 
          backgroundColor: '#f9f9f9', 
          padding: '15px', 
          border: '1px solid #e0e0e0',
          marginBottom: '20px'
        }}>
          <h2 style={{ fontSize: '16px', marginBottom: '10px' }}>
            Melding: {whatsappData.notification.title}
          </h2>
          <p style={{ margin: '5px 0' }}>
            Locatie: {whatsappData.notification.location}
          </p>
          <p style={{ margin: '5px 0' }}>
            Type: {whatsappData.notification.workType}
          </p>
          <p style={{ margin: '5px 0' }}>
            Periode: {new Date(whatsappData.notification.startDate).toLocaleDateString('nl-NL')} - {new Date(whatsappData.notification.endDate).toLocaleDateString('nl-NL')}
          </p>
        </div>

        <h3 style={{ fontSize: '16px', marginBottom: '10px' }}>
          WhatsApp Bericht:
        </h3>
        
        <div style={{ 
          backgroundColor: '#fff', 
          border: '2px solid #25d366',
          padding: '15px',
          whiteSpace: 'pre-wrap',
          fontFamily: 'monospace',
          fontSize: '13px',
          lineHeight: '1.3'
        }}>
          {whatsappData.message}
        </div>

        <div style={{ 
          marginTop: '20px',
          padding: '15px',
          backgroundColor: '#f0f0f0',
          border: '1px solid #ccc'
        }}>
          <h4 style={{ fontSize: '14px', marginBottom: '10px' }}>
            Acties:
          </h4>
          <p style={{ margin: '5px 0', fontSize: '12px' }}>
            • Selecteer en kopieer de tekst hierboven
          </p>
          <p style={{ margin: '5px 0', fontSize: '12px' }}>
            • Plak in WhatsApp of andere messaging app
          </p>
          <p style={{ margin: '5px 0', fontSize: '12px' }}>
            • <a href={whatsappData.whatsappUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#25d366' }}>
                Direct openen in WhatsApp
              </a>
          </p>
        </div>

        {whatsappData.documents && whatsappData.documents.length > 0 && (
          <div style={{ 
            marginTop: '20px',
            padding: '15px',
            backgroundColor: '#fff',
            border: '1px solid #ddd'
          }}>
            <h4 style={{ fontSize: '14px', marginBottom: '10px' }}>
              Documenten:
            </h4>
            {whatsappData.documents.map((doc: any) => (
              <p key={doc.id} style={{ margin: '5px 0', fontSize: '12px' }}>
                • {doc.originalName || doc.name} ({doc.size} bytes) - 
                <a 
                  href={`/d/${doc.id}`} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  style={{ color: '#0066cc', marginLeft: '5px' }}
                >
                  Download
                </a>
              </p>
            ))}
          </div>
        )}

        <div style={{ 
          marginTop: '30px',
          textAlign: 'center',
          fontSize: '12px',
          color: '#666',
          borderTop: '1px solid #ddd',
          paddingTop: '15px'
        }}>
          RAV Flevoland & Gooi en Vechtstreek - Bereikbaarheid
        </div>
      </div>
    </div>
  );
}
