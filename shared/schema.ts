import { sql } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgTable,
  timestamp,
  varchar,
  text,
  boolean,
  decimal,
  uuid,
  date, // Import date type
} from "drizzle-orm/pg-core";
import { relations, InferSelectModel, InferInsertModel } from "drizzle-orm"; // Import InferSelectModel and InferInsertModel
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table (mandatory for Replit Auth)
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table (supports both Replit Auth and local auth)
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  password: varchar("password"), // For local authentication
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  authProvider: varchar("auth_provider").default("local"), // 'replit' or 'local'
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Road construction notifications/reports
export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  location: varchar("location", { length: 255 }).notNull(),
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date").notNull(),
  workType: varchar("work_type", { length: 255 }).notNull(),
  status: varchar("status", { length: 50 }).default('active'), // active, planned, completed, cancelled, reviewing
  alternativeRoute: text("alternative_route"),
  specialNotes: text("special_notes"),
  emergencyServicesAccess: text("emergency_services_access"),
  whatsappTemplate: text("whatsapp_template"),
  navigationProcessed: boolean("navigation_processed").default(false),
  latitude: decimal("latitude", { precision: 10, scale: 8 }),
  longitude: decimal("longitude", { precision: 11, scale: 8 }),
  source: varchar("source", { length: 50 }).default('manual'), // manual, ndw, ai
  isApproved: boolean("is_approved").default(true),
  createdById: varchar("created_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Documents related to notifications
export const documents = pgTable("documents", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  notificationId: uuid("notification_id").references(() => notifications.id, { onDelete: 'cascade' }),
  name: varchar("name", { length: 255 }).notNull(),
  originalName: varchar("original_name", { length: 255 }).notNull(),
  mimeType: varchar("mime_type", { length: 100 }),
  size: varchar("size", { length: 50 }),
  objectPath: varchar("object_path", { length: 500 }).notNull(),
  uploadedById: varchar("uploaded_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
});

// NDW API import log
export const ndwImports = pgTable("ndw_imports", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  externalId: varchar("external_id", { length: 100 }).notNull(),
  rawData: jsonb("raw_data"),
  status: varchar("status", { length: 50 }).default('pending'), // pending, approved, rejected
  notificationId: uuid("notification_id").references(() => notifications.id),
  reviewedById: varchar("reviewed_by_id").references(() => users.id),
  importedAt: timestamp("imported_at").defaultNow(),
  reviewedAt: timestamp("reviewed_at"),
});

// Melvin API import log
export const melvinImports = pgTable('melvin_imports', {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  externalId: varchar("external_id", { length: 100 }).notNull(),
  rawData: jsonb("raw_data"),
  notificationDraft: jsonb("notification_draft"), // Draft notification data for approval
  isPending: boolean("is_pending").default(true).notNull(), // True if awaiting approval
  status: varchar("status", { length: 50 }).default('pending'), // pending, approved, rejected
  notificationId: uuid("notification_id").references(() => notifications.id),
  reviewedById: varchar("reviewed_by_id").references(() => users.id),
  importedAt: timestamp("imported_at").defaultNow(),
  reviewedAt: timestamp("reviewed_at"),
});

// Communication messages generated
export const communicationMessages = pgTable("communication_messages", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  notificationId: uuid("notification_id").references(() => notifications.id, { onDelete: 'cascade' }),
  message: text("message").notNull(),
  messageType: varchar("message_type", { length: 50 }).default('whatsapp'), // whatsapp, email, export
  generatedAt: timestamp("generated_at").defaultNow(),
});

// Short URLs for sharing
export const shortUrls = pgTable("short_urls", {
  id: uuid("id").defaultRandom().primaryKey(),
  shortCode: varchar("short_code", { length: 10 }).notNull().unique(),
  documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow(),
});

