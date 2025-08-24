import {
  users,
  notifications,
  documents,
  ndwImports,
  communicationMessages,
  shortUrls,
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
  type ShortUrl,
  type InsertShortUrl,
} from "@shared/schema";
import { eq, desc, and, or, gte, lt, ne, count } from "drizzle-orm";

// Import database connection
import { db } from "./db";

function getDb() {
  return db;
}



export interface IStorage {
  // User operations (mandatory for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;

  // Notification operations
  createNotification(notification: InsertNotification): Promise<Notification>;
  getNotifications(userId?: string): Promise<Notification[]>;
  getNotificationById(id: string): Promise<Notification | undefined>;
  updateNotification(id: string, notification: Partial<InsertNotification>): Promise<Notification>;
  deleteNotification(id: string): Promise<void>;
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

  // Communication message operations
  createCommunicationMessage(message: InsertCommunicationMessage): Promise<CommunicationMessage>;
  getMessagesByNotificationId(notificationId: string): Promise<CommunicationMessage[]>;

  // Short URL operations
  createShortUrl(shortCode: string, documentId: string): Promise<void>;
  getDocumentIdByShortCode(shortCode: string): Promise<string | null>;
}

export class DatabaseStorage implements IStorage {
  // Assuming 'this.db' is initialized in the constructor or available globally.
  // For this example, we'll assume 'db' is directly accessible as imported.

  async getUser(id: string): Promise<User | undefined> {
    const [user] = await getDb().select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await getDb()
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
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
      .orderBy(desc(notifications.createdAt));

    if (userId) {
      return await query.where(eq(notifications.createdById, userId));
    }

    return await query;
  }

  async getActiveNotifications(): Promise<Notification[]> {
    return await getDb()
      .select()
      .from(notifications)
      .where(eq(notifications.status, 'active'))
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
    await getDb().delete(notifications).where(eq(notifications.id, id));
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
      .where(eq(notifications.status, 'active'));

    if (userId) {
      activeWorksQuery = getDb()
        .select()
        .from(notifications)
        .where(and(eq(notifications.status, 'active'), eq(notifications.createdById, userId)));
    }

    const activeWorks = await activeWorksQuery;

    // Get reviewing notifications  
    let reviewingQuery = getDb()
      .select()
      .from(notifications)
      .where(eq(notifications.status, 'reviewing'));

    if (userId) {
      reviewingQuery = getDb()
        .select()
        .from(notifications)
        .where(and(eq(notifications.status, 'reviewing'), eq(notifications.createdById, userId)));
    }

    const reviewing = await reviewingQuery;

    // Get completed this week
    let completedThisWeekQuery = getDb()
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.status, 'completed'),
          gte(notifications.updatedAt, oneWeekAgo)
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
            eq(notifications.createdById, userId)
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
      reviewing: reviewing.length,
      completedThisWeek: completedThisWeek.length,
      totalDocuments: totalDocuments.length,
    };
  }

  async updateExpiredNotificationsToCompleted(): Promise<{ updatedCount: number; updatedNotifications: any[] }> {
    const now = new Date();

    // Find notifications that have ended but are not yet completed
    const expiredNotifications = await getDb().select()
      .from(notifications)
      .where(and(
        lt(notifications.endDate, now),
        ne(notifications.status, 'completed')
      ));

    if (expiredNotifications.length === 0) {
      return { updatedCount: 0, updatedNotifications: [] };
    }

    // Update all expired notifications to completed status
    const updatedNotifications = await getDb().update(notifications)
      .set({ 
        status: 'completed',
        updatedAt: now
      })
      .where(and(
        lt(notifications.endDate, now),
        ne(notifications.status, 'completed')
      ))
      .returning();

    return { 
      updatedCount: updatedNotifications.length, 
      updatedNotifications 
    };
  }

  async createDocument(document: InsertDocument): Promise<Document> {
    const [created] = await getDb()
      .insert(documents)
      .values(document)
      .returning();
    return created;
  }

  async getDocumentsByNotificationId(notificationId: string): Promise<Document[]> {
    return await getDb()
      .select()
      .from(documents)
      .where(eq(documents.notificationId, notificationId));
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

  async createNdwImport(ndwImport: InsertNdwImport): Promise<NdwImport> {
    const [created] = await getDb()
      .insert(ndwImports)
      .values(ndwImport)
      .returning();
    return created;
  }

  async getPendingNdwImports(): Promise<NdwImport[]> {
    return await getDb()
      .select()
      .from(ndwImports)
      .where(eq(ndwImports.status, 'pending'))
      .orderBy(desc(ndwImports.importedAt));
  }

  async approveNdwImport(id: string, userId: string, notificationId: string): Promise<NdwImport> {
    const [updated] = await getDb()
      .update(ndwImports)
      .set({
        status: 'approved',
        reviewedById: userId,
        reviewedAt: new Date(),
        notificationId,
      })
      .where(eq(ndwImports.id, id))
      .returning();
    return updated;
  }

  async rejectNdwImport(id: string, userId: string): Promise<NdwImport> {
    const [updated] = await getDb()
      .update(ndwImports)
      .set({
        status: 'rejected',
        reviewedById: userId,
        reviewedAt: new Date(),
      })
      .where(eq(ndwImports.id, id))
      .returning();
    return updated;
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
}

export const storage = new DatabaseStorage();