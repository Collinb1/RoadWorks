import PDFDocument from 'pdfkit';
import { Notification, Document } from '@shared/schema';

class PDFService {
  async generateNotificationPDF(notification: Notification, documents: Document[] = []): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({ margin: 50 });
        const chunks: Buffer[] = [];

        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));

        // Header
        doc.fontSize(20).text('Wegbeheer Melding', { align: 'center' });
        doc.moveDown();

        // Notification details
        doc.fontSize(16).text(notification.title || 'Onbekende melding', { underline: true });
        doc.moveDown();

        doc.fontSize(12);
        doc.text(`Locatie: ${notification.location || 'Niet opgegeven'}`);
        doc.text(`Beschrijving: ${notification.description || 'Geen beschrijving'}`);
        doc.text(`Soort werkzaamheden: ${notification.workType || 'Niet opgegeven'}`);
        doc.text(`Status: ${notification.status || 'Onbekend'}`);
        doc.moveDown();

        // Timing
        doc.text('Periode:', { underline: true });
        if (notification.startDate) {
          doc.text(`Start: ${new Date(notification.startDate).toLocaleString('nl-NL')}`);
        }
        if (notification.endDate) {
          doc.text(`Eind: ${new Date(notification.endDate).toLocaleString('nl-NL')}`);
        }
        doc.moveDown();

        // Alternative route
        if (notification.alternativeRoute) {
          doc.text('Alternatieve route:', { underline: true });
          doc.text(notification.alternativeRoute);
          doc.moveDown();
        }

        // Special notes
        if (notification.specialNotes) {
          doc.text('Bijzonderheden:', { underline: true });
          doc.text(notification.specialNotes);
          doc.moveDown();
        }

        // Emergency services access
        doc.text('Hulpdiensten toegang:', { underline: true });
        doc.text(notification.emergencyServicesAccess ? 'Ja, toegang mogelijk' : 'Nee, geen toegang');
        doc.moveDown();

        // Documents
        if (documents.length > 0) {
          doc.text('Bijbehorende documenten:', { underline: true });
          documents.forEach((document, index) => {
            doc.text(`${index + 1}. ${document.name} (${document.originalName})`);
            if (document.size) {
              doc.text(`   Grootte: ${document.size}`);
            }
          });
          doc.moveDown();
        }

        // Location coordinates
        if (notification.latitude && notification.longitude) {
          doc.text('Coördinaten:', { underline: true });
          doc.text(`Breedtegraad: ${notification.latitude}`);
          doc.text(`Lengtegraad: ${notification.longitude}`);
          doc.moveDown();
        }

        // Footer
        doc.fontSize(10);
        doc.text(`Gegenereerd op: ${new Date().toLocaleString('nl-NL')}`, { align: 'right' });
        doc.text(`Melding ID: ${notification.id}`, { align: 'right' });

        doc.end();
      } catch (error) {
        reject(error);
      }
    });
  }

  async generateBatchPDF(notifications: Notification[]): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({ margin: 50 });
        const chunks: Buffer[] = [];

        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));

        // Header
        doc.fontSize(20).text('Wegbeheer Meldingen - Batch Export', { align: 'center' });
        doc.text(`${notifications.length} meldingen`, { align: 'center' });
        doc.moveDown(2);

        notifications.forEach((notification, index) => {
          if (index > 0) {
            doc.addPage();
          }

          // Individual notification
          doc.fontSize(16).text(`${index + 1}. ${notification.title || 'Onbekende melding'}`, { underline: true });
          doc.moveDown();

          doc.fontSize(12);
          doc.text(`Locatie: ${notification.location || 'Niet opgegeven'}`);
          doc.text(`Status: ${notification.status || 'Onbekend'}`);
          doc.text(`Soort werkzaamheden: ${notification.workType || 'Niet opgegeven'}`);
          
          if (notification.startDate && notification.endDate) {
            doc.text(`Periode: ${new Date(notification.startDate).toLocaleDateString('nl-NL')} - ${new Date(notification.endDate).toLocaleDateString('nl-NL')}`);
          }

          if (notification.description) {
            doc.moveDown();
            doc.text('Beschrijving:', { underline: true });
            doc.text(notification.description);
          }

          if (notification.alternativeRoute) {
            doc.moveDown();
            doc.text('Alternatieve route:', { underline: true });
            doc.text(notification.alternativeRoute);
          }

          doc.moveDown();
          doc.fontSize(10).fillColor('gray').text(`Melding ID: ${notification.id}`);
        });

        // Footer
        doc.fontSize(10);
        doc.text(`Gegenereerd op: ${new Date().toLocaleString('nl-NL')}`, { align: 'right' });

        doc.end();
      } catch (error) {
        reject(error);
      }
    });
  }
}

export const pdfService = new PDFService();
