import {
  users,
  notifications,
  documents,
  ndwImports,
  melvinImports,
  communicationMessages,
  markers,
  shortUrls,
  workTypeCategories,
  todos,
  analytics,
  type User,
  type UpsertUser,
  type Notification,
  type InsertNotification,
  type Document,
  type InsertDocument,
  type NdwImport,
  type InsertNdwImport,
  type CommunicationMessage,
  type InsertCommunicationMessage,
  type Marker,
  type InsertMarker,
  type ShortUrl,
  type InsertShortUrl,
  type InsertWorkTypeCategory,
  type WorkTypeCategory,
  type InsertTodo,
  type Todo,
  type Analytics,
  type InsertAnalytics,
  type MelvinImport,
  type InsertMelvinImport,
} from "@shared/schema";
import { eq, desc, and, or, gte, lt, ne, count, sql, inArray } from "drizzle-orm";
import { randomUUID } from "crypto";

// Import database connection
import { db } from "./db";

// Timezone utility functions
const AMSTERDAM_TIMEZONE = 'Europe/Amsterdam';

function toAmsterdamTime(date: Date): Date {
  return new Date(date.toLocaleString("en-US", {timeZone: AMSTERDAM_TIMEZONE}));
}

function getAmsterdamDateString(date: Date): string {
  return toAmsterdamTime(date).toISOString().split('T')[0];
}

function getDb() {
  return db;
}
export type CreateLocalUser = {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
};

export interface IStorage {
  // User operations (mandatory for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;

  // Local user operations
  getUserByEmail(email: string): Promise<User | undefined>;
  createLocalUser(user: CreateLocalUser): Promise<User>;
  updateUserPassword(id: string, hashedPassword: string): Promise<void>;

  // Notification operations
  createNotification(notification: InsertNotification): Promise<Notification>;
  getNotifications(userId?: string): Promise<Notification[]>;
  getNotificationById(id: string): Promise<Notification | undefined>;
  updateNotification(id: string, notification: Partial<InsertNotification>): Promise<Notification>;
  deleteNotification(id: string): Promise<void>;
  deleteNotificationsByTitle(title: string): Promise<{ deletedCount: number }>;
  getNotificationStats(userId?: string): Promise<{
    activeWorks: number;
    pendingReview: number;
    completedThisWeek: number;
    totalDocuments: number;
  }>;

  // Document operations
  createDocument(document: InsertDocument): Promise<Document>;
  getDocumentsByNotificationId(notificationId: string): Promise<Document[]>;
  getDocumentById(id: string): Promise<Document | undefined>;
  deleteDocument(id: string): Promise<void>;

  // NDW Import operations
  createNdwImport(ndwImport: InsertNdwImport): Promise<NdwImport>;
  getPendingNdwImports(): Promise<NdwImport[]>;
  approveNdwImport(id: string, userId: string, notificationId: string): Promise<NdwImport>;
  rejectNdwImport(id: string, userId: string): Promise<NdwImport>;

  // Melvin Import operations
  createMelvinImport(melvinImport: InsertMelvinImport): Promise<MelvinImport>;
  findMelvinImportByExternalId(externalId: string): Promise<MelvinImport | undefined>;
  getPendingMelvinImports(): Promise<MelvinImport[]>;
  approveMelvinImport(id: string, userId: string): Promise<{ melvinImport: MelvinImport; notification: Notification }>;
  rejectMelvinImport(id: string, userId: string): Promise<MelvinImport>;
  deleteAllPendingMelvinImports(): Promise<{ deletedCount: number }>;
  approveAllPendingMelvinImports(userId: string): Promise<{ approvedCount: number; notifications: Notification[] }>;

  // Communication message operations
  createCommunicationMessage(message: InsertCommunicationMessage): Promise<CommunicationMessage>;
  getMessagesByNotificationId(notificationId: string): Promise<CommunicationMessage[]>;

  // Marker operations
  createMarker(marker: InsertMarker): Promise<Marker>;
  getMarkersByNotificationId(notificationId: string): Promise<Marker[]>;
  updateMarker(id: string, marker: Partial<InsertMarker>): Promise<Marker>;
  deleteMarker(id: string): Promise<void>;

