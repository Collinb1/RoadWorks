import {
  users,
  notifications,
  documents,
  ndwImports,
  communicationMessages,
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
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and, or, gte } from "drizzle-orm";

// Assuming shortUrls schema is defined elsewhere and imported.
// For this example, let's assume it's defined like this:
// import { shortUrls, type ShortUrl, type InsertShortUrl } from "@shared/schema";
// If shortUrls is not in @shared/schema, this will need to be adjusted.
// For now, let's assume it's available and correctly imported.

// Placeholder for shortUrls schema if not already imported and available.
// In a real scenario, ensure this schema is properly defined and imported.
const shortUrls = {
  name: "shortUrls",
  id: "id", // Assuming 'id' is the primary key column name
  shortCode: "shortCode",
  documentId: "documentId",
  // Add other relevant columns if they exist in your schema
};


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
  // If not, you might need to pass the db instance to the constructor.
  // For this example, we'll assume 'db' is directly accessible as imported.

  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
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
    const [created] = await db
      .insert(notifications)
      .values(notification)
      .returning();
    return created;
  }

  async getNotifications(userId?: string): Promise<Notification[]> {
    const query = db
      .select()
      .from(notifications)
      .orderBy(desc(notifications.createdAt));

    if (userId) {
      return await query.where(eq(notifications.createdById, userId));
    }

    return await query;
  }

  async getActiveNotifications(): Promise<Notification[]> {
    return await db
      .select()
      .from(notifications)
      .where(eq(notifications.status, 'active'))
      .orderBy(desc(notifications.createdAt));
  }

  async getNotificationById(id: string): Promise<Notification | undefined> {
    const [notification] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, id));
    return notification;
  }

  async updateNotification(id: string, notification: Partial<InsertNotification>): Promise<Notification> {
    const [updated] = await db
      .update(notifications)
      .set({ ...notification, updatedAt: new Date() })
      .where(eq(notifications.id, id))
      .returning();
    return updated;
  }

  async deleteNotification(id: string): Promise<void> {
    await db.delete(notifications).where(eq(notifications.id, id));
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
    let activeWorksQuery = db
      .select()
      .from(notifications)
      .where(eq(notifications.status, 'active'));

    if (userId) {
      activeWorksQuery = db
        .select()
        .from(notifications)
        .where(and(eq(notifications.status, 'active'), eq(notifications.createdById, userId)));
    }

    const activeWorks = await activeWorksQuery;

    // Get pending review (NDW imports)
    const pendingReview = await db
      .select()
      .from(ndwImports)
      .where(eq(ndwImports.status, 'pending'));

    // Get completed this week
    let completedThisWeekQuery = db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.status, 'completed'),
          gte(notifications.updatedAt, oneWeekAgo)
        )
      );

    if (userId) {
      completedThisWeekQuery = db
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
    const totalDocuments = await db
      .select()
      .from(documents);

    return {
      activeWorks: activeWorks.length,
      pendingReview: pendingReview.length,
      completedThisWeek: completedThisWeek.length,
      totalDocuments: totalDocuments.length,
    };
  }

  async createDocument(document: InsertDocument): Promise<Document> {
    const [created] = await db
      .insert(documents)
      .values(document)
      .returning();
    return created;
  }

  async getDocumentsByNotificationId(notificationId: string): Promise<Document[]> {
    return await db
      .select()
      .from(documents)
      .where(eq(documents.notificationId, notificationId));
  }

  async getDocumentById(id: string): Promise<Document | undefined> {
    const [document] = await db
      .select()
      .from(documents)
      .where(eq(documents.id, id));
    return document;
  }

  async getAllDocuments(): Promise<Document[]> {
    return await db
      .select()
      .from(documents);
  }

  async deleteDocument(id: string): Promise<void> {
    await db.delete(documents).where(eq(documents.id, id));
  }

  async createNdwImport(ndwImport: InsertNdwImport): Promise<NdwImport> {
    const [created] = await db
      .insert(ndwImports)
      .values(ndwImport)
      .returning();
    return created;
  }

  async getPendingNdwImports(): Promise<NdwImport[]> {
    return await db
      .select()
      .from(ndwImports)
      .where(eq(ndwImports.status, 'pending'))
      .orderBy(desc(ndwImports.importedAt));
  }

  async approveNdwImport(id: string, userId: string, notificationId: string): Promise<NdwImport> {
    const [updated] = await db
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
    const [updated] = await db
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
    const [created] = await db
      .insert(communicationMessages)
      .values(message)
      .returning();
    return created;
  }

  async getMessagesByNotificationId(notificationId: string): Promise<CommunicationMessage[]> {
    return await db
      .select()
      .from(communicationMessages)
      .where(eq(communicationMessages.notificationId, notificationId))
      .orderBy(desc(communicationMessages.generatedAt));
  }

  async createShortUrl(shortCode: string, documentId: string): Promise<void> {
    await db
      .insert(shortUrls)
      .values({
        shortCode,
        documentId,
      });
  }

  async getDocumentIdByShortCode(shortCode: string): Promise<string | null> {
    const [shortUrl] = await db
      .select()
      .from(shortUrls)
      .where(eq(shortUrls.shortCode, shortCode));
    return shortUrl?.documentId || null;
  }
}

export const storage = new DatabaseStorage();