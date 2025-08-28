
import { google } from 'googleapis';
import type { Notification } from '@shared/schema';

interface CalendarConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  refreshToken?: string;
}

interface CalendarEvent {
  summary: string;
  description: string;
  start: {
    dateTime: string;
    timeZone: string;
  };
  end: {
    dateTime: string;
    timeZone: string;
  };
  location?: string;
  reminders?: {
    useDefault: boolean;
    overrides?: Array<{
      method: 'email' | 'popup';
      minutes: number;
    }>;
  };
}

class GoogleCalendarService {
  private oauth2Client: any;
  private calendar: any;

  constructor() {
    this.initializeClient();
  }

  private initializeClient() {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || 'urn:ietf:wg:oauth:2.0:oob';

    if (!clientId || !clientSecret) {
      console.warn('Google Calendar credentials not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET environment variables.');
      return;
    }

    this.oauth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
      redirectUri
    );

    // Set refresh token if available
    const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
    if (refreshToken) {
      this.oauth2Client.setCredentials({
        refresh_token: refreshToken
      });
    }

    this.calendar = google.calendar({ version: 'v3', auth: this.oauth2Client });
  }

  // Generate authorization URL for initial setup
  generateAuthUrl(): string {
    if (!this.oauth2Client) {
      throw new Error('Google Calendar client not initialized');
    }

    const scopes = [
      'https://www.googleapis.com/auth/calendar',
      'https://www.googleapis.com/auth/calendar.events'
    ];

    return this.oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
    });
  }

  // Exchange authorization code for tokens
  async getTokens(code: string): Promise<any> {
    if (!this.oauth2Client) {
      throw new Error('Google Calendar client not initialized');
    }

    const { tokens } = await this.oauth2Client.getToken(code);
    this.oauth2Client.setCredentials(tokens);
    return tokens;
  }

  // Set credentials manually
  setCredentials(tokens: any) {
    if (!this.oauth2Client) {
      throw new Error('Google Calendar client not initialized');
    }
    this.oauth2Client.setCredentials(tokens);
  }

  private formatNotificationForCalendar(notification: Notification): CalendarEvent {
    const startDate = new Date(notification.startDate);
    const endDate = new Date(notification.endDate);
    
    // Ensure valid dates
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      throw new Error('Invalid start or end date');
    }

    const description = `
Beschrijving: ${notification.description || 'Geen beschrijving beschikbaar'}

Locatie: ${notification.location}
Type werk: ${notification.workType}
Status: ${notification.status || 'Actief'}

${notification.alternativeRoute ? `Alternatieve route: ${notification.alternativeRoute}\n` : ''}
${notification.specialNotes ? `Bijzonderheden: ${notification.specialNotes}\n` : ''}
${notification.emergencyServicesAccess ? `Hulpdiensten: ${notification.emergencyServicesAccess}\n` : ''}

Bron: Wegbeheer Meldingen App
    `.trim();

    return {
      summary: `🚧 ${notification.title}`,
      description,
      location: notification.location,
      start: {
        dateTime: startDate.toISOString(),
        timeZone: 'Europe/Amsterdam',
      },
      end: {
        dateTime: endDate.toISOString(),
        timeZone: 'Europe/Amsterdam',
      },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'email', minutes: 24 * 60 }, // 1 day before
          { method: 'popup', minutes: 60 }, // 1 hour before
        ],
      },
    };
  }

  async createEvent(notification: Notification, calendarId: string = 'primary'): Promise<any> {
    if (!this.calendar) {
      throw new Error('Google Calendar not initialized');
    }

    try {
      const event = this.formatNotificationForCalendar(notification);
      
      const response = await this.calendar.events.insert({
        calendarId,
        resource: event,
      });

      console.log(`Calendar event created: ${response.data.htmlLink}`);
      return response.data;
    } catch (error) {
      console.error('Error creating calendar event:', error);
      throw error;
    }
  }

  async updateEvent(eventId: string, notification: Notification, calendarId: string = 'primary'): Promise<any> {
    if (!this.calendar) {
      throw new Error('Google Calendar not initialized');
    }

    try {
      const event = this.formatNotificationForCalendar(notification);
      
      const response = await this.calendar.events.update({
        calendarId,
        eventId,
        resource: event,
      });

      console.log(`Calendar event updated: ${response.data.htmlLink}`);
      return response.data;
    } catch (error) {
      console.error('Error updating calendar event:', error);
      throw error;
    }
  }

  async deleteEvent(eventId: string, calendarId: string = 'primary'): Promise<void> {
    if (!this.calendar) {
      throw new Error('Google Calendar not initialized');
    }

    try {
      await this.calendar.events.delete({
        calendarId,
        eventId,
      });

      console.log(`Calendar event deleted: ${eventId}`);
    } catch (error) {
      console.error('Error deleting calendar event:', error);
      throw error;
    }
  }

  async listCalendars(): Promise<any[]> {
    if (!this.calendar) {
      throw new Error('Google Calendar not initialized');
    }

    try {
      const response = await this.calendar.calendarList.list();
      return response.data.items || [];
    } catch (error) {
      console.error('Error listing calendars:', error);
      throw error;
    }
  }

  isConfigured(): boolean {
    return !!(
      process.env.GOOGLE_CLIENT_ID && 
      process.env.GOOGLE_CLIENT_SECRET && 
      (process.env.GOOGLE_REFRESH_TOKEN || this.oauth2Client?.credentials?.refresh_token)
    );
  }

  getConfigurationStatus() {
    return {
      hasClientId: !!process.env.GOOGLE_CLIENT_ID,
      hasClientSecret: !!process.env.GOOGLE_CLIENT_SECRET,
      hasRefreshToken: !!(process.env.GOOGLE_REFRESH_TOKEN || this.oauth2Client?.credentials?.refresh_token),
      isConfigured: this.isConfigured(),
    };
  }
}

export const googleCalendarService = new GoogleCalendarService();
