# Overview

This is a Dutch road management web application (Wegbeheer Meldingen) designed for managing road construction notifications and disruptions. The system enables users to input road work information with associated documents, provides AI-powered text processing for automated data extraction, displays interactive maps, integrates with the NDW Melvin API for external traffic data, and generates various output formats including PDF reports and mobile-friendly feeds. The application is built for both desktop and mobile use with a focus on vertical narrowcasting compatibility and efficient workflow management.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **React with TypeScript**: Single-page application using React 18 with TypeScript for type safety
- **UI Framework**: shadcn/ui components built on Radix UI primitives with Tailwind CSS for styling
- **Routing**: Client-side routing using Wouter for lightweight navigation
- **State Management**: TanStack Query (React Query) for server state management and caching
- **Form Handling**: React Hook Form with Zod validation for type-safe form management
- **Responsive Design**: Mobile-first approach with dedicated mobile navigation and layout components

## Backend Architecture
- **Express.js Server**: Node.js backend with Express framework using ES modules
- **TypeScript**: Full TypeScript support across the entire backend
- **Authentication**: Replit-based OIDC authentication with session management
- **Database Layer**: Drizzle ORM with PostgreSQL using Neon serverless database
- **File Storage**: Google Cloud Storage integration with custom ACL (Access Control List) system
- **API Design**: RESTful API endpoints with proper error handling and middleware

## Database Design
- **ORM**: Drizzle ORM for type-safe database operations and migrations
- **Schema Structure**: 
  - Users table for authentication (required for Replit Auth)
  - Notifications table for road work reports with geolocation support
  - Documents table for file attachments with cloud storage references
  - NDW imports table for external API data processing
  - Communication messages table for message templates and history
  - Sessions table for authentication session storage

## Authentication & Authorization
- **Replit Auth**: Integrated OIDC authentication using Replit's identity provider
- **Session Management**: PostgreSQL-backed session storage with configurable TTL
- **Object ACL**: Custom access control system for document sharing and permissions
- **Route Protection**: Middleware-based authentication checks for API endpoints

## External Integrations
- **AI Processing**: OpenAI GPT-4o integration for intelligent text analysis and structured data extraction
- **NDW Melvin API**: Integration with Dutch National Data Warehouse for traffic event data
- **Map Services**: Interactive mapping functionality for location selection and visualization
- **PDF Generation**: Server-side PDF creation using PDFKit for report generation
- **File Upload**: Direct-to-cloud file upload with presigned URLs and progress tracking

## Key Design Patterns
- **API-First Design**: Clear separation between frontend and backend with REST API
- **Service Layer Pattern**: Dedicated service classes for AI, NDW, PDF, and object storage operations
- **Error Boundary Pattern**: Comprehensive error handling with user-friendly error messages
- **Progressive Enhancement**: Mobile-responsive design that works across all device types
- **Type Safety**: End-to-end TypeScript with shared schema definitions between client and server

# External Dependencies

## Core Framework Dependencies
- **@neondatabase/serverless**: Serverless PostgreSQL database connection for Neon
- **drizzle-orm & drizzle-kit**: Type-safe ORM and database migration toolkit
- **express**: Web application framework for Node.js backend
- **react & react-dom**: Frontend UI library and DOM renderer
- **vite**: Build tool and development server for frontend assets

## Authentication & Security
- **openid-client**: OpenID Connect client for Replit authentication
- **passport**: Authentication middleware for Express
- **express-session**: Session management middleware
- **connect-pg-simple**: PostgreSQL session store adapter

## UI & Styling
- **@radix-ui/***: Comprehensive set of UI primitives for accessible components
- **tailwindcss**: Utility-first CSS framework for styling
- **class-variance-authority**: Utility for creating component variants
- **lucide-react**: Icon library for consistent iconography

## Data Processing & APIs
- **openai**: Official OpenAI API client for GPT-4o integration
- **@tanstack/react-query**: Data fetching and caching library for React
- **react-hook-form**: Forms library with validation support
- **zod**: Schema validation library for runtime type checking

## File Handling & Storage
- **@google-cloud/storage**: Google Cloud Storage client for file operations
- **@uppy/core & @uppy/aws-s3**: File upload components with cloud storage support
- **pdfkit**: PDF generation library for server-side document creation

## Development & Build Tools
- **tsx**: TypeScript execution environment for development
- **esbuild**: Fast JavaScript bundler for production builds
- **@replit/vite-plugin-***: Replit-specific development tools and error handling