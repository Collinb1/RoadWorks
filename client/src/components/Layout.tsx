import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useIsMobile } from "@/hooks/use-mobile";
import { useLocation } from "wouter";
import logoImage from "@assets/IMG_0009_1756028454690.png";
import { useCallback } from "react";

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const { user, isLoading, isAuthenticated } = useAuth();
  const isMobile = useIsMobile();
  const [, setLocation] = useLocation();

  const handleLogin = () => {
    window.location.href = '/api/login';
  };

  const handleLogout = () => {
    window.location.href = '/api/logout';
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-lg">Laden...</div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <img 
              src={logoImage} 
              alt="RAV Logo" 
              className="h-16 w-auto mx-auto mb-4"
            />
            <CardTitle>Wegbeheer Meldingen</CardTitle>
            <p className="text-gray-600">Log in om door te gaan</p>
          </CardHeader>
          <CardContent>
            <Button 
              onClick={handleLogin}
              className="w-full"
              size="lg"
            >
              Inloggen met Replit
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            {/* Logo and Title */}
            <div className="flex items-center space-x-4">
              <img 
                src={logoImage} 
                alt="RAV Logo" 
                className="h-10 w-auto"
              />
              <div>
                <h1 className="text-xl font-bold text-gray-900">Wegbeheer</h1>
                <p className="text-sm text-gray-600">Meldingen Systeem</p>
              </div>
            </div>

            {/* User Menu */}
            <div className="flex items-center space-x-4">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="relative h-8 w-8 rounded-full">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={user?.profileImageUrl} alt={user?.firstName} />
                      <AvatarFallback>
                        {user?.firstName?.[0]}{user?.lastName?.[0]}
                      </AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="end" forceMount>
                  <div className="flex flex-col space-y-1 p-2">
                    <p className="text-sm font-medium leading-none">
                      {user?.firstName} {user?.lastName}
                    </p>
                    <p className="text-xs leading-none text-muted-foreground">
                      {user?.email}
                    </p>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout}>
                    Uitloggen
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const { user = null } = useAuth();
  const isMobile = useIsMobile();
  const [location, setLocation] = useLocation();

  const navigationItems = [
    { path: "/", label: "Dashboard", icon: "fas fa-tachometer-alt" },
    { path: "/new", label: "Nieuwe Melding", icon: "fas fa-plus" },
    { path: "/map", label: "Kaart", icon: "fas fa-map" },
    { path: "/documents", label: "Documenten", icon: "fas fa-file-alt" },
    { path: "/ndw-import", label: "NDW Import", icon: "fas fa-cloud-download-alt" },
  ];

  const isActivePath = (path: string) => {
    if (path === "/" && location === "/") return true;
    if (path !== "/" && location.startsWith(path)) return true;
    return false;
  };

  const handleNavigation = (path: string) => {
    setLocation(path);
  };

  if (isMobile) {
    return (
      <div className="min-h-screen bg-gray-50 pb-16">
        {/* Mobile Header */}
        <nav className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-40">
          <div className="px-4 sm:px-6">
            <div className="flex justify-between h-16">
              <div className="flex items-center">
                <img src={logoImage} alt="RAV FL&GV" className="h-8 w-auto mr-3" />
                <span className="text-xl font-semibold text-gray-900">Wegbeheer</span>
              </div>
              <div className="flex items-center">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="relative h-8 w-8 rounded-full">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={user?.profileImageUrl} alt={user?.firstName || "User"} />
                        <AvatarFallback>
                          {user?.firstName?.[0] || user?.email?.[0]?.toUpperCase() || "U"}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem>
                      <i className="fas fa-user mr-2"></i>
                      Profiel
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => window.location.href = '/api/logout'}>
                      <i className="fas fa-sign-out-alt mr-2"></i>
                      Uitloggen
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <main>
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-lg z-50">
          <div className="grid grid-cols-5 h-16">
            {navigationItems.map((item) => (
              <button
                key={item.path}
                onClick={() => handleNavigation(item.path)}
                className={`flex flex-col items-center justify-center ${
                  isActivePath(item.path) ? "text-primary" : "text-gray-400"
                }`}
                data-testid={`nav-mobile-${item.path.replace('/', '') || 'home'}`}
              >
                <i className={`${item.icon} text-lg`}></i>
                <span className="text-xs mt-1">{item.label === "Nieuwe Melding" ? "Nieuw" : item.label}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Desktop Navigation Header */}
      <nav className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <div className="flex-shrink-0 flex items-center">
                <img src={logoImage} alt="RAV FL&GV" className="h-10 w-auto mr-3" />
                <span className="text-xl font-semibold text-gray-900">Wegbeheer Meldingen</span>
              </div>
              <div className="hidden md:ml-6 md:flex md:space-x-1 lg:space-x-2 xl:space-x-4 overflow-hidden">
                {navigationItems.map((item) => (
                  <button
                    key={item.path}
                    onClick={() => handleNavigation(item.path)}
                    className={`inline-flex items-center px-1 pt-1 border-b-2 text-xs lg:text-sm font-medium whitespace-nowrap ${
                      isActivePath(item.path)
                        ? "border-primary text-gray-900"
                        : "border-transparent text-gray-300 hover:border-gray-300 hover:text-gray-700"
                    }`}
                    data-testid={`nav-desktop-${item.path.replace('/', '') || 'home'}`}
                  >
                    <i className={`${item.icon} mr-1`}></i>
                    <span className="hidden xl:inline">{item.label}</span>
                    <span className="xl:hidden">
                      {item.label === "Dashboard" ? "Dash" : 
                       item.label === "Nieuwe Melding" ? "Nieuw" :
                       item.label === "Documenten" ? "Docs" :
                       item.label === "NDW Import" ? "NDW" :
                       item.label}
                    </span>
                  </button>
                ))}
                <button
                  onClick={() => handleNavigation('/email')}
                  className="hidden lg:inline-flex items-center px-1 pt-1 border-b-2 border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700 text-xs lg:text-sm font-medium whitespace-nowrap"
                  data-testid="nav-email"
                >
                  <i className="fas fa-envelope mr-1"></i>
                  <span className="hidden xl:inline">Email</span>
                  <span className="xl:hidden">Mail</span>
                </button>
                <a href="/settings" className="flex items-center px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-md">
                <i className="fas fa-cog mr-3"></i>
                Instellingen
              </a>
              </div>
            </div>
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="p-2 rounded-full text-primary hover:bg-primary hover:text-white" 
                  onClick={() => handleNavigation('/new')} 
                  data-testid="button-new-notification-header"
                >
                  <i className="fas fa-plus"></i>
                </Button>
              </div>
              <div className="ml-4 flex items-center md:ml-6">
                <div className="relative">
                  <Button variant="ghost" size="sm" className="p-1 rounded-full">
                    <i className="fas fa-bell h-6 w-6"></i>
                  </Button>
                </div>
                <div className="ml-3 relative">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" className="max-w-xs flex items-center text-sm rounded-full focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={user?.profileImageUrl} alt={user?.firstName || "User"} />
                          <AvatarFallback>
                            {user?.firstName?.[0] || user?.email?.[0]?.toUpperCase() || "U"}
                          </AvatarFallback>
                        </Avatar>
                        <span className="ml-2 text-gray-700 text-sm font-medium">
                          {user?.firstName && user?.lastName
                            ? `${user.firstName} ${user.lastName}`
                            : user?.firstName || user?.email || "Gebruiker"}
                        </span>
                        <i className="fas fa-chevron-down ml-2 text-gray-400"></i>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem>
                        <i className="fas fa-user mr-2"></i>
                        Profiel
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleNavigation('/settings')}>
                        <i className="fas fa-cog mr-2"></i>
                        Instellingen
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => window.location.href = '/api/logout'}>
                        <i className="fas fa-sign-out-alt mr-2"></i>
                        Uitloggen
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main>
        {children}
      </main>
    </div>
  );
}