  // Short URL operations
  createShortUrl(shortCode: string, documentId: string): Promise<void>;
  getDocumentIdByShortCode(shortCode: string): Promise<string | null>;

  // Work type category operations
  createWorkTypeCategory(category: InsertWorkTypeCategory): Promise<WorkTypeCategory>;
  getWorkTypeCategories(): Promise<WorkTypeCategory[]>;
  updateWorkTypeCategory(id: string, category: Partial<InsertWorkTypeCategory>): Promise<WorkTypeCategory>;
  deleteWorkTypeCategory(id: string): Promise<void>;

  // Todo operations
  getTodosByNotificationId(notificationId: string): Promise<Todo[]>;
  createTodo(todoData: InsertTodo): Promise<Todo>;
  updateTodo(id: string, updates: Partial<InsertTodo>): Promise<Todo>;
  deleteTodo(id: string): Promise<void>;

  // Analytics operations
  trackPageView(data: InsertAnalytics): Promise<void>;
  getAnalyticsSummary(days?: number): Promise<{
    totalViews: number;
    dailyViews: Array<{ date: string; views: number }>;
    weeklyViews: Array<{ week: string; views: number }>;
    monthlyViews: Array<{ month: string; views: number }>;
    topPages: Array<{ page: string; views: number }>;
  }>;
}

export class DatabaseStorage implements IStorage {
  // Assuming 'this.db' is initialized in the constructor or available globally.
  // For this example, we'll assume 'db' is directly accessible as imported.

  async getUser(id: string): Promise<User | undefined> {
    return this.getUserById(id);
  }

