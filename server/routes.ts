import type { Express, Request, Response } from "express";
import { storage } from "./storage";
import { insertNotificationSchema } from "@shared/schema";
import { z } from "zod";
import { ObjectStorageService } from "./objectStorage";
import { randomUUID } from "crypto";
import * as fs from 'fs'; // Import the fs module
import multer from 'multer';
import { authenticateToken } from "./localAuth";

// Configure multer for file uploads
const upload = multer({
  dest: 'uploads/', // Temporary directory for uploaded files
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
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

    const fileExtension = file.originalname.toLowerCase().split('.').pop();
    const allowedExtensions = ['pdf', 'txt', 'docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt'];

    if (allowedTypes.includes(file.mimetype) || allowedExtensions.includes(fileExtension || '')) {
      cb(null, true);
    } else {
      cb(new Error(`Bestandstype '${fileExtension}' wordt niet ondersteund`));
    }
  }
});

// Disabled authentication for simple password system
const requireAuth = (req: Request, res: Response, next: Function) => next();

export async function registerRoutes(app: Express) {
  // API Endpoint to get all notifications
  app.get('/api/notifications', requireAuth, async (req: Request, res: Response) => {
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
  app.post('/api/notifications', requireAuth, async (req: Request, res: Response) => {
    try {
      // Process the request body to convert date strings to Date objects
      const processedData = { ...req.body };
      if (processedData.startDate && typeof processedData.startDate === 'string') {
        processedData.startDate = new Date(processedData.startDate);
      }
      if (processedData.endDate && typeof processedData.endDate === 'string') {
        processedData.endDate = new Date(processedData.endDate);
      }

      const validatedData = insertNotificationSchema.parse(processedData);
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

      // Process the request body to convert date strings to Date objects
      const processedData = { ...req.body };
      if (processedData.startDate && typeof processedData.startDate === 'string') {
        processedData.startDate = new Date(processedData.startDate);
      }
      if (processedData.endDate && typeof processedData.endDate === 'string') {
        processedData.endDate = new Date(processedData.endDate);
      }

      const updateData = insertNotificationSchema.partial().parse(processedData);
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

  // Public API endpoint to get all active notifications
  app.get('/api/public/notifications/active', async (req: Request, res: Response) => {
    try {
      const notifications = await storage.getNotifications();

      // Filter for active notifications that haven't ended yet
      const now = new Date();
      const activeNotifications = notifications.filter(notification => 
        notification.status === 'active' && 
        notification.endDate && 
        new Date(notification.endDate) >= now
      );

      res.json(activeNotifications);
    } catch (error) {
      console.error('Error fetching active public notifications:', error);
      res.status(500).json({ message: 'Failed to fetch active notifications' });
    }
  });

  // Public API endpoint to get notification details
  app.get('/api/public/notifications/:id', async (req: Request, res: Response) => {
    const id = req.params.id;
    try {
      const notification = await storage.getNotificationById(id);

      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      res.json(notification);
    } catch (error) {
      console.error(`Error fetching public notification with id ${id}:`, error);
      res.status(500).json({ message: 'Failed to fetch notification' });
    }
  });

  // Public API endpoint to get notification documents
  app.get('/api/public/notifications/:id/documents', async (req: Request, res: Response) => {
    const id = req.params.id;
    try {
      const documents = await storage.getDocumentsByNotificationId(id);
      res.json(documents);
    } catch (error) {
      console.error(`Error fetching documents for notification ${id}:`, error);
      res.status(500).json({ message: 'Failed to fetch documents' });
    }
  });

  // Public API endpoint to get WhatsApp message data
  app.get('/api/public/notifications/:id/whatsapp', async (req: Request, res: Response) => {
    const id = req.params.id;
    try {
      const notification = await storage.getNotificationById(id);

      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      const documents = await storage.getDocumentsByNotificationId(id);
      const baseUrl = `${req.protocol}://${req.get('host')}`;

      const message = `🚨 ${notification.title || 'Urgent Notification'} 🚨

Details: ${notification.description || 'See details via the app.'}
Locatie: ${notification.location || 'N/A'}
${notification.startDate ? `Start: ${new Date(notification.startDate).toLocaleDateString('nl-NL')}\n` : ''}
${notification.endDate ? `Eind: ${new Date(notification.endDate).toLocaleDateString('nl-NL')}\n` : ''}
Type werkzaamheden: ${notification.workType || 'N/A'}
Status: ${notification.status || 'N/A'}
Hulpdiensten: ${notification.emergencyServicesAccess || 'N/A'}

Meer info: ${baseUrl}/public/notification/${notification.id}
${documents.length > 0 ? `\nDocumenten (${documents.length}): ${documents.map(doc => `${baseUrl}/d/${doc.id}`).join('\n')}\n` : ''}
      `;

      res.json({
        notification,
        documents,
        message,
        whatsappUrl: `whatsapp://send?text=${encodeURIComponent(message)}`,
        publicUrl: `${baseUrl}/public/notification/${notification.id}`
      });
    } catch (error) {
      console.error(`Error generating WhatsApp message for id ${id}:`, error);
      res.status(500).json({ message: 'Failed to generate WhatsApp message' });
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

  // AI text preview endpoint
  app.post('/api/ai/preview-text', async (req: Request, res: Response) => {
    try {
      const { text } = req.body;
      if (!text || typeof text !== 'string') {
        return res.status(400).json({ 
          success: false, 
          message: 'Tekst is vereist' 
        });
      }

      const aiService = await import('./aiService');
      const result = await aiService.default.processText(text.trim());

      if (!result) {
        return res.json({
          success: false,
          skipped: true,
          message: 'Tekst bevat geen informatie over wegwerkzaamheden met wegafsluitingen'
        });
      }

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      console.error('AI preview text error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Onbekende fout';

      if (errorMessage.includes('quota') || errorMessage.includes('429')) {
        return res.status(429).json({
          success: false,
          message: 'OpenAI quota overschreden'
        });
      }

      res.status(500).json({
        success: false,
        message: errorMessage
      });
    }
  });

  // AI text processing endpoint (direct save)
  app.post('/api/ai/process-text', async (req: Request, res: Response) => {
    try {
      const { text } = req.body;
      if (!text || typeof text !== 'string') {
        return res.status(400).json({ 
          success: false, 
          message: 'Tekst is vereist' 
        });
      }

      const aiService = await import('./aiService');
      const result = await aiService.default.processText(text.trim());

      if (!result) {
        return res.json({
          success: false,
          skipped: true,
          message: 'Tekst bevat geen informatie over wegwerkzaamheden met wegafsluitingen'
        });
      }

      // Ensure dates are proper Date objects and coordinates are strings
      const processedResult = {
        ...result,
        startDate: result.startDate instanceof Date ? result.startDate : new Date(result.startDate),
        endDate: result.endDate instanceof Date ? result.endDate : new Date(result.endDate),
        latitude: result.latitude ? String(result.latitude) : null,
        longitude: result.longitude ? String(result.longitude) : null,
        createdById: null // Use null as creator for AI generated notifications
      };

      // Save the notification directly
      const validatedData = insertNotificationSchema.parse(processedResult);

      const newNotification = await storage.createNotification(validatedData);

      res.json({
        success: true,
        data: result,
        notification: newNotification
      });
    } catch (error) {
      console.error('AI process text error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Onbekende fout';

      if (errorMessage.includes('quota') || errorMessage.includes('429')) {
        return res.status(429).json({
          success: false,
          message: 'OpenAI quota overschreden'
        });
      }

      res.status(500).json({
        success: false,
        message: errorMessage
      });
    }
  });

  // AI save notification endpoint (from preview)
  app.post('/api/ai/save-notification', async (req: Request, res: Response) => {
    try {
      const { data, fileInfo } = req.body;
      if (!data) {
        return res.status(400).json({ 
          success: false, 
          message: 'Notification data is vereist' 
        });
      }

      // Ensure dates are proper Date objects and coordinates are strings
      const processedData = {
        ...data,
        startDate: data.startDate instanceof Date ? data.startDate : new Date(data.startDate),
        endDate: data.endDate instanceof Date ? data.endDate : new Date(data.endDate),
        latitude: data.latitude ? String(data.latitude) : null,
        longitude: data.longitude ? String(data.longitude) : null,
        createdById: null // Use null for AI-generated notifications
      };

      const validatedData = insertNotificationSchema.parse(processedData);
      const newNotification = await storage.createNotification(validatedData);

      // Upload and save document if fileInfo is provided
      let documentUploaded = false;
      if (fileInfo && fileInfo.tempFilePath) {
        try {
          // Read file from temporary location
          const fileBuffer = await fs.promises.readFile(fileInfo.tempFilePath);
          const objectStorageService = new ObjectStorageService();

          // Upload file to object storage
          const uploadResult = await objectStorageService.uploadBuffer({
            buffer: fileBuffer,
            originalName: fileInfo.originalName,
            mimeType: fileInfo.mimeType || 'application/octet-stream',
            size: fileInfo.size,
            userId: 'ai-processor',
          });

          // Create document record linked to the notification
          const documentRecord = await storage.createDocument({
            notificationId: newNotification.id,
            name: fileInfo.originalName,
            originalName: fileInfo.originalName,
            mimeType: fileInfo.mimeType,
            size: fileInfo.size.toString(),
            objectPath: uploadResult.objectPath,
            uploadedById: null,
          });

          documentUploaded = true;
          console.log(`Successfully uploaded and linked document from preview: ${fileInfo.originalName} (Document ID: ${documentRecord.id})`);

          // Clean up temporary file
          try {
            await fs.promises.unlink(fileInfo.tempFilePath);
          } catch (cleanupError) {
            console.error('Error cleaning up temp file:', cleanupError);
          }
        } catch (documentError) {
          console.error('Error uploading document from preview:', documentError);
          // Clean up temp file even if upload failed
          try {
            await fs.promises.unlink(fileInfo.tempFilePath);
          } catch (cleanupError) {
            console.error('Error cleaning up temp file after upload failure:', cleanupError);
          }
        }
      }

      res.json({
        success: true,
        notification: newNotification,
        documentUploaded: documentUploaded
      });
    } catch (error) {
      console.error('AI save notification error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Onbekende fout';

      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: 'Validation error', 
          errors: error.errors 
        });
      }

      res.status(500).json({
        success: false,
        message: errorMessage
      });
    }
  });

  // AI file preview endpoint
  app.post('/api/ai/preview-file', upload.single('file'), async (req: Request & { file?: any }, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'Bestand is vereist'
        });
      }

      const aiService = await import('./aiService');

      // Extract text from file
      const extractedText = await aiService.default.extractTextFromFile(req.file.path, req.file.originalname);

      // Process the extracted text for preview (don't save)
      const result = await aiService.default.processText(extractedText);

      if (!result) {
        return res.json({
          success: false,
          skipped: true,
          message: 'Bestand bevat geen informatie over wegwerkzaamheden met wegafsluitingen'
        });
      }

      // Store file temporarily for later upload if user saves
      const tempFileName = `temp_${Date.now()}_${req.file.originalname}`;
      const tempFilePath = `/tmp/${tempFileName}`;

      // Copy file to temp location (don't delete the original yet)
      const fileBuffer = await fs.promises.readFile(req.file.path);
      await fs.promises.writeFile(tempFilePath, fileBuffer);

      const tempFileInfo = {
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
        tempFilePath: tempFilePath
      };

      res.json({
        success: true,
        data: result,
        extractedText: extractedText.substring(0, 500) + (extractedText.length > 500 ? '...' : ''),
        fileInfo: tempFileInfo
      });
    } catch (error) {
      console.error('AI preview file error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Onbekende fout';

      if (errorMessage.includes('quota') || errorMessage.includes('429')) {
        return res.status(429).json({
          success: false,
          message: 'OpenAI quota overschreden'
        });
      }

      if (errorMessage.includes('not a function')) {
        return res.status(500).json({
          success: false,
          message: 'AI service configuration error - probeer het opnieuw'
        });
      }

      res.status(500).json({
        success: false,
        message: errorMessage
      });
    } finally {
      // Always clean up temporary file
      if (req.file?.path) {
        try {
          await fs.promises.unlink(req.file.path);
        } catch (unlinkError) {
          console.error('Failed to delete temporary file in preview finally:', unlinkError);
        }
      }
    }
  });

  // AI file processing endpoint  
  app.post('/api/ai/process-file', upload.single('file'), async (req: Request & { file?: any }, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'Bestand is vereist'
        });
      }

      const aiService = await import('./aiService');

      // Extract text from file
      const extractedText = await aiService.default.extractTextFromFile(req.file.path, req.file.originalname);

      // Process the extracted text
      const result = await aiService.default.processText(extractedText);

      if (!result) {
        return res.json({
          success: false,
          skipped: true,
          message: 'Bestand bevat geen informatie over wegwerkzaamheden met wegafsluitingen'
        });
      }

      // Save the notification directly - ensure coordinates are strings if present
      const processedResult = {
        ...result,
        latitude: result.latitude ? String(result.latitude) : null,
        longitude: result.longitude ? String(result.longitude) : null,
        createdById: null
      };

      const validatedData = insertNotificationSchema.parse(processedResult);

      const newNotification = await storage.createNotification(validatedData);

      // Upload the original file to object storage and save as document
      let documentUploaded = false;
      try {
        const fileBuffer = await fs.promises.readFile(req.file.path);
        const objectStorageService = new ObjectStorageService();

        // Upload file to object storage
        const uploadResult = await objectStorageService.uploadBuffer({
          buffer: fileBuffer,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype || 'application/octet-stream',
          size: req.file.size,
          userId: 'ai-processor',
        });

        // Create document record linked to the notification
        const documentRecord = await storage.createDocument({
          notificationId: newNotification.id,
          name: req.file.originalname,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size.toString(),
          objectPath: uploadResult.objectPath,
          uploadedById: null,
        });

        documentUploaded = true;
        console.log(`Successfully uploaded and linked document: ${req.file.originalname} (Document ID: ${documentRecord.id})`);
      } catch (documentError) {
        console.error('Error uploading document:', documentError);
        // Don't fail the whole request if document upload fails
      }

      res.json({
        success: true,
        data: result,
        notification: newNotification,
        documentUploaded: documentUploaded,
        extractedText: extractedText.substring(0, 500) + (extractedText.length > 500 ? '...' : '')
      });
    } catch (error) {
      console.error('AI process file error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Onbekende fout';

      if (errorMessage.includes('quota') || errorMessage.includes('429')) {
        return res.status(429).json({
          success: false,
          message: 'OpenAI quota overschreden'
        });
      }

      res.status(500).json({
        success: false,
        message: errorMessage
      });
    } finally {
      // Always clean up temporary file
      if (req.file?.path) {
        try {
          await fs.promises.unlink(req.file.path);
        } catch (unlinkError) {
          console.error('Failed to delete temporary file in finally:', unlinkError);
        }
      }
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

  // Calendar feed endpoints
  app.get('/api/calendar/feed/active.ics', async (req: Request, res: Response) => {
    try {
      const { calendarFeedService } = await import('./calendarFeedService');
      const icsContent = await calendarFeedService.generateActiveFeed();

      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="wegbeheer-actief.ics"');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      res.send(icsContent);
    } catch (error) {
      console.error('Error generating active calendar feed:', error);
      res.status(500).json({ message: 'Failed to generate calendar feed' });
    }
  });

  app.get('/api/calendar/feed/all.ics', async (req: Request, res: Response) => {
    try {
      const { calendarFeedService } = await import('./calendarFeedService');
      const icsContent = await calendarFeedService.generateAllFeed();

      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="wegbeheer-alle.ics"');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      res.send(icsContent);
    } catch (error) {
      console.error('Error generating all calendar feed:', error);
      res.status(500).json({ message: 'Failed to generate calendar feed' });
    }
  });

  app.get('/api/calendar/feed/upcoming.ics', async (req: Request, res: Response) => {
    try {
      const { calendarFeedService } = await import('./calendarFeedService');
      const days = parseInt(req.query.days as string) || 7;
      const icsContent = await calendarFeedService.generateUpcomingFeed(days);

      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="wegbeheer-komende-${days}-dagen.ics"`);
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      res.send(icsContent);
    } catch (error) {
      console.error('Error generating upcoming calendar feed:', error);
      res.status(500).json({ message: 'Failed to generate calendar feed' });
    }
  });

  // Scriptable tomorrow feed - rebuilt with robust date handling
  app.get("/api/feeds/scriptable/tomorrow", async (req: Request, res: Response) => {
    try {
      const now = new Date();
      const serverTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      
      console.log(`=== TOMORROW FEED DEBUG START ===`);
      console.log(`Server time: ${now.toISOString()}`);
      console.log(`Server timezone: ${serverTimezone}`);
      
      // Get tomorrow's date in multiple formats for robust comparison
      const nowUTC = new Date(now.toISOString());
      const tomorrowUTC = new Date(nowUTC);
      tomorrowUTC.setUTCDate(tomorrowUTC.getUTCDate() + 1);
      
      // Also get tomorrow in local time for comparison
      const tomorrowLocal = new Date();
      tomorrowLocal.setDate(tomorrowLocal.getDate() + 1);
      
      console.log(`Tomorrow UTC: ${tomorrowUTC.toISOString()}`);
      console.log(`Tomorrow Local: ${tomorrowLocal.toISOString()}`);
      
      // Get tomorrow date strings in different formats
      const tomorrowDateStrings = [
        tomorrowUTC.toISOString().split('T')[0],    // 2025-09-10
        tomorrowLocal.toISOString().split('T')[0],  // 2025-09-10
        tomorrowUTC.toDateString(),                 // Tue Sep 10 2025
        tomorrowLocal.toDateString()                // Tue Sep 10 2025
      ];
      
      console.log(`Tomorrow date strings to match: ${JSON.stringify(tomorrowDateStrings)}`);

      const notifications = await storage.getNotifications();
      console.log(`Total notifications in database: ${notifications.length}`);

      // Filter for planned notifications first
      const plannedNotifications = notifications.filter(n => n.status === 'planned');
      console.log(`Planned notifications: ${plannedNotifications.length}`);
      
      // Enhanced logging for all planned notifications
      plannedNotifications.forEach((n, index) => {
        const startDate = n.startDate ? new Date(n.startDate) : null;
        console.log(`[${index + 1}] Planned notification:`);
        console.log(`  - ID: ${n.id}`);
        console.log(`  - Title: ${n.title}`);
        console.log(`  - StartDate: ${startDate?.toISOString()}`);
        console.log(`  - StartDate Local: ${startDate?.toString()}`);
        console.log(`  - Status: ${n.status}`);
        
        if (startDate) {
          const startDateString = startDate.toISOString().split('T')[0];
          console.log(`  - Start date string: ${startDateString}`);
          console.log(`  - Matches tomorrow? ${tomorrowDateStrings.includes(startDateString)}`);
        }
      });

      // Filter for notifications starting tomorrow with multiple comparison methods
      const tomorrowNotifications = plannedNotifications.filter(notification => {
        if (!notification.startDate) {
          console.log(`❌ Notification ${notification.id} has no startDate`);
          return false;
        }

        const startDate = new Date(notification.startDate);
        const startDateString = startDate.toISOString().split('T')[0];
        
        // Method 1: Compare date strings
        const matchesStringComparison = tomorrowDateStrings.includes(startDateString);
        
        // Method 2: Compare date components
        const tomorrowDateOnly = new Date(tomorrowUTC.getUTCFullYear(), tomorrowUTC.getUTCMonth(), tomorrowUTC.getUTCDate());
        const startDateOnly = new Date(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate());
        const matchesDateComparison = tomorrowDateOnly.getTime() === startDateOnly.getTime();
        
        // Method 3: Check if date falls on tomorrow (more flexible)
        const dayDifference = Math.floor((startDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        const matchesDayDifference = dayDifference >= 0 && dayDifference < 2; // Tomorrow or close to it
        
        console.log(`🔍 Checking notification ${notification.id}:`);
        console.log(`  - Start date: ${startDate.toISOString()}`);
        console.log(`  - Start date string: ${startDateString}`);
        console.log(`  - String match: ${matchesStringComparison}`);
        console.log(`  - Date match: ${matchesDateComparison}`);
        console.log(`  - Day difference: ${dayDifference} (match: ${matchesDayDifference})`);
        
        // Use the most permissive matching - if any method matches, include it
        const shouldInclude = matchesStringComparison || matchesDateComparison || (dayDifference === 1);
        console.log(`  - ✅ Include: ${shouldInclude}`);
        
        return shouldInclude;
      });

      console.log(`🎯 Final result: Found ${tomorrowNotifications.length} notifications for tomorrow`);
      tomorrowNotifications.forEach(n => {
        console.log(`  ✅ ${n.id}: ${n.title} (starts: ${new Date(n.startDate).toISOString()})`);
      });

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
        date: tomorrowUTC.toISOString().split('T')[0],
        server_time: now.toISOString(),
        count: scriptableData.length,
        generated_at: new Date().toISOString(),
        api_info: {
          endpoint: "/api/feeds/scriptable/tomorrow",
          description: "Tomorrow's planned notifications ready to be activated",
          usage: "Shows planned notifications starting tomorrow that can be activated"
        },
        debug: {
          server_timezone: serverTimezone,
          tomorrow_date_utc: tomorrowUTC.toISOString().split('T')[0],
          tomorrow_date_local: tomorrowLocal.toISOString().split('T')[0],
          total_notifications: notifications.length,
          planned_notifications: plannedNotifications.length,
          filtered_count: tomorrowNotifications.length,
          date_strings_checked: tomorrowDateStrings
        },
        notifications: scriptableData
      };

      console.log(`=== TOMORROW FEED DEBUG END ===`);
      
      res.set('Content-Type', 'application/json; charset=utf-8');
      res.set('Access-Control-Allow-Origin', '*');
      res.json(response);
    } catch (error) {
      console.error('Scriptable tomorrow feed error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch tomorrow notifications for Scriptable',
        generated_at: new Date().toISOString(),
        debug: { error_message: error instanceof Error ? error.message : String(error) }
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

  // API endpoint to get auto-expiration setting
  app.get('/api/settings/auto-expiration', async (req: Request, res: Response) => {
    try {
      const enabled = await storage.getAutoExpirationSetting();
      res.json({ enabled });
    } catch (error) {
      console.error('Error fetching auto-expiration setting:', error);
      res.status(500).json({ message: 'Failed to fetch auto-expiration setting' });
    }
  });

  // API endpoint to set auto-expiration setting
  app.post('/api/settings/auto-expiration', async (req: Request, res: Response) => {
    try {
      const { enabled } = req.body;

      if (typeof enabled !== 'boolean') {
        return res.status(400).json({ message: 'enabled moet een boolean zijn' });
      }

      await storage.setAutoExpirationSetting(enabled);
      res.json({ 
        success: true, 
        enabled,
        message: `Automatische vervaldatum updates ${enabled ? 'ingeschakeld' : 'uitgeschakeld'}`
      });
    } catch (error) {
      console.error('Error setting auto-expiration setting:', error);
      res.status(500).json({ message: 'Failed to set auto-expiration setting' });
    }
  });

  // Object storage upload endpoint
  app.post('/api/objects/upload', async (req: Request, res: Response) => {
    try {
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();

      res.json({
        uploadURL,
        method: 'PUT'
      });
    } catch (error) {
      console.error('Error generating upload URL:', error);
      res.status(500).json({ 
        error: 'Failed to generate upload URL',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Get documents for a notification
  app.get('/api/notifications/:id/documents', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const documents = await storage.getDocumentsByNotificationId(id);
      res.json(documents);
    } catch (error) {
      console.error(`Error fetching documents for notification ${req.params.id}:`, error);
      res.status(500).json({ message: 'Failed to fetch documents' });
    }
  });

  // Attach uploaded document to notification
  app.post('/api/notifications/:id/documents', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { uploadURL, fileName, fileSize } = req.body;

      if (!uploadURL || !fileName) {
        return res.status(400).json({ message: 'Upload URL and file name are required' });
      }

      // Check if notification exists
      const notification = await storage.getNotificationById(id);
      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      // Normalize the object path from the upload URL
      const objectStorageService = new ObjectStorageService();
      const normalizedPath = objectStorageService.normalizeObjectEntityPath(uploadURL);

      // Create document record
      const document = await storage.createDocument({
        notificationId: id,
        name: fileName,
        originalName: fileName,
        size: fileSize?.toString() || null,
        objectPath: normalizedPath,
        uploadedById: null
      });

      res.status(201).json(document);
    } catch (error) {
      console.error('Error attaching document to notification:', error);
      res.status(500).json({ message: 'Failed to attach document' });
    }
  });

  // Document download endpoint
  app.get('/d/:id', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      const document = await storage.getDocumentById(id);
      if (!document) {
        return res.status(404).json({ message: 'Document not found' });
      }

      const objectStorageService = new ObjectStorageService();
      const objectFile = await objectStorageService.getObjectEntityFile(document.objectPath);

      // Set download filename
      res.setHeader('Content-Disposition', `attachment; filename="${document.originalName || document.name}"`);

      await objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error('Error downloading document:', error);
      res.status(500).json({ message: 'Failed to download document' });
    }
  });

  console.log("🛣️ Registering routes...");


  // Get short URL and redirect
  app.get("/s/:shortCode", async (req, res) => {
    try {
      const { shortCode } = req.params;

      if (!shortCode) {
        return res.status(400).json({ message: "Short code is required" });
      }

      console.log(`Looking up short URL: ${shortCode}`);
      const documentId = await storage.getDocumentIdByShortCode(shortCode);

      if (!documentId) {
        console.log(`Short URL not found: ${shortCode}`);
        return res.status(404).json({ message: "Short URL not found" });
      }

      console.log(`Found short URL, redirecting to document: ${documentId}`);

      // Get the document to build the full URL
      const document = await storage.getDocumentById(documentId);
      if (!document) {
        console.log(`Document not found for short URL: ${documentId}`);
        return res.status(404).json({ message: "Document not found" });
      }

      // Redirect to the document view page
      const redirectUrl = `/notifications/${document.notificationId}?doc=${document.id}`;
      console.log(`Redirecting to: ${redirectUrl}`);

      res.redirect(redirectUrl);
    } catch (error) {
      console.error("Error processing short URL:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Work Type Categories API
  app.get("/api/work-type-categories", async (req, res) => {
    try {
      const categories = await storage.getWorkTypeCategories();
      res.json(categories);
    } catch (error) {
      console.error("Error fetching work type categories:", error);
      res.status(500).json({ message: "Failed to fetch work type categories" });
    }
  });

  app.post("/api/work-type-categories", async (req, res) => {
    try {
      const { name, value, description } = req.body;

      if (!name || !value) {
        return res.status(400).json({ message: "Name and value are required" });
      }

      const category = await storage.createWorkTypeCategory({
        name,
        value: value.toLowerCase().replace(/\s+/g, '_'),
        description,
        createdById: (req as any).user?.id,
      });

      res.status(201).json(category);
    } catch (error) {
      console.error("Error creating work type category:", error);
      res.status(500).json({ message: "Failed to create work type category" });
    }
  });

  app.put("/api/work-type-categories/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { name, value, description, isActive } = req.body;

      const category = await storage.updateWorkTypeCategory(id, {
        name,
        value: value?.toLowerCase().replace(/\s+/g, '_'),
        description,
        isActive,
      });

      if (!category) {
        return res.status(404).json({ message: "Work type category not found" });
      }

      res.json(category);
    } catch (error) {
      console.error("Error updating work type category:", error);
      res.status(500).json({ message: "Failed to update work type category" });
    }
  });

  app.delete("/api/work-type-categories/:id", async (req, res) => {
    try {
      const { id } = req.params;

      await storage.deleteWorkTypeCategory(id);

      res.json({ message: "Work type category deleted successfully" });
    } catch (error) {
      console.error("Error deleting work type category:", error);
      if (error instanceof Error && error.message.includes('Standaard categorieën')) {
        return res.status(400).json({ message: error.message });
      }
      res.status(500).json({ message: "Failed to delete work type category" });
    }
  });

  // Test endpoint
  app.get("/api/test", (req, res) => {
    res.json({ message: "API is working!" });
  });

  // Root route handler for SPA
  app.get("/", (req, res, next) => {
    // In development, this will be handled by Vite middleware
    // In production, this will serve the built index.html
    next();
  });

  // This endpoint is now handled in localAuth.ts

  // Dashboard stats endpoint
  app.get('/api/dashboard/stats', requireAuth, async (req: Request, res: Response) => {
    try {
      const activeWorks = await storage.getNotificationsByStatus('active');
      const reviewing = await storage.getNotificationsByStatus('reviewing');

      // Get completed notifications from this week
      const now = new Date();
      const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 7);

      const completedThisWeek = await storage.getCompletedNotificationsInRange(startOfWeek, endOfWeek);
      const totalDocuments = await storage.getTotalDocumentsCount();

      const stats = {
        activeWorks: activeWorks.length,
        reviewing: reviewing.length,
        completedThisWeek: completedThisWeek.length,
        totalDocuments: totalDocuments
      };

      console.log('Dashboard stats calculated:', stats);
      res.json(stats);
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
      res.status(500).json({ message: 'Failed to fetch dashboard statistics' });
    }
  });

  return app;
}