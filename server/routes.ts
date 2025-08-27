import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { ObjectPermission } from "./objectAcl";
import aiService from "./aiService";
import { pdfService } from "./pdfService";
import { ndwService } from "./ndwService";
import { insertNotificationSchema, insertDocumentSchema, insertNdwImportSchema } from "@shared/schema";
import multer from 'multer';
import fs from 'fs/promises'; // Use promises for async file operations
import { UrlShortenerService } from "./urlShortener";
import { emailService } from "./emailService";
import cors from "cors";

// Configure multer for file uploads
const upload = multer({ dest: 'uploads/' }); // Store uploaded files temporarily

export async function registerRoutes(app: Express): Promise<Server> {
  // CORS configuration - must be first
  app.use(cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept"],
    credentials: false
  }));

  // Handle preflight OPTIONS requests
  app.options("*", (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept');
    res.sendStatus(200);
  });

  // Auth middleware
  await setupAuth(app);

  // Auth routes
  app.get('/api/auth/user', async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Check for orphaned documents (documents in DB but not in storage)
  app.get('/api/documents/orphaned', async (req, res) => {
    try {
      const allDocuments = await storage.getAllDocuments();
      const objectStorageService = new ObjectStorageService();
      const orphanedDocuments = [];

      for (const doc of allDocuments) {
        if (!doc.objectPath) {
          orphanedDocuments.push({
            ...doc,
            issue: 'No object path'
          });
          continue;
        }

        try {
          await objectStorageService.getObjectEntityFile(`/objects/${doc.objectPath}`);
        } catch (error) {
          if (error instanceof ObjectNotFoundError) {
            orphanedDocuments.push({
              ...doc,
              issue: 'File not found in storage'
            });
          }
        }
      }

      res.json({
        totalDocuments: allDocuments.length,
        orphanedCount: orphanedDocuments.length,
        orphanedDocuments
      });
    } catch (error) {
      console.error("Error checking orphaned documents:", error);
      res.status(500).json({
        message: "Failed to check orphaned documents",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Delete orphaned documents
  app.delete('/api/documents/orphaned', async (req, res) => {
    try {
      const allDocuments = await storage.getAllDocuments();
      const objectStorageService = new ObjectStorageService();
      const deletedDocuments = [];

      for (const doc of allDocuments) {
        let shouldDelete = false;

        if (!doc.objectPath) {
          shouldDelete = true;
        } else {
          try {
            await objectStorageService.getObjectEntityFile(`/objects/${doc.objectPath}`);
          } catch (error) {
            if (error instanceof ObjectNotFoundError) {
              shouldDelete = true;
            }
          }
        }

        if (shouldDelete) {
          await storage.deleteDocument(doc.id);
          deletedDocuments.push(doc);
        }
      }

      res.json({
        deletedCount: deletedDocuments.length,
        deletedDocuments
      });
    } catch (error) {
      console.error("Error deleting orphaned documents:", error);
      res.status(500).json({
        message: "Failed to delete orphaned documents",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Object storage health check
  app.get('/api/object-storage/health', async (req, res) => {
    try {
      const objectStorageService = new ObjectStorageService();
      const health = {
        configured: {
          privateObjectDir: !!process.env.PRIVATE_OBJECT_DIR,
          publicSearchPaths: !!process.env.PUBLIC_OBJECT_SEARCH_PATHS,
        },
        values: {
          privateObjectDir: process.env.PRIVATE_OBJECT_DIR || 'Not set',
          publicSearchPaths: process.env.PUBLIC_OBJECT_SEARCH_PATHS || 'Not set',
        },
        status: 'ok'
      };

      if (!process.env.PRIVATE_OBJECT_DIR) {
        health.status = 'error';
      }

      res.json(health);
    } catch (error) {
      console.error("Object storage health check failed:", error);
      res.status(500).json({
        status: 'error',
        message: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Dashboard stats
  app.get('/api/dashboard/stats', async (req: any, res) => {
    try {
      // Don't filter by user for now, get all stats
      const stats = await storage.getNotificationStats();
      res.json(stats);
    } catch (error) {
      console.error("Error fetching stats:", error);
      res.status(500).json({ message: "Failed to fetch stats" });
    }
  });

  // Update expired notifications to completed status
  app.post('/api/notifications/update-expired', async (req, res) => {
    try {
      const result = await storage.updateExpiredNotifications();
      res.json({
        message: result.message,
        updatedCount: result.updated
      });
    } catch (error) {
      console.error("Error updating expired notifications:", error);
      res.status(500).json({ message: "Failed to update expired notifications" });
    }
  });

  // Fix AI notification statuses - set all AI-generated notifications to 'reviewing'
  app.post('/api/notifications/fix-ai-statuses', async (req, res) => {
    try {
      const allNotifications = await storage.getNotifications();
      const aiNotifications = allNotifications.filter((n: any) =>
        n.source && (n.source.includes('ai') || n.source.includes('email')) &&
        n.status !== 'reviewing'
      );

      const updatePromises = aiNotifications.map((n: any) =>
        storage.updateNotification(n.id, {
          status: 'reviewing',
          isApproved: false
        })
      );

      await Promise.all(updatePromises);

      res.json({
        message: `${aiNotifications.length} AI-gegenereerde meldingen bijgewerkt naar status 'beoordelen'`,
        updatedCount: aiNotifications.length,
        updatedNotifications: aiNotifications.map((n: any) => ({
          id: n.id,
          title: n.title,
          source: n.source,
          previousStatus: n.status,
          newStatus: 'reviewing'
        }))
      });
    } catch (error) {
      console.error("Error fixing AI notification statuses:", error);
      res.status(500).json({ message: "Failed to fix AI notification statuses" });
    }
  });

  // Notification CRUD
  app.get('/api/notifications', async (req: any, res) => {
    try {
      // Get all notifications for now, don't filter by user
      const notifications = await storage.getNotifications();
      res.json(notifications);
    } catch (error) {
      console.error("Error fetching notifications:", error);
      res.status(500).json({ message: "Failed to fetch notifications" });
    }
  });

  app.get('/api/notifications/:id', async (req, res) => {
    try {
      const notification = await storage.getNotificationById(req.params.id);
      if (!notification) {
        return res.status(404).json({ message: "Notification not found" });
      }
      res.json(notification);
    } catch (error) {
      console.error("Error fetching notification:", error);
      res.status(500).json({ message: "Failed to fetch notification" });
    }
  });

  app.post('/api/notifications', async (req: any, res) => {
    try {
      // Create a default user if not exists
      const defaultUserId = 'default-user';
      let user = await storage.getUser(defaultUserId);
      if (!user) {
        user = await storage.upsertUser({
          id: defaultUserId,
          firstName: 'Default',
          lastName: 'User',
          email: 'default@example.com',
        });
      }

      // Convert date strings to Date objects if they exist
      const processedData = { ...req.body };
      if (processedData.startDate && typeof processedData.startDate === 'string') {
        processedData.startDate = new Date(processedData.startDate);
      }
      if (processedData.endDate && typeof processedData.endDate === 'string') {
        processedData.endDate = new Date(processedData.endDate);
      }

      const validatedData = insertNotificationSchema.parse({
        ...processedData,
        createdById: defaultUserId,
      });

      const notification = await storage.createNotification(validatedData);
      res.status(201).json(notification);
    } catch (error) {
      console.error("Error creating notification:", error);
      res.status(500).json({ message: "Failed to create notification" });
    }
  });

  app.put('/api/notifications/:id', async (req, res) => {
    try {
      // Convert date strings to Date objects if they exist
      const processedData = { ...req.body };
      if (processedData.startDate && typeof processedData.startDate === 'string') {
        processedData.startDate = new Date(processedData.startDate);
      }
      if (processedData.endDate && typeof processedData.endDate === 'string') {
        processedData.endDate = new Date(processedData.endDate);
      }

      const validatedData = insertNotificationSchema.partial().parse(processedData);
      const notification = await storage.updateNotification(req.params.id, validatedData);
      res.json(notification);
    } catch (error) {
      console.error("Error updating notification:", error);
      res.status(500).json({ message: "Failed to update notification" });
    }
  });

  app.delete('/api/notifications/:id', async (req, res) => {
    try {
      await storage.deleteNotification(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting notification:", error);
      res.status(500).json({ message: "Failed to delete notification" });
    }
  });

  // AI preview text (returns processed data without saving)
  app.post('/api/ai/preview-text', async (req: any, res) => {
    try {
      const { text } = req.body;

      if (!text || text.trim().length === 0) {
        return res.status(400).json({ message: "Tekst is vereist" });
      }

      console.log("Previewing text with AI:", text.substring(0, 100) + "...");

      // Get custom prompts from settings
      const aiPrompts = await storage.getAiPrompts();
      const customPrompt = aiPrompts?.text;

      const processedData = await aiService.processText(text.trim(), customPrompt);

      // If AI determined this is not road work related, return error
      if (!processedData) {
        return res.json({
          success: false,
          message: "Deze tekst bevat geen informatie over wegwerkzaamheden en wordt daarom niet omgezet naar een melding.",
          skipped: true
        });
      }

      // Return the processed data for preview (without saving)
      res.json({
        success: true,
        data: processedData,
        originalText: text.trim()
      });
    } catch (error) {
      console.error("Error previewing text with AI:", error);
      res.status(500).json({ message: "Failed to preview text" });
    }
  });

  // Save AI processed notification
  app.post('/api/ai/save-notification', async (req: any, res) => {
    try {
      const { data } = req.body;

      if (!data) {
        return res.status(400).json({ message: "Notification data is vereist" });
      }

      // Create a default user if not exists
      const defaultUserId = 'default-user';
      let user = await storage.getUser(defaultUserId);
      if (!user) {
        user = await storage.upsertUser({
          id: defaultUserId,
          firstName: 'Default',
          lastName: 'User',
          email: 'default@example.com',
        });
      }

      // Convert date strings to Date objects if they exist
      const processedData = { ...data };
      if (processedData.startDate && typeof processedData.startDate === 'string') {
        processedData.startDate = new Date(processedData.startDate);
      }
      if (processedData.endDate && typeof processedData.endDate === 'string') {
        processedData.endDate = new Date(processedData.endDate);
      }

      // Create notification from processed data
      const notification = await storage.createNotification({
        ...processedData,
        createdById: defaultUserId,
        source: 'ai',
        status: 'reviewing', // AI generated notifications always need review
        isApproved: false,
        latitude: processedData.latitude?.toString() || null,
        longitude: processedData.longitude?.toString() || null,
      });

      res.json(notification);
    } catch (error) {
      console.error("Error saving AI notification:", error);
      res.status(500).json({ message: "Failed to save notification" });
    }
  });

  // AI text processing (saves to database)
  app.post('/api/ai/process-text', async (req: any, res) => {
    try {
      const { text } = req.body;

      if (!text || text.trim().length === 0) {
        return res.status(400).json({ message: "Tekst is vereist" });
      }

      console.log("Processing text with AI:", text.substring(0, 100) + "...");

      // Get custom prompts from settings
      const aiPrompts = await storage.getAiPrompts();
      const customPrompt = aiPrompts?.text;

      const processedData = await aiService.processText(text.trim(), customPrompt);

      // If AI determined this is not road work related, don't create notification
      if (!processedData) {
        return res.json({
          success: false,
          message: "Deze tekst bevat geen informatie over wegwerkzaamheden en wordt daarom niet omgezet naar een melding.",
          skipped: true
        });
      }

      // Create a default user if not exists
      const defaultUserId = 'default-user';
      let user = await storage.getUser(defaultUserId);
      if (!user) {
        user = await storage.upsertUser({
          id: defaultUserId,
          firstName: 'Default',
          lastName: 'User',
          email: 'default@example.com',
        });
      }

      // Create notification from processed data
      const notification = await storage.createNotification({
        ...processedData,
        createdById: defaultUserId,
        source: 'ai',
        status: 'reviewing', // AI generated notifications always need review
        isApproved: false,
        latitude: processedData.latitude?.toString() || null,
        longitude: processedData.longitude?.toString() || null,
      });

      res.json(notification);
    } catch (error) {
      console.error("Error processing text with AI:", error);
      res.status(500).json({ message: "Failed to process text" });
    }
  });

  // AI file processing
  app.post('/api/ai/process-file', upload.single('file'), async (req: any, res) => {
    console.log("File processing request received");
    try {
      if (!req.file) {
        console.log("No file received");
        return res.status(400).json({ message: "Bestand is vereist" });
      }

      console.log("File received:", {
        originalname: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
        path: req.file.path
      });

      // Create a default user if not exists
      const defaultUserId = 'default-user';
      let user = await storage.getUser(defaultUserId);
      if (!user) {
        user = await storage.upsertUser({
          id: defaultUserId,
          firstName: 'Default',
          lastName: 'User',
          email: 'default@example.com',
        });
      }

      // Extract text from the uploaded file
      console.log("Extracting text from file...");
      const extractedText = await aiService.extractTextFromFile(req.file.path, req.file.originalname);
      console.log("Text extracted, length:", extractedText.length);

      // Get custom prompts from settings
      const aiPrompts = await storage.getAiPrompts();
      const customPrompt = aiPrompts?.file;

      // Process the extracted text with AI
      console.log("Processing extracted text with AI...");
      const processedData = await aiService.processEmailText(extractedText, customPrompt);

      if (!processedData) {
        console.log("Insufficient text extracted");
        // Clean up uploaded file
        await fs.unlink(req.file.path).catch(() => {});
        return res.status(400).json({ message: "Kon geen bruikbare tekst uit het bestand halen. Controleer of het bestand tekst bevat en niet beschadigd is." });
      }

      // If AI determined this is not road work related, don't create notification
      if (!processedData) {
        // Clean up uploaded file
        await fs.unlink(req.file.path).catch(() => {});
        return res.json({
          success: false,
          message: "Dit bestand bevat geen informatie over wegwerkzaamheden en wordt daarom niet omgezet naar een melding.",
          skipped: true,
          extractedText: extractedText.substring(0, 500) + (extractedText.length > 500 ? '...' : ''),
        });
      }

      // Create notification from processed data
      const notification = await storage.createNotification({
        ...processedData,
        createdById: defaultUserId,
        source: 'ai-file',
        status: 'reviewing', // AI generated notifications always need review
        isApproved: false,
        latitude: processedData.latitude?.toString() || null,
        longitude: processedData.longitude?.toString() || null,
      });
      console.log("Notification created:", notification.id);

      // Store the original file as a document for this notification
      console.log("Uploading original file to storage...");
      const objectStorageService = new ObjectStorageService();
      const uploadedDocument = await objectStorageService.uploadBuffer({
        buffer: await fs.readFile(req.file.path),
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
        userId: defaultUserId,
      });
      console.log("File uploaded to object storage");

      // Create document record
      await storage.createDocument({
        name: req.file.originalname,
        originalName: req.file.originalname,
        objectPath: uploadedDocument.objectPath,
        size: req.file.size.toString(),
        notificationId: notification.id,
        uploadedById: defaultUserId,
      });
      console.log("Document record created");

      // Clean up temporary file
      await fs.unlink(req.file.path).catch(() => {});
      console.log("Temporary file cleaned up");

      res.json({
        notification,
        extractedText: extractedText.substring(0, 500) + (extractedText.length > 500 ? '...' : ''),
        documentUploaded: true,
        success: true
      });
    } catch (error) {
      console.error("Detailed error processing file with AI:", {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        file: req.file ? {
          originalname: req.file.originalname,
          mimetype: req.file.mimetype,
          size: req.file.size
        } : null
      });

      // Clean up temporary file on error
      if (req.file?.path) {
        await fs.unlink(req.file.path).catch(() => {});
      }

      res.status(500).json({
        message: "Fout bij verwerken van het bestand: " + (error instanceof Error ? error.message : String(error)),
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Communication message generation
  app.post('/api/notifications/:id/generate-message', async (req, res) => {
    try {
      const notification = await storage.getNotificationById(req.params.id);
      if (!notification) {
        return res.status(404).json({ message: "Notification not found" });
      }

      const documents = await storage.getDocumentsByNotificationId(req.params.id);
      // Generate a simple message based on notification data
      const message = `Melding: ${notification.title}\nLocatie: ${notification.location || 'Niet opgegeven'}\nPeriode: ${notification.startDate?.toLocaleDateString()} - ${notification.endDate?.toLocaleDateString()}\nBeschrijving: ${notification.description}`;

      const savedMessage = await storage.createCommunicationMessage({
        notificationId: req.params.id,
        message,
        messageType: req.body.type || 'whatsapp',
      });

      res.json(savedMessage);
    } catch (error) {
      console.error("Error generating communication message:", error);
      res.status(500).json({ message: "Failed to generate message" });
    }
  });

  // Generate WhatsApp message with template
  app.post('/api/notifications/:id/generate-whatsapp', async (req, res) => {
    try {
      const notification = await storage.getNotificationById(req.params.id);
      if (!notification) {
        return res.status(404).json({ message: "Notification not found" });
      }

      const documents = await storage.getDocumentsByNotificationId(req.params.id);

      // Handle dates safely - they might be strings from database
      let startDate: Date;
      let endDate: Date;

      try {
        startDate = notification.startDate ? new Date(notification.startDate) : new Date();
        endDate = notification.endDate ? new Date(notification.endDate) : new Date();
      } catch (error) {
        console.error("Error parsing dates:", error);
        startDate = new Date();
        endDate = new Date();
      }

      const formatDateTime = (date: Date) => {
        if (!date || isNaN(date.getTime())) {
          return '[datum/tijd]';
        }
        return date.toLocaleString('nl-NL', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        });
      };

      const formatDate = (date: Date) => {
        if (!date || isNaN(date.getTime())) {
          return '[datum]';
        }
        return date.toLocaleDateString('nl-NL', {
          day: '2-digit',
          month: 'long',
          year: 'numeric'
        });
      };

      const formatTime = (date: Date) => {
        if (!date || isNaN(date.getTime())) {
          return '[tijd]';
        }
        return date.toLocaleTimeString('nl-NL', {
          hour: '2-digit',
          minute: '2-digit'
        });
      };

      // Generate document links with proper formatting
      let documentSection = '';
      if (documents && documents.length > 0) {
        documentSection = '\n\nDocumenten:\n';
        documents.forEach((doc: any) => {
          const documentUrl = `${req.protocol}://${req.get('host')}/d/${doc.id}`;
          documentSection += `• ${doc.originalName || doc.name} → ${documentUrl}\n`;
        });
      }

      // Get notification data with safe fallbacks
      const location = notification.location || '[locatie niet opgegeven]';
      const workType = notification.workType || 'werkzaamheden';
      const alternativeRoute = notification.alternativeRoute || '[alternatieve route/omleiding]';
      const specialNotes = notification.specialNotes || '[bijvoorbeeld: éénrichtingsafsluiting, alleen voor fietsers toegankelijk, hinder voor OV, etc.]';
      const emergencyAccess = notification.emergencyServicesAccess || 'De Nood- en hulpdiensten kunnen onder OGS gebruik [wel/niet] blijven maken van de normale route.';

      // Generate WhatsApp message using template with actual data
      const whatsappMessage = `*Werkzaamheden ${location} ${formatDate(startDate)} ${formatTime(startDate)}*

Van ${formatDateTime(startDate)} tot ${formatDateTime(endDate)} vinden er ${workType} plaats aan ${location}.
Hierdoor is de weg richting [bestemming] afgesloten. Het verkeer kan via ${alternativeRoute} zijn weg vervolgen.

Bijzonderheden: ${specialNotes}${documentSection}

_Specifiek voor hulpdiensten: ${emergencyAccess}_`;

      // Create WhatsApp URL
      const encodedMessage = encodeURIComponent(whatsappMessage);
      const whatsappUrl = `https://wa.me/?text=${encodedMessage}`;

      res.json({
        message: whatsappMessage,
        whatsappUrl: whatsappUrl,
        success: true
      });
    } catch (error) {
      console.error("Error generating WhatsApp message:", error);
      res.status(500).json({ message: "Failed to generate WhatsApp message" });
    }
  });

  // Document management
  app.post("/api/objects/upload", async (req, res) => {
    const objectStorageService = new ObjectStorageService();
    const uploadURL = await objectStorageService.getObjectEntityUploadURL();
    res.json({ uploadURL });
  });

  app.post('/api/documents', async (req: any, res) => {
    try {
      // Create a default user if not exists
      const defaultUserId = 'default-user';
      let user = await storage.getUser(defaultUserId);
      if (!user) {
        user = await storage.upsertUser({
          id: defaultUserId,
          firstName: 'Default',
          lastName: 'User',
          email: 'default@example.com',
        });
      }

      // Set ACL policy for the uploaded document and get objectPath
      let objectPath = '';
      console.log('Document creation request body:', JSON.stringify(req.body, null, 2));

      if (req.body.objectUrl) {
        console.log('Processing objectUrl:', req.body.objectUrl);
        const objectStorageService = new ObjectStorageService();
        objectPath = await objectStorageService.trySetObjectEntityAclPolicy(
          req.body.objectUrl,
          {
            owner: defaultUserId,
            visibility: "private", // Documents are private by default
          }
        );
        console.log('Resulting objectPath:', objectPath);
      } else {
        console.log('No objectUrl provided in request body');
      }

      const validatedData = insertDocumentSchema.parse({
        ...req.body,
        uploadedById: defaultUserId,
        objectPath: objectPath, // Use the converted objectPath instead of objectUrl
      });

      const document = await storage.createDocument(validatedData);
      res.status(201).json(document);
    } catch (error) {
      console.error("Error creating document:", error);
      res.status(500).json({ message: "Failed to create document" });
    }
  });

  app.get('/api/notifications/:id/documents', async (req, res) => {
    try {
      const documents = await storage.getDocumentsByNotificationId(req.params.id);
      res.json(documents);
    } catch (error) {
      console.error("Error fetching documents:", error);
      res.status(500).json({ message: "Failed to fetch documents" });
    }
  });

  app.delete('/api/documents/:id', async (req, res) => {
    try {
      const document = await storage.getDocumentById(req.params.id);
      if (!document) {
        return res.status(404).json({ message: "Document not found" });
      }

      // Optionally delete from object storage as well
      if (document.objectPath) {
        try {
          const objectStorageService = new ObjectStorageService();
          const objectFile = await objectStorageService.getObjectEntityFile(document.objectPath);
          await objectFile.delete();
        } catch (error) {
          console.warn("Could not delete file from object storage:", error);
          // Continue with database deletion even if object storage deletion fails
        }
      }

      // Delete from database
      await storage.deleteDocument(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting document:", error);
      res.status(500).json({ message: "Failed to delete document" });
    }
  });

  // Marker routes
  app.post('/api/markers', async (req: any, res) => {
    try {
      const { insertMarkerSchema } = await import("@shared/schema");
      
      // Create a default user if not exists
      const defaultUserId = 'default-user';
      let user = await storage.getUser(defaultUserId);
      if (!user) {
        user = await storage.upsertUser({
          id: defaultUserId,
          firstName: 'Default',
          lastName: 'User',
          email: 'default@example.com',
        });
      }

      const validatedData = insertMarkerSchema.parse({
        ...req.body,
        createdById: defaultUserId,
      });

      const marker = await storage.createMarker(validatedData);
      res.status(201).json(marker);
    } catch (error) {
      console.error("Error creating marker:", error);
      res.status(500).json({ message: "Failed to create marker" });
    }
  });

  app.get('/api/notifications/:id/markers', async (req, res) => {
    try {
      const markers = await storage.getMarkersByNotificationId(req.params.id);
      res.json(markers);
    } catch (error) {
      console.error("Error fetching markers:", error);
      res.status(500).json({ message: "Failed to fetch markers" });
    }
  });

  app.put('/api/markers/:id', async (req: any, res) => {
    try {
      const marker = await storage.updateMarker(req.params.id, req.body);
      res.json(marker);
    } catch (error) {
      console.error("Error updating marker:", error);
      res.status(500).json({ message: "Failed to update marker" });
    }
  });

  app.delete('/api/markers/:id', async (req, res) => {
    try {
      await storage.deleteMarker(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting marker:", error);
      res.status(500).json({ message: "Failed to delete marker" });
    }
  });

  // Short document download route
  app.get("/d/:documentId", async (req, res) => {
    try {
      const document = await storage.getDocumentById(req.params.documentId);
      if (!document) {
        return res.status(404).json({ message: "Document not found" });
      }

      // Check object storage environment setup
      if (!process.env.PRIVATE_OBJECT_DIR) {
        console.error("PRIVATE_OBJECT_DIR environment variable not set");
        return res.status(500).json({ message: "Object storage not configured - missing PRIVATE_OBJECT_DIR" });
      }

      const objectStorageService = new ObjectStorageService();

      // Check if objectPath exists and is valid
      if (!document.objectPath) {
        console.error(`Document ${req.params.documentId} has no objectPath`, {
          documentId: document.id,
          name: document.name,
          originalName: document.originalName,
          uploadedAt: document.createdAt
        });
        return res.status(404).json({ message: "Document file not found - no file path" });
      }

      // Log diagnostic information
      console.log(`Attempting to download document:`, {
        documentId: document.id,
        objectPath: document.objectPath,
        privateObjectDir: process.env.PRIVATE_OBJECT_DIR,
        publicSearchPaths: process.env.PUBLIC_OBJECT_SEARCH_PATHS
      });

      const objectFile = await objectStorageService.getObjectEntityFile(document.objectPath);

      // Get file metadata to set proper content type
      const [metadata] = await objectFile.getMetadata();
      const fileName = document.originalName || document.name;
      const isInlineViewable = fileName.toLowerCase().endsWith('.pdf') || 
                              fileName.toLowerCase().endsWith('.jpg') || 
                              fileName.toLowerCase().endsWith('.jpeg') || 
                              fileName.toLowerCase().endsWith('.png') || 
                              fileName.toLowerCase().endsWith('.gif') || 
                              fileName.toLowerCase().endsWith('.webp');

      // Set appropriate headers based on file type
      if (isInlineViewable) {
        res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
        res.setHeader('Content-Type', metadata.contentType || getMimeType(fileName));
      } else {
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.setHeader('Content-Type', metadata.contentType || 'application/octet-stream');
      }

      // Add cache headers for better performance
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('ETag', metadata.etag || `"${document.id}"`);

      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error downloading document:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.status(404).json({
          message: "Document file not found in storage",
          details: "The file exists in the database but not in object storage. Check bucket configuration.",
          troubleshooting: "Verify PRIVATE_OBJECT_DIR environment variable and bucket setup"
        });
      }
      if (error instanceof Error && error.message.includes("PRIVATE_OBJECT_DIR not set")) {
        return res.status(500).json({
          message: "Object storage not configured",
          details: "Create a bucket in Object Storage tool and set PRIVATE_OBJECT_DIR environment variable"
        });
      }
      return res.status(500).json({ message: "Failed to download document" });
    }
  });

  // Helper function to get MIME type based on file extension
  function getMimeType(filename: string): string {
    const ext = filename.toLowerCase().split('.').pop();
    const mimeTypes: Record<string, string> = {
      'pdf': 'application/pdf',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'webp': 'image/webp',
      'doc': 'application/msword',
      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'xls': 'application/vnd.ms-excel',
      'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'txt': 'text/plain',
      'zip': 'application/zip',
      'rar': 'application/x-rar-compressed'
    };
    return mimeTypes[ext || ''] || 'application/octet-stream';
  }

  // Short URL redirect route
  app.get("/s/:shortCode", async (req, res) => {
    try {
      const documentId = await UrlShortenerService.getDocumentIdFromShortCode(req.params.shortCode);
      if (!documentId) {
        return res.status(404).json({ message: "Short URL not found" });
      }

      const document = await storage.getDocumentById(documentId);
      if (!document) {
        return res.status(404).json({ message: "Document not found" });
      }

      // Check if objectPath exists and is valid
      if (!document.objectPath) {
        console.error(`Document ${documentId} has no objectPath`);
        return res.status(404).json({ message: "Document file not found - no file path" });
      }

      const objectStorageService = new ObjectStorageService();
      const objectFile = await objectStorageService.getObjectEntityFile(document.objectPath);

      // Set proper headers for download
      res.setHeader('Content-Disposition', `attachment; filename="${document.originalName}"`);
      res.setHeader('Content-Type', 'application/octet-stream');

      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error downloading document via short URL:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.status(404).json({ message: "Document file not found in storage" });
      }
      return res.status(500).json({ message: "Failed to download document" });
    }
  });

  // Serve protected documents
  app.get("/objects/:objectPath(*)", async (req: any, res) => {
    const objectStorageService = new ObjectStorageService();
    try {
      const objectFile = await objectStorageService.getObjectEntityFile(req.path);
      // For now, allow access to all documents since we don't have user authentication
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error accessing object:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });

  // iPhone JSON Feed
  app.get('/api/feeds/iphone', async (req, res) => {
    try {
      const notifications = await storage.getActiveNotifications();

      const feedData = {
        version: "1.0",
        title: "Wegbeheer Meldingen",
        description: "Actuele wegwerkzaamheden en verkeersmeldingen",
        updated: new Date().toISOString(),
        items: await Promise.all(notifications.map(async (notification: any) => {
          const documents = await storage.getDocumentsByNotificationId(notification.id);

          // Get downloadUrl from first document if available
          let downloadUrl = null;
          if (documents.length > 0) {
            const firstDoc = documents[0];
            let shortCode;
            try {
              shortCode = await UrlShortenerService.createShortUrl(firstDoc.id);
            } catch (error) {
              console.warn(`Failed to create short URL for document ${firstDoc.id}:`, error);
              shortCode = null;
            }
            downloadUrl = shortCode
              ? `${req.protocol}://${req.get('host')}/s/${shortCode}`
              : `${req.protocol}://${req.get('host')}/d/${firstDoc.id}`;
          }

          return {
            id: notification.id,
            title: notification.title,
            description: notification.description,
            location: notification.location,
            startDate: notification.startDate,
            endDate: notification.endDate,
            workType: notification.workType,
            status: notification.status,
            alternativeRoute: notification.alternativeRoute,
            specialNotes: notification.specialNotes,
            emergencyServicesAccess: notification.emergencyServicesAccess,
            downloadUrl: `${req.protocol}://${req.get('host')}/public/notification/${notification.id}`,
            documentUrl: downloadUrl,
            coordinates: notification.latitude && notification.longitude ? {
              lat: parseFloat(notification.latitude),
              lng: parseFloat(notification.longitude)
            } : null,
            documents: documents.map((doc: any) => ({
              id: doc.id,
              name: doc.name,
              originalName: doc.originalName,
              size: doc.size
            })),
            source: notification.source || 'manual',
            createdAt: notification.createdAt,
            updatedAt: notification.updatedAt
          };
        }))
      };

      res.setHeader('Content-Type', 'application/json');
      res.json(feedData);
    } catch (error) {
      console.error("Error generating iPhone feed:", error);
      res.status(500).json({
        error: "Failed to generate iPhone feed",
        version: "1.0",
        title: "Wegbeheer Meldingen",
        items: []
      });
    }
  });

  // iPhone JSON Feed - Today's notifications only
  app.get('/api/feeds/iphone/today', async (req, res) => {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      const notifications = await storage.getNotifications();

      const todayNotifications = notifications.filter((notification: any) => {
        const startDate = new Date(notification.startDate);
        startDate.setHours(0, 0, 0, 0); // Normalize start date to compare only the date part

        console.log('Checking notification:', {
          id: notification.id,
          title: notification.title,
          startDate: notification.startDate,
          normalizedStartDate: startDate,
          today: today,
          status: notification.status,
          isToday: startDate.getTime() === today.getTime(),
          isActive: notification.status === 'active'
        });

        return startDate.getTime() === today.getTime() && notification.status === 'active';
      });

      const feedData = {
        version: "1.0",
        title: "Wegbeheer Meldingen - Vandaag",
        description: "Wegwerkzaamheden die vandaag beginnen",
        updated: new Date().toISOString(),
        items: await Promise.all(todayNotifications.map(async (notification: any) => {
          const documents = await storage.getDocumentsByNotificationId(notification.id);

          // Get downloadUrl from first document if available
          let downloadUrl = null;
          if (documents.length > 0) {
            const firstDoc = documents[0];
            let shortCode;
            try {
              shortCode = await UrlShortenerService.createShortUrl(firstDoc.id);
            } catch (error) {
              console.warn(`Failed to create short URL for document ${firstDoc.id}:`, error);
              shortCode = null;
            }
            downloadUrl = shortCode
              ? `${req.protocol}://${req.get('host')}/s/${shortCode}`
              : `${req.protocol}://${req.get('host')}/d/${firstDoc.id}`;
          }

          return {
            id: notification.id,
            title: notification.title,
            description: notification.description,
            location: notification.location,
            startDate: notification.startDate,
            endDate: notification.endDate,
            workType: notification.workType,
            status: notification.status,
            alternativeRoute: notification.alternativeRoute,
            specialNotes: notification.specialNotes,
            emergencyServicesAccess: notification.emergencyServicesAccess,
            downloadUrl: `${req.protocol}://${req.get('host')}/public/notification/${notification.id}`,
            documentUrl: downloadUrl,
            coordinates: notification.latitude && notification.longitude ? {
              lat: parseFloat(notification.latitude),
              lng: parseFloat(notification.longitude)
            } : null,
            documents: documents.map((doc: any) => ({
              id: doc.id,
              name: doc.name,
              originalName: doc.originalName,
              size: doc.size
            })),
            source: notification.source || 'manual',
            createdAt: notification.createdAt,
            updatedAt: notification.updatedAt
          };
        }))
      };

      res.setHeader('Content-Type', 'application/json');
      res.json(feedData);
    } catch (error) {
      console.error("Error generating today's iPhone feed:", error);
      res.status(500).json({
        error: "Failed to generate today's iPhone feed",
        version: "1.0",
        title: "Wegbeheer Meldingen - Vandaag",
        items: []
      });
    }
  });

  // iPhone JSON Feed - Tomorrow's notifications only
  app.get('/api/feeds/iphone/tomorrow', async (req, res) => {
    try {
      const notifications = await storage.getActiveNotifications();

      // Filter notifications that start tomorrow
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(0, 0, 0, 0);
      const dayAfterTomorrow = new Date(tomorrow);
      dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 1);

      const tomorrowNotifications = notifications.filter((notification: any) => {
        const startDate = new Date(notification.startDate);
        return startDate >= tomorrow && startDate < dayAfterTomorrow;
      });

      const feedData = {
        version: "1.0",
        title: "Wegbeheer Meldingen - Morgen",
        description: "Wegwerkzaamheden die morgen beginnen",
        updated: new Date().toISOString(),
        items: await Promise.all(tomorrowNotifications.map(async (notification: any) => {
          const documents = await storage.getDocumentsByNotificationId(notification.id);

          // Get downloadUrl from first document if available
          let downloadUrl = null;
          if (documents.length > 0) {
            const firstDoc = documents[0];
            let shortCode;
            try {
              shortCode = await UrlShortenerService.createShortUrl(firstDoc.id);
            } catch (error) {
              console.warn(`Failed to create short URL for document ${firstDoc.id}:`, error);
              shortCode = null;
            }
            downloadUrl = shortCode
              ? `${req.protocol}://${req.get('host')}/s/${shortCode}`
              : `${req.protocol}://${req.get('host')}/d/${firstDoc.id}`;
          }

          return {
            id: notification.id,
            title: notification.title,
            description: notification.description,
            location: notification.location,
            startDate: notification.startDate,
            endDate: notification.endDate,
            workType: notification.workType,
            status: notification.status,
            alternativeRoute: notification.alternativeRoute,
            specialNotes: notification.specialNotes,
            emergencyServicesAccess: notification.emergencyServicesAccess,
            downloadUrl: `${req.protocol}://${req.get('host')}/public/notification/${notification.id}`,
            documentUrl: downloadUrl,
            coordinates: notification.latitude && notification.longitude ? {
              lat: parseFloat(notification.latitude),
              lng: parseFloat(notification.longitude)
            } : null,
            documents: documents.map((doc: any) => ({
              id: doc.id,
              name: doc.name,
              originalName: doc.originalName,
              size: doc.size
            })),
            source: notification.source || 'manual',
            createdAt: notification.createdAt,
            updatedAt: notification.updatedAt
          };
        }))
      };

      res.setHeader('Content-Type', 'application/json');
      res.json(feedData);
    } catch (error) {
      console.error("Error generating tomorrow's iPhone feed:", error);
      res.status(500).json({
        error: "Failed to generate tomorrow's iPhone feed",
        version: "1.0",
        title: "Wegbeheer Meldingen - Morgen",
        items: []
      });
    }
  });

  // NDW import management
  app.post('/api/ndw/import', isAuthenticated, async (req, res) => {
    try {
      const data = await ndwService.fetchLatestData();
      const imports = await ndwService.processImportData(data);

      // Save imports to database
      const savedImports = await Promise.all(
        imports.map(importData => storage.createNdwImport(importData))
      );

      res.json(savedImports);
    } catch (error) {
      console.error("Error importing NDW data:", error);
      res.status(500).json({ message: "Failed to import NDW data" });
    }
  });

  app.get('/api/ndw/pending', isAuthenticated, async (req, res) => {
    try {
      const pendingImports = await storage.getPendingNdwImports();
      res.json(pendingImports);
    } catch (error) {
      console.error("Error fetching pending imports:", error);
      res.status(500).json({ message: "Failed to fetch pending imports" });
    }
  });

  app.post('/api/ndw/:id/approve', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { notificationData } = req.body;

      // Create notification from NDW data
      const notification = await storage.createNotification({
        ...notificationData,
        createdById: userId,
        source: 'ndw',
      });

      // Approve the import
      const approvedImport = await storage.approveNdwImport(
        req.params.id,
        userId,
        notification.id
      );

      res.json({ import: approvedImport, notification });
    } catch (error) {
      console.error("Error approving NDW import:", error);
      res.status(500).json({ message: "Failed to approve import" });
    }
  });

  app.post('/api/ndw/:id/reject', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const rejectedImport = await storage.rejectNdwImport(req.params.id, userId);
      res.json(rejectedImport);
    } catch (error) {
      console.error("Error rejecting NDW import:", error);
      res.status(500).json({ message: "Failed to reject import" });
    }
  });

  // PDF export
  app.get('/api/notifications/:id/pdf', isAuthenticated, async (req, res) => {
    try {
      const notification = await storage.getNotificationById(req.params.id);
      if (!notification) {
        return res.status(404).json({ message: "Notification not found" });
      }

      const documents = await storage.getDocumentsByNotificationId(req.params.id);
      const pdfBuffer = await pdfService.generateNotificationPDF(notification, documents);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="melding-${notification.id}.pdf"`);
      res.send(pdfBuffer);
    } catch (error) {
      console.error("Error generating PDF:", error);
      res.status(500).json({ message: "Failed to generate PDF" });
    }
  });

  // Email processing endpoint - accepts email content via webhook
  app.post('/api/email/process', async (req, res) => {
    try {
      const { text, subject, from, html } = req.body;

      if (!text && !html) {
        return res.status(400).json({ message: "Email tekst of HTML is vereist" });
      }

      // Use text content, fallback to HTML if no text
      const emailContent = text || html;

      // Create a default user if not exists
      const defaultUserId = 'default-user';
      let user = await storage.getUser(defaultUserId);
      if (!user) {
        user = await storage.upsertUser({
          id: defaultUserId,
          firstName: 'Default',
          lastName: 'User',
          email: 'default@example.com',
        });
      }

      // Process email content with AI
      const processedData = await aiService.processEmailText(emailContent);

      // If AI determined this is not road work related, don't create notification
      if (!processedData) {
        return res.json({
          success: false,
          message: "Deze email bevat geen informatie over wegwerkzaamheden met wegafsluitingen en wordt daarom niet omgezet naar een melding.",
          skipped: true
        });
      }

      // Add email metadata
      const notification = await storage.createNotification({
        ...processedData,
        createdById: defaultUserId,
        source: 'email',
        status: 'reviewing',
        isApproved: false,
        // Add subject to special notes if available
        specialNotes: subject ? `Email onderwerp: ${subject}\n\n${processedData.specialNotes || ''}` : processedData.specialNotes,
      });

      res.json({
        success: true,
        notification,
        message: "Email succesvol verwerkt en melding aangemaakt"
      });
    } catch (error) {
      console.error("Error processing email:", error);
      res.status(500).json({
        success: false,
        message: "Fout bij verwerken van email: " + (error instanceof Error ? error.message : String(error))
      });
    }
  });

  // Simple email text processing - for direct email forwarding
  app.post('/api/email/simple', async (req, res) => {
    try {
      const { body: emailText } = req.body;

      if (!emailText || emailText.trim().length < 10) {
        return res.status(400).json({
          message: "Email tekst is te kort (minimaal 10 karakters)"
        });
      }

      // Create a default user if not exists
      const defaultUserId = 'default-user';
      let user = await storage.getUser(defaultUserId);
      if (!user) {
        user = await storage.upsertUser({
          id: defaultUserId,
          firstName: 'Default',
          lastName: 'User',
          email: 'default@example.com',
        });
      }

      // Process the email text with AI
      const processedData = await aiService.processEmailText(emailText);

      // If AI determined this is not road work related, don't create notification
      if (!processedData) {
        return res.json({
          success: false,
          message: "Deze email bevat geen informatie over wegwerkzaamheden en wordt daarom niet omgezet naar een melding.",
          skipped: true
        });
      }

      // Create notification from processed data
      const notification = await storage.createNotification({
        ...processedData,
        createdById: defaultUserId,
        source: 'email-simple',
        status: 'reviewing', // AI email notifications always need review
        isApproved: false,
      });

      res.json({
        success: true,
        notification,
        message: "Email succesvol verwerkt en melding aangemaakt"
      });
    } catch (error) {
      console.error("Error processing simple email:", error);
      res.status(500).json({
        success: false,
        message: "Fout bij verwerken van email: " + (error instanceof Error ? error.message : String(error))
      });
    }
  });

  // JSON feeds for external consumption
  app.get('/api/feed/json', async (req, res) => {
    try {
      const notifications = await storage.getNotifications();
      const feed = {
        title: "Wegbeheer Meldingen",
        description: "Actuele wegwerkzaamheden en meldingen",
        lastUpdated: new Date().toISOString(),
        items: await Promise.all(notifications.map(async notification => {
          const documents = await storage.getDocumentsByNotificationId(notification.id);

          // Get downloadUrl from first document if available
          let downloadUrl = null;
          if (documents.length > 0) {
            const firstDoc = documents[0];
            let shortCode;
            try {
              shortCode = await UrlShortenerService.createShortUrl(firstDoc.id);
            } catch (error) {
              console.warn(`Failed to create short URL for document ${firstDoc.id}:`, error);
              shortCode = null;
            }
            downloadUrl = shortCode
              ? `${req.protocol}://${req.get('host')}/s/${shortCode}`
              : `${req.protocol}://${req.get('host')}/d/${firstDoc.id}`;
          }

          return {
            id: notification.id,
            title: notification.title,
            description: notification.description,
            location: notification.location,
            startDate: notification.startDate,
            endDate: notification.endDate,
            workType: notification.workType,
            status: notification.status,
            alternativeRoute: notification.alternativeRoute,
            downloadUrl: downloadUrl,
            coordinates: notification.latitude && notification.longitude ? {
              lat: parseFloat(notification.latitude),
              lng: parseFloat(notification.longitude)
            } : null,
            documents: documents.map((doc: any) => ({
              id: doc.id,
              name: doc.name,
              originalName: doc.originalName,
              size: doc.size
            })),
          };
        })),
      };

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.json(feed);
    } catch (error) {
      console.error("Error generating JSON feed:", error);
      res.status(500).json({ message: "Failed to generate feed" });
    }
  });

  // Yodeck display feed
  app.get('/api/feed/yodeck', async (req, res) => {
    try {
      const notifications = await storage.getNotifications();
      const activeNotifications = notifications
        .filter(n => n.status === 'active')
        .slice(0, 10); // Limit for display

      const yodeckData = {
        title: "Actuele Wegwerkzaamheden",
        updated: new Date().toLocaleString('nl-NL'),
        notifications: activeNotifications.map(notification => ({
          title: notification.title,
          location: notification.location,
          period: `${new Date(notification.startDate).toLocaleDateString('nl-NL')} - ${new Date(notification.endDate).toLocaleDateString('nl-NL')}`,
          workType: notification.workType,
          alternativeRoute: notification.alternativeRoute,
          status: notification.status,
        })),
      };

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.json(yodeckData);
    } catch (error) {
      console.error("Error generating Yodeck feed:", error);
      res.status(500).json({ message: "Failed to generate Yodeck feed" });
    }
  });

  // Map data JSON sharing endpoint
  app.get('/api/feed/map', async (req, res) => {
    try {
      const notifications = await storage.getNotifications();

      // Filter notifications with coordinates
      const geoNotifications = notifications.filter(n => 
        n.latitude && n.longitude && 
        !isNaN(parseFloat(n.latitude)) && 
        !isNaN(parseFloat(n.longitude))
      );

      const mapData = {
        version: "1.0",
        title: "Wegbeheer Kaartgegevens",
        description: "Geografische locaties van wegwerkzaamheden",
        updated: new Date().toISOString(),
        center: {
          lat: 52.2213,
          lng: 5.1756,
          zoom: 11
        },
        bounds: {
          north: Math.max(...geoNotifications.map(n => parseFloat(n.latitude!))),
          south: Math.min(...geoNotifications.map(n => parseFloat(n.latitude!))),
          east: Math.max(...geoNotifications.map(n => parseFloat(n.longitude!))),
          west: Math.min(...geoNotifications.map(n => parseFloat(n.longitude!)))
        },
        markers: await Promise.all(geoNotifications.map(async (notification: any) => {
          const documents = await storage.getDocumentsByNotificationId(notification.id);

          // Get downloadUrl from first document if available
          let downloadUrl = null;
          if (documents.length > 0) {
            const firstDoc = documents[0];
            let shortCode;
            try {
              shortCode = await UrlShortenerService.createShortUrl(firstDoc.id);
            } catch (error) {
              console.warn(`Failed to create short URL for document ${firstDoc.id}:`, error);
              shortCode = null;
            }
            downloadUrl = shortCode
              ? `${req.protocol}://${req.get('host')}/s/${shortCode}`
              : `${req.protocol}://${req.get('host')}/d/${firstDoc.id}`;
          }

          return {
            id: notification.id,
            title: notification.title,
            description: notification.description,
            location: notification.location,
            coordinates: {
              lat: parseFloat(notification.latitude),
              lng: parseFloat(notification.longitude)
            },
            startDate: notification.startDate,
            endDate: notification.endDate,
            workType: notification.workType,
            status: notification.status,
            alternativeRoute: notification.alternativeRoute,
            specialNotes: notification.specialNotes,
            emergencyServicesAccess: notification.emergencyServicesAccess,
            downloadUrl: `${req.protocol}://${req.get('host')}/public/notification/${notification.id}`,
            documentUrl: downloadUrl,
            markerColor: notification.status === 'active' ? '#ef4444' : 
                        notification.status === 'planned' ? '#3b82f6' : 
                        notification.status === 'reviewing' ? '#f59e0b' : '#6b7280',
            markerIcon: '🚧',
            popup: {
              title: notification.title,
              content: `
                <strong>Locatie:</strong> ${notification.location}<br>
                <strong>Type:</strong> ${notification.workType}<br>
                <strong>Status:</strong> ${notification.status}<br>
                <strong>Periode:</strong> ${new Date(notification.startDate).toLocaleDateString('nl-NL')} - ${new Date(notification.endDate).toLocaleDateString('nl-NL')}<br>
                ${notification.alternativeRoute ? `<strong>Omleiding:</strong> ${notification.alternativeRoute}<br>` : ''}
                ${downloadUrl ? `<strong>Document:</strong> <a href="${downloadUrl}" target="_blank">Download</a>` : ''}
              `
            },
            documents: documents.map((doc: any) => ({
              id: doc.id,
              name: doc.name,
              originalName: doc.originalName,
              size: doc.size,
              url: `${req.protocol}://${req.get('host')}/d/${doc.id}`
            })),
            source: notification.source || 'manual',
            createdAt: notification.createdAt,
            updatedAt: notification.updatedAt
          };
        })),
        statistics: {
          totalMarkers: geoNotifications.length,
          byStatus: {
            active: geoNotifications.filter(n => n.status === 'active').length,
            planned: geoNotifications.filter(n => n.status === 'planned').length,
            completed: geoNotifications.filter(n => n.status === 'completed').length,
            reviewing: geoNotifications.filter(n => n.status === 'reviewing').length,
            cancelled: geoNotifications.filter(n => n.status === 'cancelled').length
          },
          byWorkType: geoNotifications.reduce((acc: any, n) => {
            acc[n.workType] = (acc[n.workType] || 0) + 1;
            return acc;
          }, {})
        }
      };

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Content-Type', 'application/json');
      res.json(mapData);
    } catch (error) {
      console.error("Error generating map JSON feed:", error);
      res.status(500).json({ 
        error: "Failed to generate map data",
        version: "1.0",
        title: "Wegbeheer Kaartgegevens",
        markers: []
      });
    }
  });

  // Email sending endpoint
  app.post('/api/email/send', async (req, res) => {
    try {
      const { to, subject, text, html } = req.body;

      if (!to || !subject || (!text && !html)) {
        return res.status(400).json({ message: 'To, subject, en text/html zijn vereist' });
      }

      const result = await emailService.sendEmail({
        to,
        subject,
        text,
        html,
      });

      res.json({ success: true, messageId: result.messageId });
    } catch (error) {
      console.error("Error sending email:", error);
      res.status(500).json({
        success: false,
        message: "Fout bij versturen email: " + (error instanceof Error ? error.message : String(error))
      });
    }
  });

  // Email webhook endpoint - for receiving emails from external services
  app.post('/api/email/webhook', async (req, res) => {
    try {
      const { from, subject, text, html, attachments } = req.body;

      if (!from || (!text && !html)) {
        return res.status(400).json({ message: 'From en text/html zijn vereist' });
      }

      // Process email with AI and create notification
      const result = await emailService.processIncomingEmail({
        from,
        subject,
        text: text || html,
        html,
        attachments,
      });

      res.json({
        success: true,
        notification: result.notification,
        message: "Email succesvol verwerkt en melding aangemaakt"
      });
    } catch (error) {
      console.error("Error processing webhook email:", error);
      res.status(500).json({
        success: false,
        message: "Fout bij verwerken email webhook: " + (error instanceof Error ? error.message : String(error))
      });
    }
  });

  // Start email monitoring
  app.post('/api/email/start-monitoring', async (req, res) => {
    try {
      await emailService.startEmailMonitoring();
      res.json({ success: true, message: "Email monitoring gestart" });
    } catch (error) {
      console.error("Error starting email monitoring:", error);
      res.status(500).json({
        success: false,
        message: "Fout bij starten email monitoring: " + (error instanceof Error ? error.message : String(error))
      });
    }
  });

  // Stop email monitoring
  app.post('/api/email/stop-monitoring', async (req, res) => {
    try {
      emailService.stopEmailMonitoring();
      res.json({ success: true, message: "Email monitoring gestopt" });
    } catch (error) {
      console.error("Error stopping email monitoring:", error);
      res.status(500).json({
        success: false,
        message: "Fout bij stoppen email monitoring: " + (error instanceof Error ? error.message : String(error))
      });
    }
  });

  // Email status check
  app.get('/api/email/status', async (req, res) => {
    try {
      const status = emailService.getMonitoringStatus();
      res.json(status);
    } catch (error) {
      console.error("Error getting email status:", error);
      res.status(500).json({
        success: false,
        message: "Fout bij ophalen email status: " + (error instanceof Error ? error.message : String(error))
      });
    }
  });

  // Configure email settings
  app.post('/api/email/configure', async (req, res) => {
    try {
      const { emailUser, emailPass, smtpHost, smtpPort, imapHost, imapPort } = req.body;

      if (!emailUser || !emailPass) {
        return res.status(400).json({
          success: false,
          message: "Email gebruiker en wachtwoord zijn verplicht"
        });
      }

      emailService.setConfiguration({
        emailUser,
        emailPass,
        smtpHost,
        smtpPort,
        imapHost,
        imapPort
      });

      // Automatically start IMAP monitoring after configuration
      try {
        await emailService.startEmailMonitoring();
        console.log("IMAP monitoring started automatically after configuration");
      } catch (imapError) {
        console.warn("Could not start IMAP monitoring automatically:", imapError);
      }

      res.json({
        success: true,
        message: "Email configuratie bijgewerkt en monitoring gestart"
      });
    } catch (error) {
      console.error("Error configuring email:", error);
      res.status(500).json({
        success: false,
        message: "Fout bij configureren email: " + (error instanceof Error ? error.message : String(error))
      });
    }
  });

  // Public WhatsApp message endpoint
  app.get('/api/public/notifications/:id/whatsapp', async (req, res) => {
    try {
      const notification = await storage.getNotificationById(req.params.id);
      if (!notification) {
        return res.status(404).json({ message: "Notification not found" });
      }

      const documents = await storage.getDocumentsByNotificationId(req.params.id);

      // Same WhatsApp message generation logic as in the private endpoint
      let startDate: Date;
      let endDate: Date;

      try {
        startDate = notification.startDate ? new Date(notification.startDate) : new Date();
        endDate = notification.endDate ? new Date(notification.endDate) : new Date();
      } catch (error) {
        console.error("Error parsing dates:", error);
        startDate = new Date();
        endDate = new Date();
      }

      const formatDateTime = (date: Date) => {
        if (!date || isNaN(date.getTime())) {
          return '[datum/tijd]';
        }
        return date.toLocaleString('nl-NL', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        });
      };

      const formatDate = (date: Date) => {
        if (!date || isNaN(date.getTime())) {
          return '[datum]';
        }
        return date.toLocaleDateString('nl-NL', {
          day: '2-digit',
          month: 'long',
          year: 'numeric'
        });
      };

      const formatTime = (date: Date) => {
        if (!date || isNaN(date.getTime())) {
          return '[tijd]';
        }
        return date.toLocaleTimeString('nl-NL', {
          hour: '2-digit',
          minute: '2-digit'
        });
      };

      // Generate document links
      let documentSection = '';
      if (documents && documents.length > 0) {
        documentSection = '\n\nDocumenten:\n';
        documents.forEach((doc: any) => {
          const documentUrl = `${req.protocol}://${req.get('host')}/d/${doc.id}`;
          documentSection += `• ${doc.originalName || doc.name} → ${documentUrl}\n`;
        });
      }

      const location = notification.location || '[locatie niet opgegeven]';
      const workType = notification.workType || 'werkzaamheden';
      const alternativeRoute = notification.alternativeRoute || '[alternatieve route/omleiding]';
      const specialNotes = notification.specialNotes || '[bijvoorbeeld: éénrichtingsafsluiting, alleen voor fietsers toegankelijk, hinder voor OV, etc.]';
      const emergencyAccess = notification.emergencyServicesAccess || 'De Nood- en hulpdiensten kunnen onder OGS gebruik [wel/niet] blijven maken van de normale route.';

      const whatsappMessage = `*Werkzaamheden ${location} ${formatDate(startDate)} ${formatTime(startDate)}*

Van ${formatDateTime(startDate)} tot ${formatDateTime(endDate)} vinden er ${workType} plaats aan ${location}.
Hierdoor is de weg richting [bestemming] afgesloten. Het verkeer kan via ${alternativeRoute} zijn weg vervolgen.

Bijzonderheden: ${specialNotes}${documentSection}

_Specifiek voor hulpdiensten: ${emergencyAccess}_`;

      const encodedMessage = encodeURIComponent(whatsappMessage);
      const whatsappUrl = `https://wa.me/?text=${encodedMessage}`;

      res.json({
        message: whatsappMessage,
        whatsappUrl: whatsappUrl,
        notification: {
          id: notification.id,
          title: notification.title,
          location: notification.location,
          startDate: notification.startDate,
          endDate: notification.endDate,
          workType: notification.workType,
          status: notification.status
        },
        documents: documents.map((doc: any) => ({
          id: doc.id,
          name: doc.name,
          originalName: doc.originalName,
          size: doc.size
        })),
        success: true
      });
    } catch (error) {
      console.error("Error generating public WhatsApp message:", error);
      res.status(500).json({ message: "Failed to generate WhatsApp message" });
    }
  });

  // Public notification endpoints (no authentication required)
  app.get('/api/public/notifications/:id', async (req, res) => {
    try {
      console.log(`📍 Public API: Fetching notification ${req.params.id}`);
      const notification = await storage.getNotificationById(req.params.id);
      if (!notification) {
        console.log(`❌ Public API: Notification ${req.params.id} not found`);
        return res.status(404).json({ message: "Notification not found" });
      }
      console.log(`✅ Public API: Found notification ${notification.id}`);
      // Only return public-safe data
      const publicNotification = {
        id: notification.id,
        title: notification.title,
        description: notification.description,
        location: notification.location,
        startDate: notification.startDate,
        endDate: notification.endDate,
        workType: notification.workType,
        status: notification.status,
        alternativeRoute: notification.alternativeRoute,
        specialNotes: notification.specialNotes,
        emergencyServicesAccess: notification.emergencyServicesAccess,
        latitude: notification.latitude,
        longitude: notification.longitude,
        source: notification.source,
        createdAt: notification.createdAt,
        updatedAt: notification.updatedAt
      };
      res.json(publicNotification);
    } catch (error) {
      console.error("❌ Error fetching public notification:", error);
      res.status(500).json({ message: "Failed to fetch notification" });
    }
  });

  app.get('/api/public/notifications/:id/documents', async (req, res) => {
    try {
      const documents = await storage.getDocumentsByNotificationId(req.params.id);
      // Only return public-safe document data
      const publicDocuments = documents.map(doc => ({
        id: doc.id,
        name: doc.name,
        originalName: doc.originalName,
        size: doc.size,
        createdAt: doc.createdAt
      }));
      res.json(publicDocuments);
    } catch (error) {
      console.error("Error fetching public documents:", error);
      res.status(500).json({ message: "Failed to fetch documents" });
    }
  });

  // Email configuration endpoint
  app.post('/api/email/configure', async (req, res) => {
    try {
      const { smtpHost, smtpPort, imapHost, imapPort, emailUser, emailPass } = req.body;

      // Validate required fields
      if (!emailUser || !emailPass) {
        return res.status(400).json({
          message: 'Email gebruiker en wachtwoord zijn verplicht'
        });
      }

      // Set environment variables (in production deze zouden via Replit Secrets worden ingesteld)
      process.env.EMAIL_USER = emailUser;
      process.env.EMAIL_PASS = emailPass;
      process.env.SMTP_HOST = smtpHost || 'smtp.gmail.com';
      process.env.SMTP_PORT = smtpPort || '587';
      process.env.IMAP_HOST = imapHost || 'imap.gmail.com';
      process.env.IMAP_PORT = imapPort || '993';

      // Reinitialize email service with new configuration
      emailService['initializeTransporter']();

      res.json({
        message: 'Email configuratie succesvol opgeslagen en geïnitialiseerd',
        configured: true
      });
    } catch (error) {
      console.error('Error configuring email:', error);
      res.status(500).json({
        message: 'Fout bij het configureren van email instellingen'
      });
    }
  });

  // Test email endpoint
  app.post('/api/email/test', async (req, res) => {
    try {
      const status = emailService.getMonitoringStatus();
      if (!status.configured) {
        return res.status(400).json({
          message: 'Email service is niet geconfigureerd. Stel eerst je email instellingen in.'
        });
      }

      const testResult = await emailService.sendEmail({
        to: process.env.EMAIL_USER!,
        subject: 'Wegbeheer Email Test',
        text: 'Dit is een test email vanuit je Wegbeheer applicatie. Als je dit ontvangt, werkt je email configuratie correct!'
      });

      res.json({
        message: 'Test email succesvol verstuurd!',
        messageId: testResult.messageId
      });
    } catch (error) {
      console.error('Error sending test email:', error);
      res.status(500).json({ message: 'Fout bij het versturen van test email' });
    }
  });

  // AI Prompts Settings
  app.get('/api/settings/ai-prompts', async (req, res) => {
    try {
      const prompts = await storage.getAiPrompts();
      res.json(prompts || { email: '', text: '', file: '' });
    } catch (error) {
      console.error('Error fetching AI prompts:', error);
      res.status(500).json({ message: 'Failed to fetch AI prompts' });
    }
  });

  app.put('/api/settings/ai-prompts', async (req, res) => {
    try {
      const { email, text, file } = req.body;

      if (typeof email !== 'string' || typeof text !== 'string' || typeof file !== 'string') {
        return res.status(400).json({ message: 'Invalid prompt data' });
      }

      const prompts = { email, text, file };
      await storage.saveAiPrompts(prompts);

      res.json({ message: 'AI prompts saved successfully', prompts });
    } catch (error) {
      console.error('Error saving AI prompts:', error);
      res.status(500).json({ message: 'Failed to save AI prompts' });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}