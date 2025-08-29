
import type { Notification } from '@shared/schema';
import { storage } from './storage';

interface CalendarEvent {
  uid: string;
  summary: string;
  description: string;
  dtStart: string;
  dtEnd: string;
  location?: string;
  status: string;
  created: string;
  lastModified: string;
}

class CalendarFeedService {
  private formatDateForICS(date: Date): string {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z/, 'Z');
  }

  private escapeICSText(text: string): string {
    return text
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '');
  }

  private formatNotificationForICS(notification: Notification): CalendarEvent {
    const startDate = new Date(notification.startDate);
    const endDate = new Date(notification.endDate);
    const createdDate = notification.createdAt ? new Date(notification.createdAt) : new Date();

    const description = [
      `Beschrijving: ${notification.description || 'Geen beschrijving beschikbaar'}`,
      `Type werk: ${notification.workType}`,
      `Status: ${notification.status || 'Actief'}`,
      notification.alternativeRoute ? `Alternatieve route: ${notification.alternativeRoute}` : '',
      notification.specialNotes ? `Bijzonderheden: ${notification.specialNotes}` : '',
      notification.emergencyServicesAccess ? `Hulpdiensten: ${notification.emergencyServicesAccess}` : '',
      '',
      'Bron: Wegbeheer Meldingen App'
    ].filter(Boolean).join('\\n');

    return {
      uid: `${notification.id}@wegbeheer-meldingen`,
      summary: this.escapeICSText(`🚧 ${notification.title}`),
      description: this.escapeICSText(description),
      dtStart: this.formatDateForICS(startDate),
      dtEnd: this.formatDateForICS(endDate),
      location: notification.location ? this.escapeICSText(notification.location) : undefined,
      status: notification.status === 'active' ? 'CONFIRMED' : 'CANCELLED',
      created: this.formatDateForICS(createdDate),
      lastModified: this.formatDateForICS(createdDate),
    };
  }

  private generateICSContent(events: CalendarEvent[]): string {
    const icsLines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Wegbeheer Meldingen//Wegbeheer Calendar Feed//NL',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Wegbeheer Meldingen',
      'X-WR-CALDESC:Actuele wegwerkzaamheden en verkeersmeldingen',
      'X-WR-TIMEZONE:Europe/Amsterdam',
    ];

    events.forEach(event => {
      icsLines.push(
        'BEGIN:VEVENT',
        `UID:${event.uid}`,
        `DTSTART:${event.dtStart}`,
        `DTEND:${event.dtEnd}`,
        `SUMMARY:${event.summary}`,
        `DESCRIPTION:${event.description}`,
        event.location ? `LOCATION:${event.location}` : '',
        `STATUS:${event.status}`,
        `CREATED:${event.created}`,
        `LAST-MODIFIED:${event.lastModified}`,
        'TRANSP:OPAQUE',
        'END:VEVENT'
      );
    });

    icsLines.push('END:VCALENDAR');

    return icsLines.filter(Boolean).join('\r\n');
  }

  async generateActiveFeed(): Promise<string> {
    const notifications = await storage.getNotifications();
    
    // Filter for active notifications that haven't ended yet
    const now = new Date();
    const activeNotifications = notifications.filter(notification => 
      notification.status === 'active' && 
      notification.endDate && 
      new Date(notification.endDate) >= now
    );

    const events = activeNotifications.map(notification => 
      this.formatNotificationForICS(notification)
    );

    return this.generateICSContent(events);
  }

  async generateAllFeed(): Promise<string> {
    const notifications = await storage.getNotifications();
    
    const events = notifications.map(notification => 
      this.formatNotificationForICS(notification)
    );

    return this.generateICSContent(events);
  }

  async generateUpcomingFeed(days: number = 7): Promise<string> {
    const notifications = await storage.getNotifications();
    
    const now = new Date();
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + days);

    const upcomingNotifications = notifications.filter(notification => {
      const startDate = new Date(notification.startDate);
      return startDate >= now && startDate <= futureDate;
    });

    const events = upcomingNotifications.map(notification => 
      this.formatNotificationForICS(notification)
    );

    return this.generateICSContent(events);
  }
}

export const calendarFeedService = new CalendarFeedService();
