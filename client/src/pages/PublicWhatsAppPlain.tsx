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
      whiteSpace: 'pre-wrap',
      backgroundColor: '#f5f5f5',
      minHeight: '100vh'
    }}>
      {whatsappData.message}
    </div>
  );
}