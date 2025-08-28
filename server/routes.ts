import type { Express, Request, Response } from "express";
import { storage } from "./storage";
import { insertNotificationSchema } from "@shared/schema";
import { z } from "zod";
import { db } from "./db";
import { notifications, documents } from "@shared/schema";
import multer from "multer";
import fs from "fs/promises";
import aiServiceInstance from "./aiService";

// Multer setup for file uploads
const upload = multer({ dest: "/tmp/uploads" });

// AI service instance
const aiService = aiServiceInstance;

export function registerRoutes(app: Express) {
  // API Endpoint to get all notifications
  app.get('/api/notifications', async (req: Request, res: Response) => {
    try {
      const notifications = await storage.getNotifications();
      res.json(notifications);
    } catch (error) {
      console.error('Error fetching notifications:', error);
      res.status(500).json({ message: 'Failed to fetch notifications' });
    }
  });

  // API Endpoint to get a single notification by ID
  app.get('/api/notifications/:id', async (req: Request, res: Response) => {
    const id = req.params.id;
    try {
      const notification = await storage.getNotificationById(id);

      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }
      res.json(notification);
    } catch (error) {
      console.error(`Error fetching notification with id ${id}:`, error);
      res.status(500).json({ message: 'Failed to fetch notification' });
    }
  });

  // API Endpoint to create a new notification
  app.post('/api/notifications', async (req: Request, res: Response) => {
    try {
      const validatedData = insertNotificationSchema.parse(req.body);
      const newNotification = await storage.createNotification(validatedData);
      res.status(201).json(newNotification);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: 'Validation error', 
          errors: error.errors 
        });
      }
      console.error('Error creating notification:', error);
      res.status(500).json({ message: 'Failed to create notification' });
    }
  });

  // API Endpoint to update a notification by ID
  app.put('/api/notifications/:id', async (req: Request, res: Response) => {
    const id = req.params.id;
    try {
      const notification = await storage.getNotificationById(id);
      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      const updateData = insertNotificationSchema.partial().parse(req.body);
      const updatedNotification = await storage.updateNotification(id, updateData);
      res.json(updatedNotification);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: 'Validation error', 
          errors: error.errors 
        });
      }
      console.error(`Error updating notification with id ${id}:`, error);
      res.status(500).json({ message: 'Failed to update notification' });
    }
  });

  // API Endpoint to delete a notification by ID
  app.delete('/api/notifications/:id', async (req: Request, res: Response) => {
    const id = req.params.id;
    try {
      const notification = await storage.getNotificationById(id);
      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      await storage.deleteNotification(id);
      res.json({ message: 'Notification deleted successfully' });
    } catch (error) {
      console.error(`Error deleting notification with id ${id}:`, error);
      res.status(500).json({ message: 'Failed to delete notification' });
    }
  });

  // Public endpoint to serve notification details
  app.get('/public/notification/:id', async (req: Request, res: Response) => {
    const id = req.params.id;
    try {
      const notification = await storage.getNotificationById(id);

      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      // Generate a simplified HTML response
      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>${notification.title || 'Notification'}</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; padding: 20px; line-height: 1.6; }
            h1 { color: #333; }
            p { color: #555; }
            .details { margin-top: 20px; padding: 15px; background-color: #f9f9f9; border-radius: 8px; }
            .label { font-weight: bold; color: #444; }
          </style>
        </head>
        <body>
          <h1>${notification.title || 'No Title'}</h1>
          <p>${notification.description || 'No description available.'}</p>
          <div class="details">
            <p><span class="label">Location:</span> ${notification.location || 'N/A'}</p>
            <p><span class="label">Start Date:</span> ${notification.startDate ? new Date(notification.startDate).toLocaleString() : 'N/A'}</p>
            <p><span class="label">End Date:</span> ${notification.endDate ? new Date(notification.endDate).toLocaleString() : 'N/A'}</p>
            <p><span class="label">Work Type:</span> ${notification.workType || 'N/A'}</p>
            <p><span class="label">Status:</span> ${notification.status || 'N/A'}</p>
            <p><span class="label">Emergency Services Access:</span> ${notification.emergencyServicesAccess || 'N/A'}</p>
            ${notification.alternativeRoute ? `<p><span class="label">Alternative Route:</span> ${notification.alternativeRoute}</p>` : ''}
            ${notification.specialNotes ? `<p><span class="label">Special Notes:</span> ${notification.specialNotes}</p>` : ''}
          </div>
        </body>
        </html>
      `;
      res.send(html);
    } catch (error) {
      console.error(`Error serving public notification with id ${id}:`, error);
      res.status(500).json({ message: 'Failed to serve notification' });
    }
  });

  // Public endpoint to serve WhatsApp message
  app.get('/public/whatsapp/:id', async (req: Request, res: Response) => {
    const id = req.params.id;
    try {
      const notification = await storage.getNotificationById(id);

      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      const message = `
🚨 ${notification.title || 'Urgent Notification'} 🚨

Details: ${notification.description || 'See details via the app.'}
Location: ${notification.location || 'N/A'}
${notification.startDate ? `Start: ${new Date(notification.startDate).toLocaleString()}\n` : ''}
${notification.endDate ? `End: ${new Date(notification.endDate).toLocaleString()}\n` : ''}
Work Type: ${notification.workType || 'N/A'}
Status: ${notification.status || 'N/A'}
Emergency Access: ${notification.emergencyServicesAccess || 'N/A'}
      `;

      // Redirect to WhatsApp with the pre-filled message
      const whatsappUrl = `whatsapp://send?text=${encodeURIComponent(message)}`;
      res.redirect(302, whatsappUrl);

    } catch (error) {
      console.error(`Error generating WhatsApp message for id ${id}:`, error);
      res.status(500).json({ message: 'Failed to generate WhatsApp message' });
    }
  });

  // Public endpoint to serve plain WhatsApp message text
  app.get('/public/whatsapp/:id/plain', async (req: Request, res: Response) => {
    const id = req.params.id;
    try {
      const notification = await storage.getNotificationById(id);

      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      const message = `
🚨 ${notification.title || 'Urgent Notification'} 🚨

Details: ${notification.description || 'See details via the app.'}
Location: ${notification.location || 'N/A'}
${notification.startDate ? `Start: ${new Date(notification.startDate).toLocaleString()}\n` : ''}
${notification.endDate ? `End: ${new Date(notification.endDate).toLocaleString()}\n` : ''}
Work Type: ${notification.workType || 'N/A'}
Status: ${notification.status || 'N/A'}
Emergency Access: ${notification.emergencyServicesAccess || 'N/A'}
      `;

      res.set('Content-Type', 'text/plain; charset=utf-8');
      res.send(message);

    } catch (error) {
      console.error(`Error generating plain WhatsApp message for id ${id}:`, error);
      res.status(500).json({ message: 'Failed to generate plain WhatsApp message' });
    }
  });

  // Scriptable iPhone optimized endpoint
  app.get("/api/feeds/scriptable", async (req: Request, res: Response) => {
    try {
      const now = new Date();
      const notifications = await storage.getNotifications();

      // Filter for active notifications that haven't ended yet
      const activeNotifications = notifications.filter(notification => 
        notification.status === 'active' && 
        notification.endDate && 
        new Date(notification.endDate) >= now
      );

      const scriptableData = activeNotifications.map(notification => {
        const baseUrl = `${req.protocol}://${req.get('host')}`;

        return {
          id: notification.id,
          title: notification.title || '',
          location: notification.location || '',
          startDate: notification.startDate?.toISOString() || '',
          endDate: notification.endDate?.toISOString() || '',
          description: notification.description || '',
          alternativeRoute: notification.alternativeRoute || '',
          workType: notification.workType || '',
          status: notification.status || '',
          emergencyServicesAccess: notification.emergencyServicesAccess || '',
          latitude: notification.latitude || null,
          longitude: notification.longitude || null,
          publicUrl: `${baseUrl}/public/notification/${notification.id}`,
          whatsappUrl: `${baseUrl}/public/whatsapp/${notification.id}`,
          whatsappPlainUrl: `${baseUrl}/public/whatsapp/${notification.id}/plain`,
          createdAt: notification.createdAt?.toISOString() || ''
        };
      });

      // Scriptable-friendly response
      const response = {
        success: true,
        count: scriptableData.length,
        generated_at: new Date().toISOString(),
        api_info: {
          endpoint: "/api/feeds/scriptable",
          description: "Optimized for iPhone Shortcuts and Scriptable",
          usage: "Direct JSON consumption for iOS automation"
        },
        notifications: scriptableData
      };

      res.set('Content-Type', 'application/json; charset=utf-8');
      res.set('Access-Control-Allow-Origin', '*');
      res.json(response);
    } catch (error) {
      console.error('Scriptable feed error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch notifications for Scriptable',
        generated_at: new Date().toISOString()
      });
    }
  });

  // iPhone JSON feeds (deprecated endpoint)
  app.get("/api/feeds/iphone", async (req: Request, res: Response) => {
    res.json({ 
      message: "This endpoint is now handled by /api/feeds/scriptable. Please update your shortcuts." 
    });
  });

  // Scriptable tomorrow feed
  app.get("/api/feeds/scriptable/tomorrow", async (req: Request, res: Response) => {
    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(0, 0, 0, 0);

      const dayAfterTomorrow = new Date(tomorrow);
      dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 1);

      const notifications = await storage.getNotifications();

      // Filter for notifications starting tomorrow
      const tomorrowNotifications = notifications.filter(notification => 
        notification.startDate &&
        new Date(notification.startDate) >= tomorrow &&
        new Date(notification.startDate) < dayAfterTomorrow
      );

      const scriptableData = tomorrowNotifications.map(notification => {
        const baseUrl = `${req.protocol}://${req.get('host')}`;

        return {
          id: notification.id,
          title: notification.title || '',
          location: notification.location || '',
          startDate: notification.startDate?.toISOString() || '',
          endDate: notification.endDate?.toISOString() || '',
          description: notification.description || '',
          alternativeRoute: notification.alternativeRoute || '',
          workType: notification.workType || '',
          status: notification.status || '',
          emergencyServicesAccess: notification.emergencyServicesAccess || '',
          latitude: notification.latitude || null,
          longitude: notification.longitude || null,
          publicUrl: `${baseUrl}/public/notification/${notification.id}`,
          whatsappUrl: `${baseUrl}/public/whatsapp/${notification.id}`,
          whatsappPlainUrl: `${baseUrl}/public/whatsapp/${notification.id}/plain`,
          createdAt: notification.createdAt?.toISOString() || ''
        };
      });

      const response = {
        success: true,
        date: tomorrow.toISOString().split('T')[0],
        count: scriptableData.length,
        generated_at: new Date().toISOString(),
        api_info: {
          endpoint: "/api/feeds/scriptable/tomorrow",
          description: "Tomorrow's notifications for iPhone Shortcuts",
          usage: "Direct JSON consumption for iOS automation"
        },
        notifications: scriptableData
      };

      res.set('Content-Type', 'application/json; charset=utf-8');
      res.set('Access-Control-Allow-Origin', '*');
      res.json(response);
    } catch (error) {
      console.error('Scriptable tomorrow feed error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch tomorrow notifications for Scriptable',
        generated_at: new Date().toISOString()
      });
    }
  });

  // Tomorrow's iPhone feed (deprecated endpoint)
  app.get("/api/feeds/iphone/tomorrow", async (req: Request, res: Response) => {
    res.json({ 
      message: "This endpoint is now handled by /api/feeds/scriptable/tomorrow. Please update your shortcuts." 
    });
  });

  // API endpoint to get notification stats
  app.get('/api/notifications/stats', async (req: Request, res: Response) => {
    try {
      const stats = await storage.getNotificationStats();
      res.json(stats);
    } catch (error) {
      console.error('Error fetching notification stats:', error);
      res.status(500).json({ message: 'Failed to fetch notification stats' });
    }
  });

  // API endpoint to update expired notifications
  app.post('/api/notifications/update-expired', async (req: Request, res: Response) => {
    try {
      const result = await storage.updateExpiredNotifications();
      res.json(result);
    } catch (error) {
      console.error('Error updating expired notifications:', error);
      res.status(500).json({ message: 'Failed to update expired notifications' });
    }
  });

  // AI address extraction endpoint
  app.post("/api/ai/extract-address", async (req, res) => {
    try {
      const { text } = req.body;

      if (!text) {
        return res.status(400).json({ error: "Text is required" });
      }

      const prompt = `
Analyseer de volgende Nederlandse tekst en extraheer het meest specifieke adres (straatnaam + huisnummer + plaats).
Als er meerdere adressen zijn, kies het hoofdadres van de werkzaamheden.
Geef alleen het adres terug, geen uitleg.

Tekst: ${text}

Adres:`;

      const result = await aiService.processText(prompt);

      // Extract address from AI response
      const address = result.replace(/^Adres:\s*/i, '').trim();

      // Basic validation - check if it looks like a Dutch address
      const addressPattern = /[a-zA-Z\s]+\s+\d+[a-zA-Z]?,?\s+[a-zA-Z\s]+/;
      const isValidAddress = addressPattern.test(address) && address.length > 5;

      res.json({ 
        address: isValidAddress ? address : null,
        confidence: isValidAddress ? 'high' : 'low'
      });
    } catch (error) {
      console.error("AI address extraction error:", error);
      res.status(500).json({ error: "Failed to extract address" });
    }
  });

  // AI Preview Text Processing
  app.post("/api/ai/preview-text", async (req, res) => {
    try {
      const { text } = req.body;

      if (!text || typeof text !== 'string') {
        return res.status(400).json({ 
          success: false, 
          message: "Tekst is vereist" 
        });
      }

      console.log("Previewing text with AI, length:", text.length);

      // Process text with AI service
      const result = await aiService.processText(text);

      if (!result) {
        return res.status(400).json({ 
          success: false, 
          message: "Kon geen relevante informatie extraheren uit de tekst",
          skipped: true
        });
      }

      return res.json({
        success: true,
        data: result,
        originalText: text.substring(0, 500) + (text.length > 500 ? '...' : '')
      });

    } catch (error) {
      console.error("Error previewing text:", error);

      const errorMessage = error instanceof Error ? error.message : "Fout bij verwerken van tekst";

      if (errorMessage.includes('quota') || errorMessage.includes('429')) {
        return res.status(429).json({ 
          success: false,
          message: "OpenAI quota overschreden. Probeer later opnieuw.",
          quota_exceeded: true
        });
      }

      if (errorMessage.includes('geen') || errorMessage.includes('niet relevant')) {
        return res.status(400).json({ 
          success: false,
          message: errorMessage,
          skipped: true
        });
      }

      return res.status(500).json({ 
        success: false,
        message: errorMessage
      });
    }
  });

  // AI Save Notification from Preview
  app.post("/api/ai/save-notification", async (req, res) => {
    try {
      const { data } = req.body;

      if (!data) {
        return res.status(400).json({ 
          success: false, 
          message: "Notification data is vereist" 
        });
      }

      // Save to database
      const notification = await db.insert(notifications).values({
        title: data.title || 'New Notification',
        description: data.description,
        location: data.location || 'Unknown',
        startDate: new Date(data.startDate || new Date()),
        endDate: new Date(data.endDate || new Date()),
        workType: data.workType || 'overig',
        status: data.status || 'active',
        createdById: 'default-user',
      }).returning();

      console.log("AI preview notification saved:", notification[0].id);

      return res.json({
        success: true,
        ...notification[0]
      });

    } catch (error) {
      console.error("Error saving notification:", error);
      return res.status(500).json({ 
        success: false,
        message: error instanceof Error ? error.message : "Fout bij opslaan van melding"
      });
    }
  });

  // AI Text Processing
  app.post("/api/ai/process-text", async (req, res) => {
    try {
      const { text } = req.body;

      if (!text || typeof text !== 'string') {
        return res.status(400).json({ 
          success: false, 
          message: "Tekst is vereist" 
        });
      }

      console.log("Processing text with AI, length:", text.length);

      // Process text with AI service
      const result = await aiService.processText(text);

      if (!result) {
        return res.status(400).json({ 
          success: false, 
          message: "Kon geen relevante informatie extraheren uit de tekst",
          skipped: true
        });
      }

      // Save to database
      const notification = await db.insert(notifications).values({
        ...result,
        createdById: 'default-user',
      }).returning();

      console.log("AI processed notification created:", notification[0].id);

      return res.json({
        success: true,
        ...notification[0]
      });

    } catch (error) {
      console.error("Error processing text:", error);

      const errorMessage = error instanceof Error ? error.message : "Fout bij verwerken van tekst";

      // Check if it's a quota error
      if (errorMessage.includes('quota') || errorMessage.includes('429')) {
        return res.status(429).json({ 
          success: false,
          message: "OpenAI quota overschreden. Probeer later opnieuw.",
          quota_exceeded: true
        });
      }

      // Check if it's a skip/no relevant info error
      if (errorMessage.includes('geen') || errorMessage.includes('niet relevant')) {
        return res.status(400).json({ 
          success: false,
          message: errorMessage,
          skipped: true
        });
      }

      return res.status(500).json({ 
        success: false,
        message: errorMessage
      });
    }
  });

  // AI File Processing
  app.post("/api/ai/process-file", upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ 
          success: false, 
          message: "Geen bestand geüpload" 
        });
      }

      console.log("Processing file with AI:", req.file.originalname);

      // Extract text from file using AI service
      const extractedText = await aiService.extractTextFromFile(req.file.path, req.file.originalname);

      if (!extractedText || extractedText.trim().length < 10) {
        return res.status(400).json({ 
          success: false, 
          message: "Kon geen tekst extraheren uit het bestand" 
        });
      }

      console.log("Extracted text length:", extractedText.length);

      // Process extracted text with AI service
      const result = await aiService.processText(extractedText);

      if (!result) {
        // Create basic notification even if AI processing fails
        const basicResult = {
          title: 'Imported Document',
          description: 'Document processed manually',
          location: 'Unknown',
          startDate: new Date(),
          endDate: new Date(),
          workType: 'overig',
          status: 'active'
        };
        const notification = await db.insert(notifications).values({
          ...basicResult,
          createdById: 'default-user',
        }).returning();

        // Still try to upload the original file
        let documentUploaded = false;
        try {
          // TODO: Implement file upload to object storage
          await db.insert(documents).values({
            name: req.file.originalname,
            originalName: req.file.originalname,
            objectPath: '/tmp/' + req.file.originalname,
            mimeType: req.file.mimetype,
            size: req.file.size?.toString() || '0',
            notificationId: notification[0].id,
            uploadedById: 'default-user',
          });

          documentUploaded = true;
        } catch (docError) {
          console.error("Failed to upload file:", docError);
        }

        // Clean up temp file
        try {
          await fs.unlink(req.file.path);
        } catch (cleanupError) {
          console.error("Failed to clean up temp file:", cleanupError);
        }

        return res.status(400).json({ 
          success: false, 
          message: "AI verwerking gefaald - basis melding aangemaakt. Controleer en bewerk handmatig.",
          notificationId: notification[0].id,
          documentUploaded
        });
      }

      // Save to database
      const notification = await db.insert(notifications).values({
        ...result,
        createdById: 'default-user',
      }).returning();

      // Try to upload the original file as document
      let documentUploaded = false;
      try {
        // TODO: Implement file upload to object storage
        await db.insert(documents).values({
          name: req.file.originalname,
          originalName: req.file.originalname,
          objectPath: '/tmp/' + req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size?.toString() || '0',
          notificationId: notification[0].id,
          uploadedById: 'default-user',
        });

        documentUploaded = true;
        console.log("Original file uploaded as document");
      } catch (docError) {
        console.error("Failed to upload original file as document:", docError);
      }

      // Clean up temp file
      try {
        await fs.unlink(req.file.path);
      } catch (cleanupError) {
        console.error("Failed to clean up temp file:", cleanupError);
      }

      console.log("AI processed file notification created:", notification[0].id);

      return res.json({
        success: true,
        documentUploaded,
        ...notification[0]
      });

    } catch (error) {
      console.error("Error processing file:", error);

      // Clean up temp file on error
      if (req.file?.path) {
        try {
          await fs.unlink(req.file.path);
        } catch (cleanupError) {
          console.error("Failed to clean up temp file after error:", cleanupError);
        }
      }

      const errorMessage = error instanceof Error ? error.message : "Fout bij verwerken van bestand";

      // Check if it's a quota error
      if (errorMessage.includes('quota') || errorMessage.includes('429')) {
        return res.status(429).json({ 
          success: false,
          message: "OpenAI quota overschreden. Probeer later opnieuw.",
          quota_exceeded: true
        });
      }

      return res.status(500).json({ 
        success: false,
        message: errorMessage
      });
    }
  });

  return app;
}