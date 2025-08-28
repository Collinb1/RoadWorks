
import nodemailer from 'nodemailer';
import Imap from 'imap';
import { simpleParser } from 'mailparser';
import aiService from './aiService';
import { storage } from './storage';
import { ObjectStorageService } from './objectStorage';
import { InsertNotification } from '@shared/schema';

interface EmailConfig {
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    auth: {
      user: string;
      pass: string;
    };
  };
  imap: {
    host: string;
    port: number;
    tls: boolean;
    user: string;
    password: string;
  };
}

interface SendEmailOptions {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  attachments?: any[];
}

interface IncomingEmail {
  from: string;
  subject?: string;
  text: string;
  html?: string;
  attachments?: any[];
}

interface EmailAttachment {
  content: Buffer;
  contentType: string;
  filename?: string;
  size?: number;
}

class EmailService {
  private transporter: nodemailer.Transporter | null = null;
  private imap: Imap | null = null;
  private isMonitoring = false;
  private monitoringInterval: NodeJS.Timeout | null = null;

  private hasLoggedWarning = false;

  constructor() {
    this.initializeTransporter();
  }

  private dynamicConfig: Partial<EmailConfig> | null = null;

  setConfiguration(config: {
    emailUser?: string;
    emailPass?: string;
    smtpHost?: string;
    smtpPort?: string;
    imapHost?: string;
    imapPort?: string;
  }) {
    // Determine defaults based on email domain
    let defaultSmtpHost = 'smtp.gmail.com';
    let defaultImapHost = 'imap.gmail.com';
    
    const emailUser = config.emailUser || process.env.EMAIL_USER || '';
    if (emailUser && (emailUser.includes('@outlook.') || emailUser.includes('@hotmail.') || emailUser.includes('@live.') || process.env.EXCHANGE_SERVER)) {
      defaultSmtpHost = process.env.EXCHANGE_SERVER || 'smtp-mail.outlook.com';
      defaultImapHost = process.env.EXCHANGE_SERVER || 'imap-mail.outlook.com';
    }
    
    this.dynamicConfig = {
      smtp: {
        host: config.smtpHost || process.env.SMTP_HOST || defaultSmtpHost,
        port: parseInt(config.smtpPort || process.env.SMTP_PORT || '587'),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: emailUser,
          pass: config.emailPass || process.env.EMAIL_PASS || '',
        },
      },
      imap: {
        host: config.imapHost || process.env.IMAP_HOST || defaultImapHost,
        port: parseInt(config.imapPort || process.env.IMAP_PORT || '993'),
        tls: process.env.IMAP_TLS !== 'false',
        user: emailUser,
        password: config.emailPass || process.env.EMAIL_PASS || '',
      },
    };
    