// Manual markers placed on map
export const markers = pgTable("markers", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  notificationId: uuid("notification_id").references(() => notifications.id, { onDelete: 'cascade' }),
  latitude: decimal("latitude", { precision: 10, scale: 8 }).notNull(),
  longitude: decimal("longitude", { precision: 11, scale: 8 }).notNull(),
  description: varchar("description", { length: 255 }).notNull(),
  markerType: varchar("marker_type", { length: 50 }).default('info'), // info, construction, prohibition_start, etc.
  createdById: varchar("created_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Work type categories for dynamic management
export const workTypeCategories = pgTable("work_type_categories", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 255 }).notNull(),
  value: varchar("value", { length: 255 }).notNull().unique(),
  description: varchar("description", { length: 500 }),
  isActive: boolean("is_active").default(true),
  isDefault: boolean("is_default").default(false), // for system defaults that can't be deleted
  createdById: varchar("created_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Todo items for notifications
export const todos = pgTable("todos", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  notificationId: uuid("notification_id").references(() => notifications.id, { onDelete: 'cascade' }).notNull(),
  text: varchar("text", { length: 500 }).notNull(),
  completed: boolean("completed").default(false),
  createdById: varchar("created_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Analytics for tracking page views
export const analytics = pgTable("analytics", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  page: varchar("page", { length: 255 }).notNull(), // e.g., 'public-overview', 'public-notification', 'public-iframe'
  path: varchar("path", { length: 500 }), // full path for detailed tracking
  userAgent: varchar("user_agent", { length: 500 }),
  ipAddress: varchar("ip_address", { length: 45 }), // supports both IPv4 and IPv6
  referer: varchar("referer", { length: 500 }),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
  date: date("date").notNull(), // for easy day-based aggregation
});

export type Analytics = InferSelectModel<typeof analytics>;
export type InsertAnalytics = InferInsertModel<typeof analytics>;


// Define relations
export const notificationsRelations = relations(notifications, ({ many, one }) => ({
  documents: many(documents),
  communicationMessages: many(communicationMessages),
  markers: many(markers),
  todos: many(todos),
  createdBy: one(users, {
    fields: [notifications.createdById],
    references: [users.id],
  }),
  ndwImport: one(ndwImports, {
    fields: [notifications.id],
    references: [ndwImports.notificationId],
  }),
}));

export const documentsRelations = relations(documents, ({ one }) => ({
  notification: one(notifications, {
    fields: [documents.notificationId],
    references: [notifications.id],
  }),
  uploadedBy: one(users, {
    fields: [documents.uploadedById],
    references: [users.id],
  }),
}));

export const ndwImportsRelations = relations(ndwImports, ({ one }) => ({
  notification: one(notifications, {
    fields: [ndwImports.notificationId],
    references: [notifications.id],
  }),
  reviewedBy: one(users, {
    fields: [ndwImports.reviewedById],
    references: [users.id],
  }),
}));

export const melvinImportsRelations = relations(melvinImports, ({ one }) => ({
  notification: one(notifications, {
    fields: [melvinImports.notificationId],
    references: [notifications.id],
  }),
  reviewedBy: one(users, {
    fields: [melvinImports.reviewedById],
    references: [users.id],
  }),
}));

export const communicationMessagesRelations = relations(communicationMessages, ({ one }) => ({
  notification: one(notifications, {
    fields: [communicationMessages.notificationId],
    references: [notifications.id],
  }),
}));

export const markersRelations = relations(markers, ({ one }) => ({
  notification: one(notifications, {
    fields: [markers.notificationId],
    references: [notifications.id],
  }),
  createdBy: one(users, {
    fields: [markers.createdById],
    references: [users.id],
  }),
}));

export const workTypeCategoriesRelations = relations(workTypeCategories, ({ one }) => ({
  createdBy: one(users, {
    fields: [workTypeCategories.createdById],
    references: [users.id],
  }),
}));

export const todosRelations = relations(todos, ({ one }) => ({
  notification: one(notifications, {
    fields: [todos.notificationId],
    references: [notifications.id],
  }),
  createdBy: one(users, {
    fields: [todos.createdById],
    references: [users.id],
  }),
}));

// Insert schemas
export const insertNotificationSchema = createInsertSchema(notifications).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertDocumentSchema = createInsertSchema(documents).omit({
  id: true,
  createdAt: true,
});

export const insertNdwImportSchema = createInsertSchema(ndwImports).omit({
  id: true,
  importedAt: true,
  reviewedAt: true,
});

export const insertMelvinImportSchema = createInsertSchema(melvinImports).omit({
  id: true,
  importedAt: true,
  reviewedAt: true,
});

export const insertCommunicationMessageSchema = createInsertSchema(communicationMessages).omit({
  id: true,
  generatedAt: true,
});

export const insertMarkerSchema = createInsertSchema(markers).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertWorkTypeCategorySchema = createInsertSchema(workTypeCategories).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertTodoSchema = createInsertSchema(todos).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Insert schemas for short URLs
export const insertShortUrlSchema = createInsertSchema(shortUrls);
export const selectShortUrlSchema = createSelectSchema(shortUrls);

// Types
export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;
export type InsertNotification = z.infer<typeof insertNotificationSchema>;
export type Notification = typeof notifications.$inferSelect;
export type InsertDocument = z.infer<typeof insertDocumentSchema>;
export type Document = typeof documents.$inferSelect;
export type InsertNdwImport = z.infer<typeof insertNdwImportSchema>;
export type NdwImport = typeof ndwImports.$inferSelect;
export type InsertMelvinImport = z.infer<typeof insertMelvinImportSchema>;
export type MelvinImport = typeof melvinImports.$inferSelect;
export type InsertCommunicationMessage = z.infer<typeof insertCommunicationMessageSchema>;
export type CommunicationMessage = typeof communicationMessages.$inferSelect;
export type InsertMarker = z.infer<typeof insertMarkerSchema>;
export type Marker = typeof markers.$inferSelect;
export type InsertWorkTypeCategory = z.infer<typeof insertWorkTypeCategorySchema>;
export type WorkTypeCategory = typeof workTypeCategories.$inferSelect;
export type InsertTodo = z.infer<typeof insertTodoSchema>;
export type Todo = typeof todos.$inferSelect;
export type InsertShortUrl = z.infer<typeof insertShortUrlSchema>;
export type ShortUrl = typeof shortUrls.$inferSelect;