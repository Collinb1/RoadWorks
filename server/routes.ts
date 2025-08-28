import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { Database } from 'sqlite';
import DatabaseSqlite from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { eq, and, isNotNull, desc, lt, gte } from 'drizzle-orm/expressions';
import type { Request, Response } from 'hono';
import { cors } from 'hono/cors';

// Drizzle schema for notifications
import { notificationsTable, Notification } from './db/schema';

// Function to initialize the database
async function initializeDatabase(): Promise<Database> {
  const db = new DatabaseSqlite('database.db');
  // Run migrations if they exist
  // db.exec('DROP TABLE IF EXISTS notifications;'); // Uncomment for testing purposes
  // await migrate(drizzle(db), { migrationsFolder: './drizzle' }); // Uncomment if you have migrations
  return db;
}

// Initialize the database and get the ORM instance
const db = drizzle(new DatabaseSqlite('database.db'));

// Drizzle schema for notifications
// import { notificationsTable, Notification } from './db/schema'; // Already imported

// Function to register routes
export async function registerRoutes(app: Hono<any, any, any>) {
  app.use(cors()); // Enable CORS for all routes

  // Helper function to get base URL
  const getBaseUrl = (c: Request) => `${c.protocol}://${c.req.header('host')}`;

  // API Endpoint to get all notifications
  app.get('/api/notifications', async (c) => {
    try {
      const notifications = await db
        .select()
        .from(notificationsTable)
        .orderBy(desc(notificationsTable.createdAt));
      return c.json(notifications);
    } catch (error) {
      console.error('Error fetching notifications:', error);
      throw new HTTPException(500, { message: 'Failed to fetch notifications' });
    }
  });

  // API Endpoint to get a single notification by ID
  app.get('/api/notifications/:id', async (c) => {
    const id = c.req.param('id');
    try {
      const notification = await db
        .select()
        .from(notificationsTable)
        .where(eq(notificationsTable.id, id));

      if (notification.length === 0) {
        throw new HTTPException(404, { message: 'Notification not found' });
      }
      return c.json(notification[0]);
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      console.error(`Error fetching notification with id ${id}:`, error);
      throw new HTTPException(500, { message: 'Failed to fetch notification' });
    }
  });

  // API Endpoint to create a new notification
  app.post('/api/notifications', async (c) => {
    try {
      const body = await c.req.json<{
        title: string;
        location?: string;
        startDate?: string;
        endDate?: string;
        description?: string;
        alternativeRoute?: string;
        emergencyServicesAccess?: 'wel' | 'niet';
        coordinates?: string | object;
      }>();

      // Validate required fields
      if (!body.title) {
        throw new HTTPException(400, { message: 'Title is required' });
      }

      const newNotification: Notification = {
        id: crypto.randomUUID(),
        title: body.title,
        location: body.location || null,
        startDate: body.startDate ? new Date(body.startDate) : null,
        endDate: body.endDate ? new Date(body.endDate) : null,
        description: body.description || null,
        alternativeRoute: body.alternativeRoute || null,
        emergencyServicesAccess: body.emergencyServicesAccess || 'wel',
        coordinates: body.coordinates ? JSON.stringify(body.coordinates) : null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await db.insert(notificationsTable).values(newNotification);
      return c.json(newNotification, 201);
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      console.error('Error creating notification:', error);
      throw new HTTPException(500, { message: 'Failed to create notification' });
    }
  });

  // API Endpoint to update a notification by ID
  app.put('/api/notifications/:id', async (c) => {
    const id = c.req.param('id');
    try {
      const body = await c.req.json<{
        title?: string;
        location?: string;
        startDate?: string;
        endDate?: string;
        description?: string;
        alternativeRoute?: string;
        emergencyServicesAccess?: 'wel' | 'niet';
        coordinates?: string | object;
      }>();

      const updatedNotificationData = {
        ...body,
        startDate: body.startDate ? new Date(body.startDate) : undefined,
        endDate: body.endDate ? new Date(body.endDate) : undefined,
        coordinates: body.coordinates ? JSON.stringify(body.coordinates) : undefined,
        updatedAt: new Date(),
      };

      // Remove undefined values to avoid overwriting existing data with null
      Object.keys(updatedNotificationData).forEach(key => {
        if (updatedNotificationData[key as keyof typeof updatedNotificationData] === undefined) {
          delete updatedNotificationData[key as keyof typeof updatedNotificationData];
        }
      });


      await db
        .update(notificationsTable)
        .set(updatedNotificationData)
        .where(eq(notificationsTable.id, id));

      // Fetch the updated notification to return
      const updatedNotification = await db
        .select()
        .from(notificationsTable)
        .where(eq(notificationsTable.id, id));

      if (updatedNotification.length === 0) {
        throw new HTTPException(404, { message: 'Notification not found after update' });
      }

      return c.json(updatedNotification[0]);
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      console.error(`Error updating notification with id ${id}:`, error);
      throw new HTTPException(500, { message: 'Failed to update notification' });
    }
  });

  // API Endpoint to delete a notification by ID
  app.delete('/api/notifications/:id', async (c) => {
    const id = c.req.param('id');
    try {
      await db.delete(notificationsTable).where(eq(notificationsTable.id, id));
      return c.json({ message: 'Notification deleted successfully' });
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      console.error(`Error deleting notification with id ${id}:`, error);
      throw new HTTPException(500, { message: 'Failed to delete notification' });
    }
  });

  // Public endpoint to serve notification details
  app.get('/public/notification/:id', async (c) => {
    const id = c.req.param('id');
    try {
      const notification = await db
        .select()
        .from(notificationsTable)
        .where(eq(notificationsTable.id, id));

      if (notification.length === 0) {
        throw new HTTPException(404, { message: 'Notification not found' });
      }

      const notificationData = notification[0];
      const coordinates = notificationData.coordinates
        ? JSON.parse(notificationData.coordinates)
        : null;

      // Generate a simplified HTML response or redirect to a web view
      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>${notificationData.title || 'Notification'}</title>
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
          <h1>${notificationData.title || 'No Title'}</h1>
          <p>${notificationData.description || 'No description available.'}</p>
          <div class="details">
            <p><span class="label">Location:</span> ${notificationData.location || 'N/A'}</p>
            <p><span class="label">Start Date:</span> ${notificationData.startDate ? new Date(notificationData.startDate).toLocaleString() : 'N/A'}</p>
            <p><span class="label">End Date:</span> ${notificationData.endDate ? new Date(notificationData.endDate).toLocaleString() : 'N/A'}</p>
            <p><span class="label">Emergency Services Access:</span> ${notificationData.emergencyServicesAccess || 'N/A'}</p>
            ${coordinates ? `<p><span class="label">Coordinates:</span> ${JSON.stringify(coordinates)}</p>` : ''}
          </div>
        </body>
        </html>
      `;
      return c.html(html);
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      console.error(`Error serving public notification with id ${id}:`, error);
      throw new HTTPException(500, { message: 'Failed to serve notification' });
    }
  });

  // Public endpoint to serve WhatsApp message
  app.get('/public/whatsapp/:id', async (c) => {
    const id = c.req.param('id');
    try {
      const notification = await db
        .select()
        .from(notificationsTable)
        .where(eq(notificationsTable.id, id));

      if (notification.length === 0) {
        throw new HTTPException(404, { message: 'Notification not found' });
      }

      const notificationData = notification[0];
      const message = `
        🚨 ${notificationData.title || 'Urgent Notification'} 🚨

        Details: ${notificationData.description || 'See details via the app.'}
        Location: ${notificationData.location || 'N/A'}
        ${notificationData.startDate ? `Start: ${new Date(notificationData.startDate).toLocaleString()}\n` : ''}
        ${notificationData.endDate ? `End: ${new Date(notificationData.endDate).toLocaleString()}\n` : ''}
        Emergency Access: ${notificationData.emergencyServicesAccess || 'N/A'}
      `;

      // Redirect to WhatsApp with the pre-filled message
      // Using a generic WhatsApp link that opens the app
      const whatsappUrl = `whatsapp://send?text=${encodeURIComponent(message)}`;
      return c.redirect(whatsappUrl, 302);

    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      console.error(`Error generating WhatsApp message for id ${id}:`, error);
      throw new HTTPException(500, { message: 'Failed to generate WhatsApp message' });
    }
  });

  // Public endpoint to serve plain WhatsApp message text
  app.get('/public/whatsapp/:id/plain', async (c) => {
    const id = c.req.param('id');
    try {
      const notification = await db
        .select()
        .from(notificationsTable)
        .where(eq(notificationsTable.id, id));

      if (notification.length === 0) {
        throw new HTTPException(404, { message: 'Notification not found' });
      }

      const notificationData = notification[0];
      const message = `
        🚨 ${notificationData.title || 'Urgent Notification'} 🚨

        Details: ${notificationData.description || 'See details via the app.'}
        Location: ${notificationData.location || 'N/A'}
        ${notificationData.startDate ? `Start: ${new Date(notificationData.startDate).toLocaleString()}\n` : ''}
        ${notificationData.endDate ? `End: ${new Date(notificationData.endDate).toLocaleString()}\n` : ''}
        Emergency Access: ${notificationData.emergencyServicesAccess || 'N/A'}
      `;

      return c.text(message);

    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      console.error(`Error generating plain WhatsApp message for id ${id}:`, error);
      throw new HTTPException(500, { message: 'Failed to generate plain WhatsApp message' });
    }
  });


  // Scriptable iPhone optimized endpoint
  app.get("/api/feeds/scriptable", async (c: Request, res: Response) => {
    try {
      const notifications = await db
        .select()
        .from(notificationsTable)
        .where(
          and(
            isNotNull(notificationsTable.startDate),
            gte(notificationsTable.endDate, new Date())
          )
        )
        .orderBy(desc(notificationsTable.createdAt));

      const scriptableData = notifications.map(notification => {
        const coordinates = notification.coordinates
          ? (typeof notification.coordinates === 'string'
              ? JSON.parse(notification.coordinates)
              : notification.coordinates)
          : null;

        return {
          id: notification.id,
          title: notification.title || '',
          location: notification.location || '',
          startDate: notification.startDate?.toISOString() || '',
          endDate: notification.endDate?.toISOString() || '',
          description: notification.description || '',
          alternativeRoute: notification.alternativeRoute || '',
          emergencyServicesAccess: notification.emergencyServicesAccess || 'wel',
          coordinates: coordinates,
          publicUrl: `${c.protocol}://${c.req.header('host')}/public/notification/${notification.id}`,
          whatsappUrl: `${c.protocol}://${c.req.header('host')}/public/whatsapp/${notification.id}`,
          whatsappPlainUrl: `${c.protocol}://${c.req.header('host')}/public/whatsapp/${notification.id}/plain`,
          createdAt: notification.createdAt?.toISOString() || ''
        };
      });

      // Scriptable-vriendelijke response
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

      c.res.headers.set('Content-Type', 'application/json; charset=utf-8');
      c.res.headers.set('Access-Control-Allow-Origin', '*');
      return c.json(response);
    } catch (error) {
      console.error('Scriptable feed error:', error);
      return c.json({
        success: false,
        error: 'Failed to fetch notifications for Scriptable',
        generated_at: new Date().toISOString()
      }, 500);
    }
  });

  // iPhone JSON feeds
  app.get("/api/feeds/iphone", async (c: Request, res: Response) => {
    // Existing logic for /api/feeds/iphone if needed, or this can be removed if /api/feeds/scriptable supersedes it.
    // For now, let's return a simple message indicating it's deprecated or handled by the new endpoint.
    return c.json({ message: "This endpoint is now handled by /api/feeds/scriptable. Please update your shortcuts." });
  });

  // Scriptable tomorrow feed
  app.get("/api/feeds/scriptable/tomorrow", async (c: Request, res: Response) => {
    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(0, 0, 0, 0);

      const dayAfterTomorrow = new Date(tomorrow);
      dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 1);

      const notifications = await db
        .select()
        .from(notificationsTable)
        .where(
          and(
            isNotNull(notificationsTable.startDate),
            gte(notificationsTable.startDate, tomorrow),
            lt(notificationsTable.startDate, dayAfterTomorrow)
          )
        )
        .orderBy(desc(notificationsTable.createdAt));

      const scriptableData = notifications.map(notification => {
        const coordinates = notification.coordinates
          ? (typeof notification.coordinates === 'string'
              ? JSON.parse(notification.coordinates)
              : notification.coordinates)
          : null;

        return {
          id: notification.id,
          title: notification.title || '',
          location: notification.location || '',
          startDate: notification.startDate?.toISOString() || '',
          endDate: notification.endDate?.toISOString() || '',
          description: notification.description || '',
          alternativeRoute: notification.alternativeRoute || '',
          emergencyServicesAccess: notification.emergencyServicesAccess || 'wel',
          coordinates: coordinates,
          publicUrl: `${c.protocol}://${c.req.header('host')}/public/notification/${notification.id}`,
          whatsappUrl: `${c.protocol}://${c.req.header('host')}/public/whatsapp/${notification.id}`,
          whatsappPlainUrl: `${c.protocol}://${c.req.header('host')}/public/whatsapp/${notification.id}/plain`,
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

      c.res.headers.set('Content-Type', 'application/json; charset=utf-8');
      c.res.headers.set('Access-Control-Allow-Origin', '*');
      return c.json(response);
    } catch (error) {
      console.error('Scriptable tomorrow feed error:', error);
      return c.json({
        success: false,
        error: 'Failed to fetch tomorrow notifications for Scriptable',
        generated_at: new Date().toISOString()
      }, 500);
    }
  });

  // Tomorrow's iPhone feed
  app.get("/api/feeds/iphone/tomorrow", async (c: Request, res: Response) => {
    // Existing logic for /api/feeds/iphone/tomorrow if needed, or this can be removed.
    return c.json({ message: "This endpoint is now handled by /api/feeds/scriptable/tomorrow. Please update your shortcuts." });
  });

  // Catch-all for unmatched routes
  app.notFound((c) => c.json({ message: 'Not Found' }, 404));

  return app;
}

// Main application setup (example of how you might use registerRoutes)
const app = new Hono();

// Call registerRoutes to add all defined routes to the Hono app
registerRoutes(app);

// Export the Hono app instance
export default app;