    // Reinitialize transporter with new config
    this.initializeTransporter();
  }

  private getEmailConfig(): EmailConfig {
    // Prioritize environment variables (Replit Secrets) over dynamic config
    const envUser = process.env.EMAIL_USER;
    const envPass = process.env.EMAIL_PASS;
    
    // Determine default servers based on email domain
    let defaultSmtpHost = 'smtp.gmail.com';
    let defaultSmtpPort = '587';
    let defaultImapHost = 'imap.gmail.com';
    let defaultImapPort = '993';
    
    // Set Exchange defaults for common Microsoft domains
    if (envUser && (envUser.includes('@outlook.') || envUser.includes('@hotmail.') || envUser.includes('@live.') || process.env.EXCHANGE_SERVER)) {
      defaultSmtpHost = process.env.EXCHANGE_SERVER || 'smtp-mail.outlook.com';
      defaultSmtpPort = '587';
      defaultImapHost = process.env.EXCHANGE_SERVER || 'imap-mail.outlook.com';
      defaultImapPort = '993';
    }
    
    // If environment variables are set, use them
    if (envUser && envPass) {
      return {
        smtp: {
          host: process.env.SMTP_HOST || defaultSmtpHost,
          port: parseInt(process.env.SMTP_PORT || defaultSmtpPort),
          secure: process.env.SMTP_SECURE === 'true',
          auth: {
            user: envUser,
            pass: envPass,
          },
        },
        imap: {
          host: process.env.IMAP_HOST || defaultImapHost,
          port: parseInt(process.env.IMAP_PORT || defaultImapPort),
          tls: process.env.IMAP_TLS !== 'false',
          user: envUser,
          password: envPass,
        },
      };
    }
    
    // Fall back to dynamic config if no environment variables
    if (this.dynamicConfig) {
      return this.dynamicConfig as EmailConfig;
    }
    
    // Default empty config with smart defaults
    return {
      smtp: {
        host: process.env.SMTP_HOST || defaultSmtpHost,
        port: parseInt(process.env.SMTP_PORT || defaultSmtpPort),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: '',
          pass: '',
        },
      },
      imap: {
        host: process.env.IMAP_HOST || defaultImapHost,
        port: parseInt(process.env.IMAP_PORT || defaultImapPort),
        tls: process.env.IMAP_TLS !== 'false',
        user: '',
        password: '',
      },
    };
  }

  private initializeTransporter() {
    const config = this.getEmailConfig();
    
    if (!config.smtp.auth.user || !config.smtp.auth.pass) {
      if (!this.hasLoggedWarning) {
        console.warn('Email credentials not configured. Set EMAIL_USER and EMAIL_PASS environment variables.');
        this.hasLoggedWarning = true;
      }
      return;
    }

    this.transporter = nodemailer.createTransport(config.smtp);
    
    // Verify connection
    this.transporter.verify((error, success) => {
      if (error) {
        console.error('SMTP connection failed:', error);
      } else {
        console.log('SMTP server is ready to take our messages');
      }
    });
  }

  async sendEmail(options: SendEmailOptions): Promise<{ messageId: string }> {
    if (!this.transporter) {
      throw new Error('Email transporter not initialized. Check email configuration.');
    }

    const config = this.getEmailConfig();
    const mailOptions = {
      from: config.smtp.auth.user,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
      attachments: options.attachments,
    };

    const info = await this.transporter.sendMail(mailOptions);
    console.log('Email sent:', info.messageId);
    
    return { messageId: info.messageId };
  }

  async processIncomingEmail(email: IncomingEmail): Promise<{ notification: any }> {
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

      // Process email content with AI
      const emailContent = email.text || email.html || '';
      const processedData = await aiService.processEmailText(emailContent);

      // If AI determined this is not road work related, don't create notification
      if (!processedData) {
        console.log(`✗ Email from ${email.from} skipped: Geen wegwerkzaamheden met wegafsluitingen gedetecteerd`);
        throw new Error('Email bevat geen informatie over wegwerkzaamheden met wegafsluitingen en wordt daarom geskipt.');
      }

      // Add email metadata to special notes
      let specialNotes = processedData.specialNotes || '';
      if (email.subject) {
        specialNotes = `Email onderwerp: ${email.subject}\nAfzender: ${email.from}\n\n${specialNotes}`;
      } else {
        specialNotes = `Afzender: ${email.from}\n\n${specialNotes}`;
      }

      // Create notification from processed data
      const notification = await storage.createNotification({
        ...processedData,
        specialNotes,
        createdById: null, // Use null for AI-generated notifications
        source: 'email-auto',
        status: 'reviewing', // AI email notifications always need review
        isApproved: false,
      });

      console.log(`✓ Created notification ${notification.id} from email: "${notification.title}" from ${email.from}`);

      // Process attachments if any
      if (email.attachments && email.attachments.length > 0) {
        console.log(`Processing ${email.attachments.length} attachments for notification ${notification.id}`);
        await this.processEmailAttachments(email.attachments, notification.id, defaultUserId);
      }
      
      return { notification };
    } catch (error) {
      console.error('Error processing incoming email:', error);
      throw error;
    }
  }

  async startEmailMonitoring(): Promise<void> {
    if (this.isMonitoring) {
      console.log('Email monitoring is already running');
      return;
    }

    const config = this.getEmailConfig();
    
    if (!config.imap.user || !config.imap.password) {
      throw new Error('IMAP credentials not configured. Set EMAIL_USER and EMAIL_PASS environment variables.');
    }

    console.log('Starting IMAP connection to', config.imap.host, 'port', config.imap.port);

    this.imap = new Imap({
      user: config.imap.user,
      password: config.imap.password,
      host: config.imap.host,
      port: config.imap.port,
      tls: config.imap.tls,
      tlsOptions: { rejectUnauthorized: false },
      authTimeout: 10000,
      connTimeout: 15000,
      keepalive: true,
      debug: console.log,
    });

    return new Promise((resolve, reject) => {
      this.imap!.once('ready', () => {
        console.log('IMAP connection ready');
        this.imap!.openBox('INBOX', false, (err: any) => {
          if (err) {
            console.error('Error opening INBOX:', err);
            reject(err);
            return;
          }
          console.log('INBOX opened successfully');
          this.isMonitoring = true;
          this.startPolling();
          resolve();
        });
      });

      this.imap!.once('error', (err: Error) => {
        console.error('IMAP connection error:', err);
        this.isMonitoring = false;
        reject(err);
      });

      this.imap!.once('end', () => {
        console.log('IMAP connection ended');
        this.isMonitoring = false;
      });

      try {
        this.imap!.connect();
      } catch (error) {
        console.error('Error connecting to IMAP:', error);
        reject(error);
      }
    });
  }

  private startPolling() {
    if (!this.imap || !this.isMonitoring) return;

    // Check for new emails every 60 seconds (reduced frequency to prevent spam)
    this.monitoringInterval = setInterval(async () => {
      try {
        await this.checkForNewEmails();
      } catch (error) {
        console.error('Error checking for new emails:', error);
      }
    }, 60000);

    // Also listen for real-time notifications if supported
    this.imap.on('mail', async () => {
      console.log('New email notification received');
      try {
        await this.checkForNewEmails();
      } catch (error) {
        console.error('Error processing new email notification:', error);
      }
    });
  }

  private processedEmailIds = new Set<string>();

  private async checkForNewEmails(): Promise<void> {
    if (!this.imap || !this.isMonitoring) return;

    return new Promise((resolve, reject) => {
      // Search for unseen emails from the last 7 days
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      
      this.imap!.search(['UNSEEN', ['SINCE', sevenDaysAgo]], (err: any, results: any) => {
        if (err) {
          reject(err);
          return;
        }

        if (!results || results.length === 0) {
          resolve();
          return;
        }

        console.log(`Found ${results.length} new emails`);
        
        const fetch = this.imap!.fetch(results, { 
          bodies: '', 
          markSeen: true, // Mark as seen to prevent reprocessing
          struct: true 
        });
        
        fetch.on('message', (msg: any, seqno: any) => {
          msg.on('body', (stream: any) => {
            simpleParser(stream, async (err: any, parsed: any) => {
              if (err) {
                console.error('Error parsing email:', err);
                return;
              }

              try {
                if (parsed.from && parsed.text) {
                  // Create unique email ID based on messageId, from, subject and content hash
                  const fromText = typeof parsed.from === 'string' ? parsed.from : parsed.from?.text || 'unknown';
                  const contentHash = parsed.text ? parsed.text.substring(0, 50).replace(/\s/g, '') : '';
                  const emailId = `${parsed.messageId || `seq-${seqno}`}-${fromText}-${parsed.subject || 'no-subject'}-${parsed.date?.getTime() || Date.now()}-${contentHash}`;
                  
                  // Skip if already processed
                  if (this.processedEmailIds.has(emailId)) {
                    console.log(`Skipping already processed email: ${emailId}`);
                    return;
                  }
                  
                  // Skip emails older than 7 days
                  const emailDate = parsed.date || new Date();
                  const sevenDaysAgo = new Date();
                  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
                  
                  if (emailDate < sevenDaysAgo) {
                    console.log(`Skipping old email from ${emailDate.toISOString()}: ${parsed.subject}`);
                    return;
                  }

                  // Add to processed set
                  this.processedEmailIds.add(emailId);

                  // Clean up old processed IDs (keep only last 1000)
                  if (this.processedEmailIds.size > 1000) {
                    const idsArray = Array.from(this.processedEmailIds);
                    this.processedEmailIds = new Set(idsArray.slice(-500));
                  }

                  console.log(`Processing new email from ${fromText}: ${parsed.subject}`);
                  console.log(`Email ID: ${emailId}`);

                  await this.processIncomingEmail({
                    from: Array.isArray(parsed.from) ? parsed.from[0].text || '' : parsed.from.text || '',
                    subject: parsed.subject,
                    text: parsed.text,
                    html: parsed.html || undefined,
                    attachments: parsed.attachments || [],
                  });
                }
              } catch (error) {
                console.error('Error processing parsed email:', error);
                // Remove from processed set if processing failed
                if (parsed.messageId) {
                  const emailId = `${parsed.messageId}-${parsed.from}-${parsed.subject}-${parsed.date?.getTime()}`;
                  this.processedEmailIds.delete(emailId);
                }
              }
            });
          });
        });

        fetch.once('end', () => {
          console.log('Email fetch completed');
          resolve();
        });

        fetch.once('error', (err: any) => {
          console.error('Email fetch error:', err);
          reject(err);
        });
      });
    });
  }

  stopEmailMonitoring(): void {
    this.isMonitoring = false;
    
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }

    if (this.imap) {
      this.imap.end();
      this.imap = null;
    }
    
    console.log('Email monitoring stopped');
  }

  getMonitoringStatus() {
    const config = this.getEmailConfig();
    const hasEnvCredentials = !!(process.env.EMAIL_USER && process.env.EMAIL_PASS);
    const hasDynamicCredentials = !!(this.dynamicConfig?.smtp?.auth?.user && this.dynamicConfig?.smtp?.auth?.pass);
    
    return {
      isMonitoring: this.isMonitoring,
      configured: !!(config.smtp.auth.user && config.smtp.auth.pass && config.imap.user && config.imap.password),
      smtpReady: !!this.transporter,
      imapConnected: this.imap?.state === 'authenticated',
      imapState: this.imap?.state || 'disconnected',
      credentialSource: hasEnvCredentials ? 'secrets' : hasDynamicCredentials ? 'web-config' : 'none',
      config: {
        smtpHost: config.smtp.host,
        smtpPort: config.smtp.port,
        imapHost: config.imap.host,
        imapPort: config.imap.port,
        user: config.smtp.auth.user ? '***' + config.smtp.auth.user.slice(-10) : 'Not set',
      }
    };
  }

  // Utility method for testing email configuration
  async testEmailConfiguration(): Promise<{ smtp: boolean; imap: boolean }> {
    const results = { smtp: false, imap: false };
    
    // Test SMTP
    try {
      if (this.transporter) {
        await this.transporter.verify();
        results.smtp = true;
      }
    } catch (error) {
      console.error('SMTP test failed:', error);
    }

    // Test IMAP
    try {
      const config = this.getEmailConfig();
      if (config.imap.user && config.imap.password) {
        const testImap = new Imap(config.imap);
        await new Promise<void>((resolve, reject) => {
          testImap.once('ready', () => {
            testImap.end();
            results.imap = true;
            resolve();
          });
          testImap.once('error', reject);
          testImap.connect();
        });
      }
    } catch (error) {
      console.error('IMAP test failed:', error);
    }

    return results;
  }

  private async processEmailAttachments(attachments: any[], notificationId: string, userId: string): Promise<void> {
    const objectStorageService = new ObjectStorageService();

    for (const attachment of attachments) {
      try {
        // Skip if no content or filename
        if (!attachment.content || !attachment.filename) {
          console.log('Skipping attachment without content or filename');
          continue;
        }

        // Convert content to Buffer if it's not already
        const content = Buffer.isBuffer(attachment.content) 
          ? attachment.content 
          : Buffer.from(attachment.content);

        // Skip very large files (> 50MB)
        if (content.length > 52428800) {
          console.log(`Skipping large attachment: ${attachment.filename} (${content.length} bytes)`);
          continue;
        }

        // Determine mime type
        const mimeType = attachment.contentType || this.getMimeTypeFromFilename(attachment.filename);

        console.log(`Processing attachment: ${attachment.filename} (${content.length} bytes, ${mimeType})`);

        // Upload to object storage
        const uploadResult = await objectStorageService.uploadBuffer({
          buffer: content,
          originalName: attachment.filename,
          mimeType: mimeType,
          size: content.length,
          userId: userId,
        });

        // Create document record
        await storage.createDocument({
          name: attachment.filename,
          originalName: attachment.filename,
          objectPath: uploadResult.objectPath,
          size: content.length.toString(),
          notificationId: notificationId,
          uploadedById: userId,
        });

        console.log(`Successfully saved attachment ${attachment.filename} as document`);

      } catch (error) {
        console.error(`Error processing attachment ${attachment.filename}:`, error);
        // Continue processing other attachments even if one fails
      }
    }
  }

  private getMimeTypeFromFilename(filename: string): string {
    const ext = filename.toLowerCase().split('.').pop();
    const mimeTypes: { [key: string]: string } = {
      'pdf': 'application/pdf',
      'doc': 'application/msword',
      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'xls': 'application/vnd.ms-excel',
      'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'ppt': 'application/vnd.ms-powerpoint',
      'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'txt': 'text/plain',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'zip': 'application/zip',
      'rar': 'application/x-rar-compressed',
    };
    
    return mimeTypes[ext || ''] || 'application/octet-stream';
  }
}

export const emailService = new EmailService();