  async getUserById(id: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return result[0];
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.email, email)).limit(1);
    return result[0];
  }

  async upsertUser(user: UpsertUser): Promise<User> {
    const result = await db.insert(users)
      .values({ ...user, authProvider: 'replit' })
      .onConflictDoUpdate({
        target: users.id,
        set: {
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          profileImageUrl: user.profileImageUrl,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  }

  async createLocalUser(user: CreateLocalUser): Promise<User> {
    const result = await db.insert(users)
      .values({
        email: user.email,
        password: user.password,
        firstName: user.firstName,
        lastName: user.lastName,
        authProvider: 'local'
      })
      .returning();
    return result[0];
  }

  async updateUserPassword(id: string, hashedPassword: string): Promise<void> {
    await db.update(users)
      .set({ 
        password: hashedPassword,
        updatedAt: new Date()
      })
      .where(eq(users.id, id));
  }

  async createNotification(notification: InsertNotification): Promise<Notification> {
    const [created] = await getDb()
      .insert(notifications)
      .values(notification)
      .returning();
    return created;
  }

  async getNotifications(userId?: string): Promise<Notification[]> {
    const query = getDb()
      .select()
      .from(notifications)
      .where(ne(notifications.title, '__AI_PROMPTS_SETTINGS__'))
      .orderBy(desc(notifications.createdAt));

    if (userId) {
      return await query.where(
        and(
          eq(notifications.createdById, userId),
          ne(notifications.title, '__AI_PROMPTS_SETTINGS__')
        )
      );
    }

    return await query;
  }

  async getActiveNotifications(): Promise<Notification[]> {
    return await getDb()
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.status, 'active'),
          ne(notifications.title, '__AI_PROMPTS_SETTINGS__')
        )
      )
      .orderBy(desc(notifications.createdAt));
  }

  async getNotificationById(id: string): Promise<Notification | undefined> {
    const [notification] = await getDb()
      .select()
      .from(notifications)
      .where(eq(notifications.id, id));
    return notification;
  }

  async updateNotification(id: string, notification: Partial<InsertNotification>): Promise<Notification> {
    const [updated] = await getDb()
      .update(notifications)
      .set({ ...notification, updatedAt: new Date() })
      .where(eq(notifications.id, id))
      .returning();
    return updated;
  }

  async deleteNotification(id: string): Promise<void> {
    try {
      await getDb().delete(notifications).where(eq(notifications.id, id));
    } catch (error) {
      console.error(`Error deleting notification with ID ${id}:`, error);
      throw error;
    }
  }

  async deleteNotificationsByTitle(title: string): Promise<{ deletedCount: number }> {
    try {
      const toDelete = await getDb().select({ id: notifications.id })
        .from(notifications)
        .where(eq(notifications.title, title));

      if (toDelete.length > 0) {
        await getDb().delete(notifications).where(eq(notifications.title, title));
      }

      return { deletedCount: toDelete.length };
    } catch (error) {
      console.error(`Error deleting notifications with title ${title}:`, error);
      throw error;
    }
  }

  async getNotificationsByStatus(status: string): Promise<Notification[]> {
    return await getDb()
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.status, status),
          ne(notifications.title, '__AI_PROMPTS_SETTINGS__')
        )
      )
      .orderBy(desc(notifications.createdAt));
  }

  async getCompletedNotificationsInRange(startDate: Date, endDate: Date): Promise<Notification[]> {
    return await getDb()
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.status, 'completed'),
          gte(notifications.updatedAt, startDate),
          lt(notifications.updatedAt, endDate),
          ne(notifications.title, '__AI_PROMPTS_SETTINGS__')
        )
      )
      .orderBy(desc(notifications.updatedAt));
  }

  async getTotalDocumentsCount(): Promise<number> {
    const result = await getDb()
      .select({ count: count() })
      .from(documents);

    return result[0]?.count || 0;
  }

  async getNotificationStats(userId?: string): Promise<{
    activeWorks: number;
    pendingReview: number;
    completedThisWeek: number;
    totalDocuments: number;
  }> {
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    // Get active works
    let activeWorksQuery = getDb()
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.status, 'active'),
          ne(notifications.title, '__AI_PROMPTS_SETTINGS__')
        )
      );

    if (userId) {
      activeWorksQuery = getDb()
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.status, 'active'), 
            eq(notifications.createdById, userId),
            ne(notifications.title, '__AI_PROMPTS_SETTINGS__')
          )
        );
    }

    const activeWorks = await activeWorksQuery;

    // Get reviewing notifications  
    let reviewingQuery = getDb()
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.status, 'reviewing'),
          ne(notifications.title, '__AI_PROMPTS_SETTINGS__')
        )
      );

    if (userId) {
      reviewingQuery = getDb()
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.status, 'reviewing'), 
            eq(notifications.createdById, userId),
            ne(notifications.title, '__AI_PROMPTS_SETTINGS__')
          )
        );
    }

    const reviewing = await reviewingQuery;

    // Get completed this week
    let completedThisWeekQuery = getDb()
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.status, 'completed'),
          gte(notifications.updatedAt, oneWeekAgo),
          ne(notifications.title, '__AI_PROMPTS_SETTINGS__')
        )
      );

    if (userId) {
      completedThisWeekQuery = getDb()
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.status, 'completed'),
            gte(notifications.updatedAt, oneWeekAgo),
            eq(notifications.createdById, userId),
            ne(notifications.title, '__AI_PROMPTS_SETTINGS__')
          )
        );
    }

    const completedThisWeek = await completedThisWeekQuery;

    // Get total documents
    const totalDocuments = await getDb()
      .select()
      .from(documents);

    return {
      activeWorks: activeWorks.length,
      pendingReview: reviewing.length,
      completedThisWeek: completedThisWeek.length,
      totalDocuments: totalDocuments.length,
    };
  }

  async updateExpiredNotifications() {
    try {
      // Check if auto-expiration is enabled
      const autoExpirationEnabled = await this.getAutoExpirationSetting();
      if (!autoExpirationEnabled) {
        return {
          updated: 0,
          activated: 0,
          notifications: [],
          activatedNotifications: [],
          message: 'Automatische vervaldatum updates zijn uitgeschakeld'
        };
      }

      const now = new Date();
      // Only expire notifications that ended at least 1 day ago
      const oneDayAgo = new Date(now.getTime() - (24 * 60 * 60 * 1000));

      // Get today's date in Amsterdam timezone for comparison
      const todayAmsterdam = getAmsterdamDateString(now);

      console.log(`Checking for expired notifications. Current time: ${now.toISOString()}, cutoff: ${oneDayAgo.toISOString()}`);
      console.log(`Today in Amsterdam timezone: ${todayAmsterdam}`);

      // First, get the notifications that should be expired (ended more than 1 day ago)
      const expiredNotifications = await getDb()
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.status, 'active'),
            lt(notifications.endDate, oneDayAgo)
          )
        );

      console.log(`Found ${expiredNotifications.length} notifications that should be expired (ended before ${oneDayAgo.toISOString()})`);

      // Get planned notifications that should start today
      const plannedNotifications = await getDb()
        .select()
        .from(notifications)
        .where(eq(notifications.status, 'planned'));

      const plannedToActivate = plannedNotifications.filter(notification => {
        const startDateAmsterdam = getAmsterdamDateString(notification.startDate);
        return startDateAmsterdam === todayAmsterdam;
      });

      console.log(`Found ${plannedToActivate.length} planned notifications that should be activated today`);

      let expiredResult: any[] = [];
      let activatedResult: any[] = [];

      // Update expired notifications to completed
      if (expiredNotifications.length > 0) {
        expiredResult = await getDb()
          .update(notifications)
          .set({ 
            status: 'completed',
            updatedAt: now 
          })
          .where(
            and(
              eq(notifications.status, 'active'),
              lt(notifications.endDate, oneDayAgo)
            )
          )
          .returning();

        console.log(`Successfully updated ${expiredResult.length} expired notifications to completed`);
      }

      // Update planned notifications to active
      if (plannedToActivate.length > 0) {
        const plannedIds = plannedToActivate.map(n => n.id);
        activatedResult = await getDb()
          .update(notifications)
          .set({ 
            status: 'active',
            updatedAt: now 
          })
          .where(
            and(
              eq(notifications.status, 'planned'),
              inArray(notifications.id, plannedIds)
            )
          )
          .returning();

        console.log(`Successfully updated ${activatedResult.length} planned notifications to active`);
      }

      const totalUpdated = expiredResult.length + activatedResult.length;
      const messages = [];

      if (expiredResult.length > 0) {
        messages.push(`${expiredResult.length} verlopen melding${expiredResult.length === 1 ? '' : 'en'} automatisch op voltooid gezet`);
      }

      if (activatedResult.length > 0) {
        messages.push(`${activatedResult.length} geplande melding${activatedResult.length === 1 ? '' : 'en'} automatisch geactiveerd`);
      }

      if (totalUpdated === 0) {
        messages.push('Geen meldingen om automatisch bij te werken');
      }

      return {
        updated: expiredResult.length,
        activated: activatedResult.length,
        notifications: expiredResult,
        activatedNotifications: activatedResult,
        message: messages.join(', ')
      };
    } catch (error) {
      console.error('Error updating expired notifications:', error);
      // Rethrow or handle the error as appropriate for your application
      // For now, let's return an error message similar to the successful case
      return {
        updated: 0,
        activated: 0,
        notifications: [],
        activatedNotifications: [],
        message: `Fout bij het bijwerken van verlopen meldingen: ${error instanceof Error ? error.message : String(error)}`
      };
    }
  }

  async getAutoExpirationSetting(): Promise<boolean> {
    try {
      const result = await getDb().select()
        .from(notifications)
        .where(eq(notifications.title, '__AUTO_EXPIRATION_SETTING__'))
        .limit(1);

      if (result.length > 0 && result[0].description) {
        const setting = JSON.parse(result[0].description);
        return setting.enabled ?? true; // Default to enabled
      }

      return true; // Default to enabled if no setting exists
    } catch (error) {
      console.error('Error fetching auto-expiration setting:', error);
      return true; // Default to enabled on error
    }
  }

  async setAutoExpirationSetting(enabled: boolean): Promise<void> {
    try {
      const settingData = JSON.stringify({ enabled });

      // Check if settings record exists
      const existing = await getDb().select()
        .from(notifications)
        .where(eq(notifications.title, '__AUTO_EXPIRATION_SETTING__'))
        .limit(1);

      if (existing.length > 0) {
        await getDb()
          .update(notifications)
          .set({ 
            description: settingData,
            updatedAt: new Date()
          })
          .where(eq(notifications.title, '__AUTO_EXPIRATION_SETTING__'));
      } else {
        await getDb()
          .insert(notifications)
          .values({
            id: randomUUID(),
            title: '__AUTO_EXPIRATION_SETTING__',
            description: settingData,
            location: 'system',
            startDate: new Date(),
            endDate: new Date(),
            workType: 'overig',
            status: 'completed',
            createdAt: new Date(),
            updatedAt: new Date(),
            createdById: null
          });
      }
    } catch (error) {
      console.error('Error saving auto-expiration setting:', error);
      throw error;
    }
  }

  async getAiPrompts(): Promise<{ email: string; text: string; file: string; whatsapp: string } | null> {
    try {
      console.log('Fetching AI prompts from database...');

      const result = await getDb().select()
        .from(notifications)
        .where(eq(notifications.title, '__AI_PROMPTS_SETTINGS__'))
        .limit(1);

      console.log('AI prompts query result:', result.length, 'records found');

      if (result.length > 0 && result[0].description) {
        console.log('Raw AI prompts description:', result[0].description);

        try {
          const parsed = JSON.parse(result[0].description);
          console.log('Parsed AI prompts:', parsed);

          const prompts = {
            email: parsed.email || '',
            text: parsed.text || '',
            file: parsed.file || '',
            whatsapp: parsed.whatsapp || ''
          };

          console.log('Returning AI prompts:', prompts);
          return prompts;
        } catch (parseError) {
          console.error('Error parsing AI prompts JSON:', parseError);
          return null;
        }
      }

      console.log('No AI prompts found in database');
      return null;
    } catch (error) {
      console.error('Error fetching AI prompts:', error);
      return null;
    }
  }

  async saveAiPrompts(prompts: { email: string; text: string; file: string; whatsapp?: string }): Promise<void> {
    try {
      const promptsJson = JSON.stringify({
        email: prompts.email || '',
        text: prompts.text || '',
        file: prompts.file || '',
        whatsapp: prompts.whatsapp || ''
      });

      console.log('Saving AI prompts:', promptsJson);

      // Check if settings record exists
      const existing = await getDb().select()
        .from(notifications)
        .where(eq(notifications.title, '__AI_PROMPTS_SETTINGS__'))
        .limit(1);

      if (existing.length > 0) {
        // Update existing
        console.log('Updating existing AI prompts record');
        await getDb().update(notifications)
          .set({ 
            description: promptsJson,
            updatedAt: new Date()
          })
          .where(eq(notifications.title, '__AI_PROMPTS_SETTINGS__'));
      } else {
        // Create a new settings record for AI prompts
        console.log('Creating new AI prompts record');
        await getDb().insert(notifications).values({
          id: randomUUID(),
          title: '__AI_PROMPTS_SETTINGS__',
          description: promptsJson,
          location: 'system',
          startDate: new Date(),
          endDate: new Date(),
          workType: 'overig',
          status: 'completed',
          isApproved: true,
          source: 'system',
          createdAt: new Date(),
          updatedAt: new Date(),
          createdById: null,
        });
      }

      console.log('AI prompts saved successfully');
    } catch (error) {
      console.error('Error saving AI prompts:', error);
      throw error;
    }
  }

  // Create a new document
  async createDocument(documentData: {
    notificationId: string;
    name: string;
    originalName: string;
    mimeType?: string | null;
    size?: string | null;
    objectPath: string;
    uploadedById: string | null;
  }): Promise<Document> {
    const [newDocument] = await getDb()
      .insert(documents)
      .values({
        notificationId: documentData.notificationId,
        name: documentData.name,
        originalName: documentData.originalName,
        mimeType: documentData.mimeType,
        size: documentData.size,
        objectPath: documentData.objectPath,
        uploadedById: documentData.uploadedById,
      })
      .returning();

    return newDocument;
  }

  async getDocumentsByNotificationId(notificationId: string): Promise<Document[]> {
    const result = await getDb()
      .select()
      .from(documents)
      .where(eq(documents.notificationId, notificationId));

    return result;
  }

  async getDocumentById(id: string): Promise<Document | undefined> {
    const [document] = await getDb()
      .select()
      .from(documents)
      .where(eq(documents.id, id));
    return document;
  }

  async getAllDocuments(): Promise<Document[]> {
    return await getDb()
      .select()
      .from(documents);
  }

  async deleteDocument(id: string): Promise<void> {
    await getDb().delete(documents).where(eq(documents.id, id));
  }

  // NDW Import methods
  async createNdwImport(ndwImport: InsertNdwImport): Promise<NdwImport> {
    const id = randomUUID();
    const [ndwImportResult] = await db.insert(ndwImports).values({
      ...ndwImport,
      id,
    }).returning();
    return ndwImportResult;
  }

  async getPendingNdwImports(): Promise<NdwImport[]> {
    return db.select().from(ndwImports).where(eq(ndwImports.status, 'pending')).orderBy(desc(ndwImports.importedAt));
  }

  async approveNdwImport(id: string, userId: string, notificationId: string): Promise<NdwImport> {
    const [updated] = await db.update(ndwImports)
      .set({ status: 'approved', reviewedById: userId, reviewedAt: new Date(), notificationId })
      .where(eq(ndwImports.id, id))
      .returning();
    return updated;
  }

  async rejectNdwImport(id: string, userId: string): Promise<NdwImport> {
    const [updated] = await db.update(ndwImports)
      .set({ status: 'rejected', reviewedById: userId, reviewedAt: new Date() })
      .where(eq(ndwImports.id, id))
      .returning();
    return updated;
  }

  // Melvin Import methods
  async createMelvinImport(melvinImport: InsertMelvinImport): Promise<MelvinImport> {
    const id = randomUUID();
    const [melvinImportResult] = await db.insert(melvinImports).values({
      ...melvinImport,
      id,
    }).returning();
    return melvinImportResult;
  }

  async findMelvinImportByExternalId(externalId: string): Promise<MelvinImport | undefined> {
    const [existing] = await db.select().from(melvinImports)
      .where(eq(melvinImports.externalId, externalId))
      .limit(1);
    return existing;
  }

  async getPendingMelvinImports(): Promise<MelvinImport[]> {
    return db.select().from(melvinImports)
      .where(and(
        eq(melvinImports.isPending, true),
        eq(melvinImports.status, 'pending')
      ))
      .orderBy(desc(melvinImports.importedAt));
  }

  async approveMelvinImport(id: string, userId: string): Promise<{ melvinImport: MelvinImport; notification: Notification }> {
    // Get the pending import
    const [melvinImport] = await db.select().from(melvinImports).where(eq(melvinImports.id, id));
    if (!melvinImport) {
      throw new Error('Melvin import not found');
    }

    if (!melvinImport.notificationDraft) {
      throw new Error('No notification draft found for this import');
    }

    // Create notification from draft
    const notificationData = melvinImport.notificationDraft as InsertNotification;
    const notification = await this.createNotification({
      ...notificationData,
      createdById: userId,
    });

    // Update melvin import to mark as approved
    const [updated] = await db.update(melvinImports)
      .set({ 
        status: 'approved', 
        isPending: false,
        reviewedById: userId, 
        reviewedAt: new Date(), 
        notificationId: notification.id 
      })
      .where(eq(melvinImports.id, id))
      .returning();

    return { melvinImport: updated, notification };
  }

  async rejectMelvinImport(id: string, userId: string): Promise<MelvinImport> {
    const [updated] = await db.update(melvinImports)
      .set({ 
        status: 'rejected', 
        isPending: false,
        reviewedById: userId, 
        reviewedAt: new Date() 
      })
      .where(eq(melvinImports.id, id))
      .returning();
    return updated;
  }

  async deleteAllPendingMelvinImports(): Promise<{ deletedCount: number }> {
    const result = await db.delete(melvinImports)
      .where(and(
        eq(melvinImports.isPending, true),
        eq(melvinImports.status, 'pending')
      ))
      .returning();
    
    return { deletedCount: result.length };
  }

  async approveAllPendingMelvinImports(userId: string): Promise<{ approvedCount: number; notifications: Notification[] }> {
    // Get all pending imports
    const pendingImports = await this.getPendingMelvinImports();
    
    const notifications: Notification[] = [];
    let approvedCount = 0;

    for (const melvinImport of pendingImports) {
      try {
        if (!melvinImport.notificationDraft) {
          console.warn(`Skipping import ${melvinImport.id}: no notification draft`);
          continue;
        }

        // Create notification from draft
        const notificationData = melvinImport.notificationDraft as InsertNotification;
        const notification = await this.createNotification({
          ...notificationData,
          createdById: userId,
        });

        // Update melvin import
        await db.update(melvinImports)
          .set({ 
            status: 'approved', 
            isPending: false,
            reviewedById: userId, 
            reviewedAt: new Date(), 
            notificationId: notification.id 
          })
          .where(eq(melvinImports.id, melvinImport.id));

        notifications.push(notification);
        approvedCount++;
      } catch (error) {
        console.error(`Error approving import ${melvinImport.id}:`, error);
      }
    }

    return { approvedCount, notifications };
  }

  async createCommunicationMessage(message: InsertCommunicationMessage): Promise<CommunicationMessage> {
    const [created] = await getDb()
      .insert(communicationMessages)
      .values(message)
      .returning();
    return created;
  }

  async getMessagesByNotificationId(notificationId: string): Promise<CommunicationMessage[]> {
    return await getDb()
      .select()
      .from(communicationMessages)
      .where(eq(communicationMessages.notificationId, notificationId))
      .orderBy(desc(communicationMessages.generatedAt));
  }

  async createMarker(marker: InsertMarker): Promise<Marker> {
    const [created] = await getDb()
      .insert(markers)
      .values(marker)
      .returning();
    return created;
  }

  async getMarkersByNotificationId(notificationId: string): Promise<Marker[]>{
    return await getDb()
      .select()
      .from(markers)
      .where(eq(markers.notificationId, notificationId))
      .orderBy(desc(markers.createdAt));
  }

  async updateMarker(id: string, marker: Partial<InsertMarker>): Promise<Marker> {
    const [updated] = await getDb()
      .update(markers)
      .set({
        ...marker,
        updatedAt: new Date(),
      })
      .where(eq(markers.id, id))
      .returning();
    return updated;
  }

  async deleteMarker(id: string): Promise<void> {
    await getDb().delete(markers).where(eq(markers.id, id));
  }

  async createShortUrl(shortCode: string, documentId: string): Promise<void> {
    await getDb()
      .insert(shortUrls)
      .values({
        shortCode,
        documentId,
      });
  }

  async getDocumentIdByShortCode(shortCode: string): Promise<string | null> {
    const [shortUrl] = await getDb()
      .select()
      .from(shortUrls)
      .where(eq(shortUrls.shortCode, shortCode));
    return shortUrl?.documentId || null;
  }

  async createWorkTypeCategory(category: InsertWorkTypeCategory): Promise<WorkTypeCategory> {
    const [created] = await getDb()
      .insert(workTypeCategories)
      .values(category)
      .returning();
    return created;
  }

  async getWorkTypeCategories(): Promise<WorkTypeCategory[]> {
    return await getDb().select().from(workTypeCategories).orderBy(workTypeCategories.name);
  }

  async updateWorkTypeCategory(id: string, category: Partial<InsertWorkTypeCategory>): Promise<WorkTypeCategory> {
    const [updated] = await getDb()
      .update(workTypeCategories)
      .set({
        ...category,
        updatedAt: new Date(),
      })
      .where(eq(workTypeCategories.id, id))
      .returning();
    return updated;
  }

  async deleteWorkTypeCategory(id: string): Promise<void> {
    // Check if it's a default category
    const [category] = await getDb()
      .select()
      .from(workTypeCategories)
      .where(eq(workTypeCategories.id, id));

    if (category && category.isDefault) {
      throw new Error('Standaard categorieën kunnen niet worden verwijderd');
    }

    await getDb().delete(workTypeCategories).where(eq(workTypeCategories.id, id));
  }

  // Todo CRUD operations
  async getTodosByNotificationId(notificationId: string): Promise<Todo[]> {
    return await getDb()
      .select()
      .from(todos)
      .where(eq(todos.notificationId, notificationId))
      .orderBy(todos.createdAt);
  }

  async createTodo(todoData: InsertTodo): Promise<Todo> {
    const [todo] = await getDb().insert(todos).values(todoData).returning();
    return todo;
  }

  async updateTodo(id: string, updates: Partial<InsertTodo>): Promise<Todo> {
    const [todo] = await getDb()
      .update(todos)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(todos.id, id))
      .returning();
    return todo;
  }

  async deleteTodo(id: string): Promise<void> {
    await getDb().delete(todos).where(eq(todos.id, id));
  }

  // Analytics operations
  async trackPageView(data: InsertAnalytics): Promise<void> {
    try {
      const analyticsData = {
        ...data,
        date: new Date().toISOString().split('T')[0], // YYYY-MM-DD format
        timestamp: new Date()
      };

      console.log('Analytics: Inserting data:', analyticsData);

      const result = await getDb().insert(analytics).values(analyticsData).returning();

      console.log('Analytics: Successfully inserted:', result[0]?.id);
    } catch (error) {
      console.error('Error tracking page view in database:', error);
      console.error('Error stack:', error instanceof Error ? error.stack : String(error));

      // Log the data that failed to insert for debugging
      console.error('Failed to insert analytics data:', {
        page: data.page,
        path: data.path,
        userAgent: data.userAgent?.substring(0, 100),
        ipAddress: data.ipAddress
      });

      // Don't throw error to avoid breaking the user experience
    }
  }

  async getAnalyticsSummary(days: number = 30): Promise<{
    totalViews: number;
    dailyViews: Array<{ date: string; views: number }>;
    weeklyViews: Array<{ week: string; views: number }>;
    monthlyViews: Array<{ month: string; views: number }>;
    topPages: Array<{ page: string; views: number }>;
  }> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // Total views
    const totalViewsResult = await getDb()
      .select({ count: count() })
      .from(analytics)
      .where(gte(analytics.date, startDate.toISOString().split('T')[0]));

    // Daily views
    const dailyViewsResult = await getDb()
      .select({
        date: analytics.date,
        views: count()
      })
      .from(analytics)
      .where(gte(analytics.date, startDate.toISOString().split('T')[0]))
      .groupBy(analytics.date)
      .orderBy(analytics.date);

    // Weekly views (group by week)
    const weeklyViewsResult = await getDb()
      .select({
        week: sql<string>`DATE_TRUNC('week', ${analytics.timestamp})::date`,
        views: count()
      })
      .from(analytics)
      .where(gte(analytics.date, startDate.toISOString().split('T')[0]))
      .groupBy(sql`DATE_TRUNC('week', ${analytics.timestamp})`)
      .orderBy(sql`DATE_TRUNC('week', ${analytics.timestamp})`);

    // Monthly views
    const monthlyViewsResult = await getDb()
      .select({
        month: sql<string>`DATE_TRUNC('month', ${analytics.timestamp})::date`,
        views: count()
      })
      .from(analytics)
      .where(gte(analytics.date, startDate.toISOString().split('T')[0]))
      .groupBy(sql`DATE_TRUNC('month', ${analytics.timestamp})`)
      .orderBy(sql`DATE_TRUNC('month', ${analytics.timestamp})`);

    // Top pages
    const topPagesResult = await getDb()
      .select({
        page: analytics.page,
        views: count()
      })
      .from(analytics)
      .where(gte(analytics.date, startDate.toISOString().split('T')[0]))
      .groupBy(analytics.page)
      .orderBy(sql`count(*) DESC`)
      .limit(10);

    return {
      totalViews: totalViewsResult[0]?.count || 0,
      dailyViews: dailyViewsResult.map(row => ({
        date: row.date,
        views: row.views
      })),
      weeklyViews: weeklyViewsResult.map(row => ({
        week: row.week,
        views: row.views
      })),
      monthlyViews: monthlyViewsResult.map(row => ({
        month: row.month,
        views: row.views
      })),
      topPages: topPagesResult.map(row => ({
        page: row.page,
        views: row.views
      }))
    };
  }
}

export const storage = new DatabaseStorage();