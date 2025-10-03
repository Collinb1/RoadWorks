import type { Express, Request, Response } from "express";
import { storage } from "./storage";
import { insertNotificationSchema, analytics } from "@shared/schema";
import { z } from "zod";
import { ObjectStorageService } from "./objectStorage";
import { randomUUID } from "crypto";
import * as fs from 'fs'; // Import the fs module
import multer from 'multer';
import { authenticateToken } from "./localAuth";
import aiService from "./aiService";
import { count, desc } from "drizzle-orm";
import { eq } from "drizzle-orm"; // Import eq for comparisons
import { notifications } from "@shared/schema"; // Import notifications table for settings
import { db } from "./db"; // Import db for database access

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

// Analytics tracking middleware for public pages
const trackPublicPageView = async (req: Request, res: Response, next: Function) => {
  try {
    const page = req.path.includes('/public/notification/') ? 'public-notification' :
                 req.path === '/public/overview' ? 'public-overview' :
                 req.path === '/public/iframe' ? 'public-iframe' :
                 req.path === '/narrowcasting' ? 'public-narrowcasting' :
                 req.path.includes('/public/whatsapp/') ? 'public-whatsapp' :
                 'public-other';

    console.log(`Analytics: Tracking page view - Page: ${page}, Path: ${req.path}, IP: ${req.ip}`);

    await storage.trackPageView({
      page,
      path: req.path,
      userAgent: req.get('User-Agent') || null,
      ipAddress: req.ip || req.connection.remoteAddress || null,
      referer: req.get('Referer') || null,
      date: new Date().toISOString().split('T')[0]
    });

    console.log(`Analytics: Successfully tracked page view for ${page}`);
  } catch (error) {
    console.error('Analytics tracking error:', error);
    console.error('Error details:', error instanceof Error ? error.message : String(error));
  }
  next();
};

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

      // Automatically set status to 'planned' if start date is in the future
      if (processedData.startDate) {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startDate = new Date(processedData.startDate);
        const startDateOnly = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

        // Only auto-set status if not explicitly provided
        if (!processedData.status) {
          if (startDateOnly > today) {
            processedData.status = 'planned';
            console.log(`Auto-setting status to 'planned' for notification with future start date: ${startDate.toLocaleDateString()}`);
          } else {
            processedData.status = 'active';
            console.log(`Auto-setting status to 'active' for notification starting today or in the past: ${startDate.toLocaleDateString()}`);
          }
        }
      } else {
        // Default status if no start date
        processedData.status = processedData.status || 'active';
      }

      const validatedData = insertNotificationSchema.parse(processedData);
      const newNotification = await storage.createNotification(validatedData);

      // Clear any cache headers to ensure feeds are refreshed
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');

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
      console.log(`PUT /api/notifications/${id} - Request body:`, JSON.stringify(req.body, null, 2));

      const notification = await storage.getNotificationById(id);
      if (!notification) {
        console.log(`Notification not found: ${id}`);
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

      console.log(`Processed data for validation:`, JSON.stringify({
        ...processedData,
        startDate: processedData.startDate?.toISOString?.() || processedData.startDate,
        endDate: processedData.endDate?.toISOString?.() || processedData.endDate
      }, null, 2));

      const updateData = insertNotificationSchema.partial().parse(processedData);
      console.log(`Validated update data:`, JSON.stringify({
        ...updateData,
        startDate: updateData.startDate?.toISOString?.() || updateData.startDate,
        endDate: updateData.endDate?.toISOString?.() || updateData.endDate
      }, null, 2));

      const updatedNotification = await storage.updateNotification(id, updateData);
      console.log(`Successfully updated notification ${id}`);

      // Clear any cache headers to ensure feeds are refreshed
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');

      res.json(updatedNotification);
    } catch (error) {
      console.error(`Error updating notification with id ${id}:`, error);

      if (error instanceof z.ZodError) {
        console.error('Zod validation errors:', error.errors);
        return res.status(400).json({ 
          message: 'Validation error', 
          errors: error.errors,
          details: error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
        });
      }

      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      console.error('Update error details:', errorMessage);

      res.status(500).json({ 
        message: 'Failed to update notification',
        error: errorMessage,
        timestamp: new Date().toISOString()
      });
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

      // Clear any cache headers to ensure feeds are refreshed
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');

      res.json({ message: 'Notification deleted successfully' });
    } catch (error) {
      console.error(`Error deleting notification with id ${id}:`, error);
      res.status(500).json({ message: 'Failed to delete notification' });
    }
  });

  // Public API endpoint to get all active notifications
  app.get('/api/public/notifications/active', trackPublicPageView, async (req: Request, res: Response) => {
    try {
      const notifications = await storage.getNotifications();

      // Filter for active notifications that haven't ended yet and exclude system notifications
      const now = new Date();
      const activeNotifications = notifications.filter(notification => 
        notification.status === 'active' && 
        notification.endDate && 
        new Date(notification.endDate) >= now &&
        notification.title !== '__AI_PROMPTS_SETTINGS__' &&
        notification.title !== '__AUTO_EXPIRATION_SETTING__'
      );

      res.json(activeNotifications);
    } catch (error) {
      console.error('Error fetching active public notifications:', error);
      res.status(500).json({ message: 'Failed to fetch active notifications' });
    }
  });

  // Public API endpoint for narrow casting (active and planned notifications)
  app.get('/api/public/notifications/narrowcasting', trackPublicPageView, async (req: Request, res: Response) => {
    try {
      const notifications = await storage.getNotifications();

      // Filter for active notifications that haven't ended yet and planned notifications, exclude system notifications
      const now = new Date();
      const narrowcastingNotifications = notifications.filter(notification => {
        // Exclude system notifications
        if (notification.title === '__AI_PROMPTS_SETTINGS__' || notification.title === '__AUTO_EXPIRATION_SETTING__') {
          return false;
        }

        if (notification.status === 'active') {
          return notification.endDate && new Date(notification.endDate) >= now;
        }
        if (notification.status === 'planned') {
          // Include planned notifications that start within the next 30 days
          const thirtyDaysFromNow = new Date(now.getTime() + (30 * 24 * 60 * 60 * 1000));
          return notification.startDate && new Date(notification.startDate) <= thirtyDaysFromNow;
        }
        return false;
      });

      // Sort by status (active first, then planned) and then by start date
      narrowcastingNotifications.sort((a, b) => {
        // Status priority: active first, then planned
        if (a.status !== b.status) {
          if (a.status === 'active') return -1;
          if (b.status === 'active') return 1;
        }

        // Then sort by start date
        const dateA = new Date(a.startDate).getTime();
        const dateB = new Date(b.startDate).getTime();
        return dateA - dateB;
      });

      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');

      res.json(narrowcastingNotifications);
    } catch (error) {
      console.error('Error fetching narrow casting notifications:', error);
      res.status(500).json({ message: 'Failed to fetch narrow casting notifications' });
    }
  });

  // Public API endpoint to get notification details
  app.get('/api/public/notifications/:id', trackPublicPageView, async (req: Request, res: Response) => {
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

  // API endpoint to update WhatsApp template
  app.put('/api/notifications/:id/whatsapp-template', requireAuth, async (req: Request, res: Response) => {
    const id = req.params.id;
    try {
      console.log(`PUT /api/notifications/${id}/whatsapp-template - Request body:`, req.body);

      const { template } = req.body;

      if (!template || typeof template !== 'string') {
        console.log('Template validation failed:', { template, type: typeof template });
        return res.status(400).json({ message: 'Template is required' });
      }

      const notification = await storage.getNotificationById(id);
      if (!notification) {
        console.log(`Notification not found: ${id}`);
        return res.status(404).json({ message: 'Notification not found' });
      }

      console.log(`Updating WhatsApp template for notification ${id}`);
      const updatedNotification = await storage.updateNotification(id, {
        whatsappTemplate: template
      });

      console.log(`Successfully updated WhatsApp template for notification ${id}`);

      // Clear any cache headers to ensure feeds are refreshed
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');

      res.json({ 
        success: true, 
        message: 'WhatsApp template updated successfully',
        whatsappTemplate: template
      });
    } catch (error) {
      console.error(`Error updating WhatsApp template for notification ${id}:`, error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      res.status(500).json({ 
        message: 'Failed to update WhatsApp template',
        error: errorMessage,
        timestamp: new Date().toISOString()
      });
    }
  });

  // Public API endpoint to get WhatsApp message data
  app.get('/api/public/notifications/:id/whatsapp', trackPublicPageView, async (req: Request, res: Response) => {
    const id = req.params.id;
    try {
      const notification = await storage.getNotificationById(id);

      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      const documents = await storage.getDocumentsByNotificationId(id);
      const baseUrl = `${req.protocol}://${req.get('host')}`;

      let message: string;

      // Use existing whatsappTemplate if available, otherwise generate new one using AI
      if (notification.whatsappTemplate && notification.whatsappTemplate.trim() !== '') {
        message = notification.whatsappTemplate;
      } else {
        // Generate WhatsApp template using AI service and custom prompt
        try {
          const startDate = notification.startDate ? new Date(notification.startDate) : new Date();
          const endDate = notification.endDate ? new Date(notification.endDate) : new Date(Date.now() + 24 * 60 * 60 * 1000);

          message = await aiService.generateWhatsAppTemplate({
            title: notification.title || 'Wegwerkzaamheden',
            location: notification.location,
            startDate,
            endDate,
            workType: notification.workType || 'overig',
            alternativeRoute: notification.alternativeRoute,
            specialNotes: notification.specialNotes,
            emergencyServicesAccess: notification.emergencyServicesAccess
          }, notification.id);

          // Update notification with generated template for future use
          await storage.updateNotification(id, {
            whatsappTemplate: message
          });
        } catch (aiError) {
          console.error('AI template generation failed, using fallback template:', aiError);

          // Fallback to simple template if AI fails
          message = `🚨 ${notification.title || 'Urgent Notification'} 🚨

Details: ${notification.description || 'See details via the app.'}
Locatie: ${notification.location || 'N/A'}
${notification.startDate ? `Start: ${new Date(notification.startDate).toLocaleDateString('nl-NL')}\n` : ''}
${notification.endDate ? `Eind: ${new Date(notification.endDate).toLocaleDateString('nl-NL')}\n` : ''}
Type werkzaamheden: ${notification.workType || 'N/A'}
Status: ${notification.status || 'N/A'}
Hulpdiensten: ${notification.emergencyServicesAccess || 'N/A'}

Meer info: ${baseUrl}/public/notification/${notification.id}
${documents.length > 0 ? `\nDocumenten (${documents.length}): ${documents.map(doc => `${baseUrl}/d/${doc.id}`).join('\n')}\n` : ''}`;
        }
      }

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
  app.get('/public/whatsapp/:id', trackPublicPageView, async (req: Request, res: Response) => {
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
  app.get('/public/whatsapp/:id/plain', trackPublicPageView, async (req: Request, res: Response) => {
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

      // Automatically set status to 'planned' if start date is in the future
      if (!processedResult.status && processedResult.startDate) {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startDate = new Date(processedResult.startDate);
        const startDateOnly = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

        if (startDateOnly > today) {
          processedResult.status = 'planned';
          console.log(`AI: Auto-setting status to 'planned' for notification with future start date: ${startDate.toLocaleDateString()}`);
        } else {
          processedResult.status = 'active';
          console.log(`AI: Auto-setting status to 'active' for notification starting today or in the past: ${startDate.toLocaleDateString()}`);
        }
      } else if (!processedResult.status) {
        processedResult.status = 'active';
      }

      // Save the notification directly
      const validatedData = insertNotificationSchema.parse(processedResult);

      const newNotification = await storage.createNotification(validatedData);

      // Update the WhatsApp template with the actual notification ID and public URL
      const updatedTemplate = processedResult.whatsappTemplate?.replace(
        'Meer informatie beschikbaar via de wegbeheer app',
        `${req.protocol}://${req.get('host')}/public/notification/${newNotification.id}`
      );

      if (updatedTemplate && updatedTemplate !== processedResult.whatsappTemplate) {
        await storage.updateNotification(newNotification.id, {
          whatsappTemplate: updatedTemplate
        });
        // Update the returned notification object
        newNotification.whatsappTemplate = updatedTemplate;
      }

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

      // Automatically set status to 'planned' if start date is in the future
      if (!processedData.status && processedData.startDate) {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startDate = new Date(processedData.startDate);
        const startDateOnly = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

        if (startDateOnly > today) {
          processedData.status = 'planned';
          console.log(`AI Save: Auto-setting status to 'planned' for notification with future start date: ${startDate.toLocaleDateString()}`);
        } else {
          processedData.status = 'active';
          console.log(`AI Save: Auto-setting status to 'active' for notification starting today or in the past: ${startDate.toLocaleDateString()}`);
        }
      } else if (!processedData.status) {
        processedData.status = 'active';
      }

      const validatedData = insertNotificationSchema.parse(processedData);
      const newNotification = await storage.createNotification(validatedData);

      // Update the WhatsApp template with the actual notification ID and public URL
      const updatedTemplate = processedData.whatsappTemplate?.replace(
        'Meer informatie beschikbaar via de wegbeheer app',
        `${req.protocol}://${req.get('host')}/public/notification/${newNotification.id}`
      );

      if (updatedTemplate && updatedTemplate !== processedData.whatsappTemplate) {
        await storage.updateNotification(newNotification.id, {
          whatsappTemplate: updatedTemplate
        });
        // Update the returned notification object
        newNotification.whatsappTemplate = updatedTemplate;
      }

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

      // Automatically set status to 'planned' if start date is in the future
      if (!processedResult.status && processedResult.startDate) {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startDate = new Date(processedResult.startDate);
        const startDateOnly = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

        if (startDateOnly > today) {
          processedResult.status = 'planned';
          console.log(`AI File: Auto-setting status to 'planned' for notification with future start date: ${startDate.toLocaleDateString()}`);
        } else {
          processedResult.status = 'active';
          console.log(`AI File: Auto-setting status to 'active' for notification starting today or in the past: ${startDate.toLocaleDateString()}`);
        }
      } else if (!processedResult.status) {
        processedResult.status = 'active';
      }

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

      // Filter for active notifications that haven't ended yet and exclude system notifications
      const activeNotifications = notifications.filter(notification => 
        notification.status === 'active' && 
        notification.endDate && 
        new Date(notification.endDate) >= now &&
        notification.title !== '__AI_PROMPTS_SETTINGS__' &&
        notification.title !== '__AUTO_EXPIRATION_SETTING__'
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

      // Disable caching to ensure fresh data
      res.set('Content-Type', 'application/json; charset=utf-8');
      res.set('Access-Control-Allow-Origin', '*');
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');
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
      res.setHeader('Last-Modified', new Date().toUTCString());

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
      res.setHeader('Last-Modified', new Date().toUTCString());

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
      res.setHeader('Last-Modified', new Date().toUTCString());

      res.send(icsContent);
    } catch (error) {
      console.error('Error generating upcoming calendar feed:', error);
      res.status(500).json({ message: 'Failed to generate calendar feed' });
    }
  });

  // Scriptable planned feed - shows all planned notifications
  app.get("/api/feeds/scriptable/tomorrow", async (req: Request, res: Response) => {
    try {
      const now = new Date();

      console.log(`=== PLANNED FEED (ALL PLANNED NOTIFICATIONS) ===`);
      console.log(`Server time (UTC): ${now.toISOString()}`);

      const notifications = await storage.getNotifications();
      console.log(`Total notifications in database: ${notifications.length}`);

      // Filter for planned notifications only (no date filter) and exclude system notifications
      const plannedNotifications = notifications.filter(n => 
        n.status === 'planned' &&
        n.title !== '__AI_PROMPTS_SETTINGS__' &&
        n.title !== '__AUTO_EXPIRATION_SETTING__'
      );
      console.log(`Planned notifications: ${plannedNotifications.length}`);

      const scriptableData = await Promise.all(plannedNotifications.map(async notification => {
        const baseUrl = `${req.protocol}://${req.get('host')}`;

        // Get documents for this notification
        const documents = await storage.getDocumentsByNotificationId(notification.id);

        // Generate WhatsApp template
        const formatDateTime = (dateStr: string | null) => {
          if (!dateStr) return '[datum/tijd niet opgegeven]';
          const date = new Date(dateStr);
          const dateStr_nl = date.toLocaleDateString('nl-NL', { 
            day: 'numeric', 
            month: 'long', 
            year: 'numeric' 
          });
          const timeStr = date.toLocaleTimeString('nl-NL', { 
            hour: '2-digit', 
            minute: '2-digit' 
          });
          return `${dateStr_nl} om ${timeStr}`;
        };

        const startDateTime = formatDateTime(notification.startDate?.toISOString() || null);
        const endDateTime = formatDateTime(notification.endDate?.toISOString() || null);

        const documentSection = documents && documents.length > 0 
          ? `\n\nDocumenten:\n${documents.map(doc => 
              `• ${doc.originalName || doc.name} → ${baseUrl}/d/${doc.id}`
            ).join('\n')}`
          : '';

        // Use stored WhatsApp template from AI processing, or generate complete fallback
        let whatsappTemplate = notification.whatsappTemplate;

        if (!whatsappTemplate) {
          // Generate complete fallback template for non-AI notifications
          const workTypeStr = notification.workType === 'overig' ? 'werkzaamheden' : notification.workType;
          const alternativeText = notification.alternativeRoute ? 
            `Het verkeer kan ${notification.alternativeRoute}.` : 
            'Verkeer wordt omgeleid via alternatieve routes.';
          const specialNotesText = notification.specialNotes || 
            'Weggebruikers worden verzocht rekening te houden met mogelijke vertraging.';
          const emergencyText = notification.emergencyServicesAccess || 
            'Nood- en hulpdiensten kunnen gebruik maken van alternatieve routes.';

          whatsappTemplate = `*Werkzaamheden ${notification.location} ${new Date(notification.startDate || Date.now()).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}*

Van ${startDateTime} tot ${endDateTime} vinden er ${workTypeStr} plaats aan ${notification.location}.
Hierdoor is de weg afgesloten. ${alternativeText}

Bijzonderheden: ${specialNotesText}

_Specifiek voor hulpdiensten: ${emergencyText}_

Voor meer info: ${baseUrl}/public/notification/${notification.id}`;
        }

        // Ensure public URL is included in template
        if (!whatsappTemplate.includes(baseUrl)) {
          whatsappTemplate = whatsappTemplate.replace(
            /Voor meer info:.*$/,
            `Voor meer info: ${baseUrl}/public/notification/${notification.id}`
          );
        }
        if (documentSection) {
          whatsappTemplate += documentSection;
        }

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
          whatsappTemplate: whatsappTemplate,
          whatsappTemplateEncoded: encodeURIComponent(whatsappTemplate),
          documentsCount: documents.length,
          createdAt: notification.createdAt?.toISOString() || ''
        };
      }));

      const response = {
        success: true,
        server_time: now.toISOString(),
        count: scriptableData.length,
        generated_at: new Date().toISOString(),
        api_info: {
          endpoint: "/api/feeds/scriptable/tomorrow",
          description: "All planned notifications that can be activated",
          usage: "Shows all planned notifications regardless of start date"
        },
        debug: {
          total_notifications: notifications.length,
          planned_notifications: plannedNotifications.length,
          filtered_count: plannedNotifications.length
        },
        notifications: scriptableData
      };

      console.log(`=== RESULT: ${scriptableData.length} planned notifications returned ===`);

      res.set('Content-Type', 'application/json; charset=utf-8');
      res.set('Access-Control-Allow-Origin', '*');
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');
      res.json(response);
    } catch (error) {
      console.error('Scriptable planned feed error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch planned notifications for Scriptable',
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

  // Get markers for a notification
  app.get('/api/notifications/:id/markers', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const markers = await storage.getMarkersByNotificationId(id);
      res.json(markers);
    } catch (error) {
      console.error(`Error fetching markers for notification ${req.params.id}:`, error);
      res.status(500).json({ message: 'Failed to fetch markers' });
    }
  });

  // Add marker to a notification
  app.post('/api/notifications/:id/markers', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { latitude, longitude, description, markerType } = req.body;

      if (!latitude || !longitude || !markerType) {
        return res.status(400).json({ message: 'Latitude, longitude en marker type zijn vereist' });
      }

      // Check if notification exists
      const notification = await storage.getNotificationById(id);
      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      const marker = await storage.createMarker({
        notificationId: id,
        latitude: String(latitude),
        longitude: String(longitude),
        description: description || 'Marker',
        markerType: markerType,
        createdById: null
      });

      res.status(201).json(marker);
    } catch (error) {
      console.error('Error creating marker:', error);
      res.status(500).json({ message: 'Failed to create marker' });
    }
  });

  // Delete marker
  app.delete('/api/markers/:id', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      await storage.deleteMarker(id);
      res.json({ message: 'Marker deleted successfully' });
    } catch (error) {
      console.error('Error deleting marker:', error);
      res.status(500).json({ message: 'Failed to delete marker' });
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

  // Email status endpoint
  app.get('/api/email/status', async (req: Request, res: Response) => {
    try {
      // Basic email status check
      const hasEmailConfig = !!(process.env.EMAIL_USER && process.env.EMAIL_PASS);

      res.json({
        configured: hasEmailConfig,
        status: hasEmailConfig ? 'ready' : 'not_configured',
        lastCheck: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error checking email status:', error);
      res.status(500).json({ 
        configured: false,
        status: 'error',
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
    }
  });

  // AI settings endpoints
  app.get('/api/settings/ai', async (req: Request, res: Response) => {
    try {
      const hasOpenAIKey = !!process.env.OPENAI_API_KEY;

      res.json({
        configured: hasOpenAIKey,
        status: hasOpenAIKey ? 'ready' : 'not_configured'
      });
    } catch (error) {
      console.error('Error fetching AI settings:', error);
      res.status(500).json({ 
        configured: false,
        status: 'error',
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
    }
  });

  app.get('/api/settings/ai-prompts', async (req: Request, res: Response) => {
    try {
      console.log('GET /api/settings/ai-prompts - Fetching AI prompts...');

      // Try to get saved prompts first
      const savedPrompts = await storage.getAiPrompts();

      if (savedPrompts) {
        console.log('Returning saved AI prompts');
        res.json(savedPrompts);
      } else {
        // Return default AI prompts if none saved
        console.log('No saved prompts found, returning defaults');
        const defaultPrompts = {
          email: 'Extract road work information from email content',
          text: 'Extract road work information from text',
          file: 'Extract road work information from document',
          whatsapp: 'Maak Wegbeheer melding voor whatsapp'
        };
        res.json(defaultPrompts);
      }
    } catch (error) {
      console.error('Error fetching AI prompts:', error);
      res.status(500).json({ 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
    }
  });

  app.put('/api/settings/ai-prompts', async (req: Request, res: Response) => {
    try {
      console.log('PUT /api/settings/ai-prompts - Request body:', req.body);

      const { email, text, file, whatsapp } = req.body;

      if (!email || !text || !file) {
        console.log('Validation failed: missing required fields');
        return res.status(400).json({ 
          error: 'Email, text en file prompts zijn verplicht' 
        });
      }

      const promptsToSave = { 
        email: email.trim(), 
        text: text.trim(), 
        file: file.trim(), 
        whatsapp: (whatsapp || '').trim()
      };

      console.log('Saving AI prompts:', promptsToSave);

      await storage.saveAiPrompts(promptsToSave);

      console.log('AI prompts saved successfully');

      res.json({ 
        success: true,
        message: 'AI prompts opgeslagen',
        prompts: promptsToSave
      });
    } catch (error) {
      console.error('Error saving AI prompts:', error);
      res.status(500).json({ 
        error: error instanceof Error ? error.message : 'Failed to save AI prompts' 
      });
    }
  });

  // Todo endpoints
  app.get('/api/notifications/:id/todos', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const todos = await storage.getTodosByNotificationId(id);
      res.json(todos);
    } catch (error) {
      console.error(`Error fetching todos for notification ${req.params.id}:`, error);
      res.status(500).json({ message: 'Failed to fetch todos' });
    }
  });

  app.post('/api/notifications/:id/todos', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { text } = req.body;

      if (!text || typeof text !== 'string') {
        return res.status(400).json({ message: 'Text is required' });
      }

      // Check if notification exists
      const notification = await storage.getNotificationById(id);
      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      const todo = await storage.createTodo({
        notificationId: id,
        text: text.trim(),
        completed: false,
        createdById: null
      });

      res.status(201).json(todo);
    } catch (error) {
      console.error('Error creating todo:', error);
      res.status(500).json({ message: 'Failed to create todo' });
    }
  });

  app.put('/api/todos/:id', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { text, completed } = req.body;

      const todo = await storage.updateTodo(id, { text, completed });
      res.json(todo);
    } catch (error) {
      console.error('Error updating todo:', error);
      res.status(500).json({ message: 'Failed to update todo' });
    }
  });

  app.delete('/api/todos/:id', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      await storage.deleteTodo(id);
      res.json({ message: 'Todo deleted successfully' });
    } catch (error) {
      console.error('Error deleting todo:', error);
      res.status(500).json({ message: 'Failed to delete todo' });
    }
  });

  // Analytics endpoints
  app.get('/api/analytics/summary', requireAuth, async (req: Request, res: Response) => {
    try {
      const days = parseInt(req.query.days as string) || 30;
      const summary = await storage.getAnalyticsSummary(days);
      res.json(summary);
    } catch (error) {
      console.error('Error fetching analytics summary:', error);
      res.status(500).json({ message: 'Failed to fetch analytics summary' });
    }
  });

  // Manual page view tracking endpoint
  app.post('/api/analytics/track', async (req: Request, res: Response) => {
    try {
      const { page, path } = req.body;
      await storage.trackPageView({
        page,
        path,
        userAgent: req.get('User-Agent') || null,
        ipAddress: req.ip || req.connection.remoteAddress || null,
        referer: req.get('Referer') || null,
        date: new Date().toISOString().split('T')[0]
      });
      res.json({ success: true });
    } catch (error) {
      console.error('Error tracking page view:', error);
      res.status(500).json({ message: 'Failed to track page view' });
    }
  });

  // Cleanup fake AI prompts notifications
  app.delete('/api/settings/cleanup-ai-prompts', async (req: Request, res: Response) => {
    try {
      // Delete all fake notifications created by AI prompts system
      const result = await storage.deleteNotificationsByTitle('__AI_PROMPTS_SETTINGS__');

      res.json({ 
        success: true,
        message: `${result.deletedCount || 0} AI prompt notificaties opgeruimd`,
        deletedCount: result.deletedCount || 0
      });
    } catch (error) {
      console.error('Error cleaning up AI prompts notifications:', error);
      res.status(500).json({ 
        success: false,
        message: 'Kon AI prompt notificaties niet opruimen' 
      });
    }
  });

  // Test endpoint
  app.get("/api/test", (req, res) => {
    res.json({ message: "API is working!" });
  });

  // Analytics debug endpoint
  app.get('/api/analytics/debug', requireAuth, async (req: Request, res: Response) => {
    try {
      // Get recent analytics entries
      const recentEntries = await db
        .select()
        .from(analytics)
        .orderBy(desc(analytics.timestamp))
        .limit(10);

      // Get total count
      const totalCount = await db
        .select({ count: count() })
        .from(analytics);

      res.json({
        success: true,
        totalEntries: totalCount[0]?.count || 0,
        recentEntries: recentEntries.map(entry => ({
          id: entry.id,
          page: entry.page,
          path: entry.path,
          timestamp: entry.timestamp,
          date: entry.date,
          userAgent: entry.userAgent?.substring(0, 50) + '...',
          ipAddress: entry.ipAddress
        }))
      });
    } catch (error) {
      console.error('Analytics debug error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : String(error)
      });
    }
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

  // Auto-expiration setting routes
  app.get('/api/settings/auto-expiration', async (req, res) => {
    try {
      // Check if setting exists in database
      const existingSetting = await db
        .select()
        .from(notifications)
        .where(eq(notifications.title, '__AUTO_EXPIRATION_SETTING__'))
        .limit(1);

      const enabled = existingSetting.length === 0 || existingSetting[0].description !== 'disabled';

      res.json({ enabled });
    } catch (error) {
      console.error('Error fetching auto-expiration setting:', error);
      res.status(500).json({ error: 'Failed to fetch auto-expiration setting' });
    }
  });

  app.post('/api/settings/auto-expiration', async (req, res) => {
    try {
      const { enabled } = req.body;

      // Remove any existing setting
      await db.delete(notifications)
        .where(eq(notifications.title, '__AUTO_EXPIRATION_SETTING__'));

      if (!enabled) {
        // Only create a record if we want to disable it (enabled is the default)
        await db.insert(notifications).values({
          title: '__AUTO_EXPIRATION_SETTING__',
          description: 'disabled',
          location: '',
          workType: 'setting',
          startDate: new Date(),
          endDate: new Date(),
          status: 'voltooid' as const
        });
      }

      res.json({ success: true, enabled });
    } catch (error) {
      console.error('Error updating auto-expiration setting:', error);
      res.status(500).json({ error: 'Failed to update auto-expiration setting' });
    }
  });

  // Weblinks settings routes
  app.get('/api/settings/weblinks', async (req, res) => {
    try {
      // Check if weblinks setting exists in database
      const existingSetting = await db
        .select()
        .from(notifications)
        .where(eq(notifications.title, '__WEBLINKS_SETTINGS__'))
        .limit(1);

      let weblinks;
      if (existingSetting.length > 0 && existingSetting[0].description) {
        try {
          weblinks = JSON.parse(existingSetting[0].description);
        } catch (e) {
          console.error('Error parsing weblinks JSON:', e);
          weblinks = getDefaultWeblinks();
        }
      } else {
        weblinks = getDefaultWeblinks();
      }

      res.json({ weblinks });
    } catch (error) {
      console.error('Error fetching weblinks settings:', error);
      res.status(500).json({ error: 'Failed to fetch weblinks settings' });
    }
  });

  app.post('/api/settings/weblinks', async (req, res) => {
    try {
      const { weblinks } = req.body;

      // Validate weblinks
      if (!Array.isArray(weblinks)) {
        return res.status(400).json({ error: 'Weblinks must be an array' });
      }

      // Remove any existing setting
      await db.delete(notifications)
        .where(eq(notifications.title, '__WEBLINKS_SETTINGS__'));

      // Save new weblinks
      await db.insert(notifications).values({
        title: '__WEBLINKS_SETTINGS__',
        description: JSON.stringify(weblinks),
        location: '',
        workType: 'overig',
        startDate: new Date(),
        endDate: new Date(),
        status: 'voltooid' as const
      });

      res.json({ success: true, weblinks });
    } catch (error) {
      console.error('Error saving weblinks settings:', error);
      res.status(500).json({ error: 'Failed to save weblinks settings' });
    }
  });

  // Melvin API integration routes
  app.get('/api/settings/melvin', async (req, res) => {
    try {
      const existingSetting = await db
        .select()
        .from(notifications)
        .where(eq(notifications.title, '__MELVIN_SETTINGS__'))
        .limit(1);

      let settings = {
        username: '',
        clientId: 'melvin',
        configured: false
      };

      if (existingSetting.length > 0 && existingSetting[0].description) {
        try {
          const saved = JSON.parse(existingSetting[0].description);
          settings = { ...settings, ...saved };
        } catch (e) {
          console.error('Error parsing Melvin settings JSON:', e);
        }
      }

      res.json(settings);
    } catch (error) {
      console.error('Error fetching Melvin settings:', error);
      res.status(500).json({ error: 'Failed to fetch Melvin settings' });
    }
  });

  app.post('/api/settings/melvin', async (req, res) => {
    try {
      const { username, password, clientId } = req.body;

      if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required' });
      }

      // Remove any existing setting
      await db.delete(notifications)
        .where(eq(notifications.title, '__MELVIN_SETTINGS__'));

      // Save new settings (password not stored for security)
      await db.insert(notifications).values({
        title: '__MELVIN_SETTINGS__',
        description: JSON.stringify({ 
          username, 
          clientId: clientId || 'melvin',
          configured: true 
        }),
        location: '',
        workType: 'setting',
        startDate: new Date(),
        endDate: new Date(),
        status: 'voltooid' as const
      });

      res.json({ success: true, configured: true });
    } catch (error) {
      console.error('Error saving Melvin settings:', error);
      res.status(500).json({ error: 'Failed to save Melvin settings' });
    }
  });

  app.get('/api/melvin/areas', async (req, res) => {
    try {
      const { username, password, clientId } = req.query;

      if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required' });
      }

      const melvinService = (await import('./melvinService')).default;
      const areas = await melvinService.getAreas(
        username as string, 
        password as string, 
        clientId as string
      );

      res.json({ areas });
    } catch (error) {
      console.error('Error fetching Melvin areas:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to fetch areas' });
    }
  });

  app.post('/api/melvin/import', async (req, res) => {
    try {
      const { username, password, clientId, params } = req.body;

      if (!username || !password) {
        return res.status(400).json({ error: 'Gebruikersnaam en wachtwoord zijn vereist' });
      }

      console.log(`Melvin import started with username: ${username}, clientId: ${clientId || 'melvin-frontend-prod'}`);

      const melvinService = (await import('./melvinService')).default;

      // Export data from Melvin with proper error handling
      let geoJsonData;
      try {
        geoJsonData = await melvinService.exportData(
          params,
          username,
          password,
          clientId || 'melvin-frontend-prod'
        );
      } catch (authError) {
        console.error('Melvin authentication/export error:', authError);
        const errorMsg = authError instanceof Error ? authError.message : String(authError);

        if (errorMsg.includes('401') || errorMsg.includes('Authentication failed')) {
          return res.status(401).json({ 
            error: 'Melvin authenticatie mislukt. Controleer je gebruikersnaam, wachtwoord en Client ID.' 
          });
        }

        if (errorMsg.includes('5000') || errorMsg.includes('limit')) {
          return res.status(400).json({ 
            error: 'Te veel resultaten (5000+ limit). Probeer met een kortere periode (bijv. 7 dagen).' 
          });
        }

        if (errorMsg.includes('Internal server error') || errorMsg.includes('500')) {
          // Retry with simpler parameters
          console.log('Retrying Melvin export with simplified parameters...');
          try {
            const today = new Date();
            const sevenDaysFromNow = new Date(today.getTime() + (7 * 24 * 60 * 60 * 1000));

            const simplifiedParams = {
              startPeriod: today.toISOString(),
              endPeriod: sevenDaysFromNow.toISOString(),
              areaIds: [39],
              published: true
            };

            geoJsonData = await melvinService.exportData(
              simplifiedParams,
              username,
              password,
              clientId || 'melvin-frontend-prod'
            );
          } catch (retryError) {
            return res.status(500).json({ 
              error: 'Melvin server fout. Probeer het later opnieuw of neem contact op met NDW support.',
              details: errorMsg
            });
          }
        } else {
          throw authError;
        }
      }

      console.log(`✓ Melvin export successful, processing ${geoJsonData.features.length} features...`);

      let imported = 0;
      let skipped = 0;

      for (const feature of geoJsonData.features) {
        const mappedNotification = melvinService.mapMelvinToNotification(feature);

        if (!mappedNotification) {
          skipped++;
          continue;
        }

        // BELANGRIJKE CHECK: Alleen meldingen uit RAV Gooi en Vechtstreek gemeenten
        const location = feature.properties?.location || {};
        const city = (location.city || '').toLowerCase();
        const district = (location.district || '').toLowerCase();
        const road = (location.road || '').toLowerCase();

        const ravGooiVechtstreekRegions = [
          'hilversum', 'bussum', 'naarden', 'muiden', 'muiderberg',
          'laren', 'blaricum', 'huizen', 'ankeveen', 's-graveland',
          'kortenhoef', 'nederhorst den berg', 'loosdrecht', 'nieuw-loosdrecht'
        ];

        const isInRavRegion = ravGooiVechtstreekRegions.some(region => 
          city.includes(region) || district.includes(region)
        );

        if (!isInRavRegion) {
          const roadAuthorityId = feature.properties?.roadAuthority?.id;
          console.log(`⊘ Skipping feature ${feature.id}: not from RAV Gooi en Vechtstreek region (location: ${city || district || 'unknown'}, roadAuthority: ${roadAuthorityId})`);
          skipped++;
          continue;
        }

        // Check if already imported (by externalId)
        const existing = await storage.findMelvinImportByExternalId(mappedNotification.externalId);
        if (existing) {
          console.log(`⊘ Skipping feature ${feature.id}: already imported`);
          skipped++;
          continue;
        }

        const locationStr = `${location?.road || ''} ${location?.city || ''} ${location?.district || ''}`.trim();
        console.log(`✓ Importing feature ${feature.id} from RAV Gooi en Vechtstreek - ${locationStr}`);

        // Save to pending imports
        await storage.createMelvinImport({
          externalId: mappedNotification.externalId,
          rawData: feature,
          notificationDraft: mappedNotification,
          status: 'pending',
          isPending: true,
        });
        imported++;
      }

      res.json({ 
        success: true, 
        imported, 
        skipped,
        total: geoJsonData.features.length 
      });
    } catch (error) {
      console.error('Error importing Melvin data:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to import data' });
    }
  });

  // Get pending Melvin imports
  app.get('/api/melvin/pending', async (req: Request, res: Response) => {
    try {
      const pendingImports = await storage.getPendingMelvinImports();
      res.json(pendingImports);
    } catch (error) {
      console.error('Error fetching pending Melvin imports:', error);
      res.status(500).json({ message: 'Failed to fetch pending Melvin imports' });
    }
  });

  // Approve Melvin import
  app.post('/api/melvin/:id/approve', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const userId = req.user?.id || 'system';

      const result = await storage.approveMelvinImport(id, userId);
      res.json({ success: true, notification: result.notification });
    } catch (error) {
      console.error('Error approving Melvin import:', error);
      res.status(500).json({ message: 'Failed to approve Melvin import' });
    }
  });

  // Reject/Delete Melvin import
  app.post('/api/melvin/:id/reject', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const userId = req.user?.id || 'system';
      await storage.rejectMelvinImport(id, userId);
      res.json({ success: true });
    } catch (error) {
      console.error('Error rejecting Melvin import:', error);
      res.status(500).json({ message: 'Failed to reject Melvin import' });
    }
  });

  // Approve all pending Melvin imports
  app.post('/api/melvin/approve-all', async (req: Request, res: Response) => {
    try {
      const userId = req.user?.id || 'system';
      const result = await storage.approveAllPendingMelvinImports(userId);
      res.json({ 
        success: true, 
        approvedCount: result.approvedCount,
        notifications: result.notifications
      });
    } catch (error) {
      console.error('Error approving all Melvin imports:', error);
      res.status(500).json({ message: 'Failed to approve all Melvin imports' });
    }
  });

  // Delete all pending Melvin imports
  app.post('/api/melvin/delete-all', async (req: Request, res: Response) => {
    try {
      const result = await storage.deleteAllPendingMelvinImports();
      res.json({ success: true, deletedCount: result.deletedCount });
    } catch (error) {
      console.error('Error deleting all Melvin imports:', error);
      res.status(500).json({ message: 'Failed to delete all Melvin imports' });
    }
  });


  console.log('✓ Routes registered successfully');
};

// Helper function for default weblinks
function getDefaultWeblinks() {
  return [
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
  ];
};