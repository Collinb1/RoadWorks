
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import validator from 'validator';
import type { Express, Request, Response, NextFunction } from 'express';
import { storage } from './storage';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-this';
const JWT_EXPIRES_IN = '7d';

export interface AuthRequest extends Request {
  userId?: string;
}

// Middleware to verify JWT token
export const authenticateToken = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ message: 'Access token required' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    req.userId = decoded.userId;
    
    // Verify user still exists
    const user = await storage.getUserById(decoded.userId);
    if (!user) {
      return res.status(401).json({ message: 'User not found' });
    }
    
    next();
  } catch (error) {
    return res.status(403).json({ message: 'Invalid or expired token' });
  }
};

export function setupLocalAuth(app: Express) {
  // Register endpoint
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const { email, password, firstName, lastName } = req.body;

      // Validation
      if (!email || !password || !firstName || !lastName) {
        return res.status(400).json({ 
          message: 'Email, wachtwoord, voornaam en achternaam zijn verplicht' 
        });
      }

      if (!validator.isEmail(email)) {
        return res.status(400).json({ message: 'Ongeldig email adres' });
      }

      if (password.length < 6) {
        return res.status(400).json({ 
          message: 'Wachtwoord moet minimaal 6 karakters lang zijn' 
        });
      }

      // Check if user already exists
      const existingUser = await storage.getUserByEmail(email);
      if (existingUser) {
        return res.status(400).json({ 
          message: 'Email adres is al in gebruik' 
        });
      }

      // Hash password
      const saltRounds = 10;
      const hashedPassword = await bcrypt.hash(password, saltRounds);

      // Create user
      const newUser = await storage.createLocalUser({
        email: email.toLowerCase(),
        password: hashedPassword,
        firstName,
        lastName
      });

      // Generate JWT token
      const token = jwt.sign(
        { userId: newUser.id, email: newUser.email },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRES_IN }
      );

      // Return user data without password
      const { password: _, ...userWithoutPassword } = newUser;
      
      res.status(201).json({
        message: 'Account succesvol aangemaakt',
        user: userWithoutPassword,
        token
      });

    } catch (error) {
      console.error('Registration error:', error);
      res.status(500).json({ message: 'Server fout bij registratie' });
    }
  });

  // Login endpoint
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({ 
          message: 'Email en wachtwoord zijn verplicht' 
        });
      }

      // Find user
      const user = await storage.getUserByEmail(email.toLowerCase());
      if (!user || !user.password) {
        return res.status(401).json({ 
          message: 'Ongeldig email adres of wachtwoord' 
        });
      }

      // Verify password
      const isValidPassword = await bcrypt.compare(password, user.password);
      if (!isValidPassword) {
        return res.status(401).json({ 
          message: 'Ongeldig email adres of wachtwoord' 
        });
      }

      // Generate JWT token
      const token = jwt.sign(
        { userId: user.id, email: user.email },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRES_IN }
      );

      // Return user data without password
      const { password: _, ...userWithoutPassword } = user;

      res.json({
        message: 'Succesvol ingelogd',
        user: userWithoutPassword,
        token
      });

    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ message: 'Server fout bij inloggen' });
    }
  });

  // Get current user endpoint - handles both authenticated and unauthenticated requests
  app.get('/api/auth/me', async (req: Request, res: Response) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    // If no token provided, return unauthenticated status
    if (!token) {
      return res.status(401).json({ message: 'Not authenticated' });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      
      // Verify user still exists
      const user = await storage.getUserById(decoded.userId);
      if (!user) {
        return res.status(401).json({ message: 'User not found' });
      }

      const { password: _, ...userWithoutPassword } = user;
      res.json(userWithoutPassword);
    } catch (error) {
      return res.status(401).json({ message: 'Invalid or expired token' });
    }
  });

  // Change password endpoint
  app.post('/api/auth/change-password', authenticateToken, async (req: AuthRequest, res: Response) => {
    try {
      const { currentPassword, newPassword } = req.body;

      if (!currentPassword || !newPassword) {
        return res.status(400).json({ 
          message: 'Huidig wachtwoord en nieuw wachtwoord zijn verplicht' 
        });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ 
          message: 'Nieuw wachtwoord moet minimaal 6 karakters lang zijn' 
        });
      }

      const user = await storage.getUserById(req.userId!);
      if (!user || !user.password) {
        return res.status(404).json({ message: 'Gebruiker niet gevonden' });
      }

      // Verify current password
      const isValidPassword = await bcrypt.compare(currentPassword, user.password);
      if (!isValidPassword) {
        return res.status(401).json({ message: 'Huidig wachtwoord is onjuist' });
      }

      // Hash new password
      const saltRounds = 10;
      const hashedNewPassword = await bcrypt.hash(newPassword, saltRounds);

      // Update password
      await storage.updateUserPassword(req.userId!, hashedNewPassword);

      res.json({ message: 'Wachtwoord succesvol gewijzigd' });

    } catch (error) {
      console.error('Change password error:', error);
      res.status(500).json({ message: 'Server fout bij wijzigen wachtwoord' });
    }
  });
}
