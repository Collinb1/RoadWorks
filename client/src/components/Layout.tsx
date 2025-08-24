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

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const { user = null } = useAuth();
  const isMobile = useIsMobile();
  const [currentPath] = useState(window.location.pathname);

  const navigationItems = [
    { path: "/", label: "Dashboard", icon: "fas fa-tachometer-alt" },
    { path: "/new", label: "Nieuwe Melding", icon: "fas fa-plus" },
    { path: "/map", label: "Kaart", icon: "fas fa-map" },
    { path: "/documents", label: "Documenten", icon: "fas fa-file-alt" },
    { path: "/ndw-import", label: "NDW Import", icon: "fas fa-cloud-download-alt" },
  ];

  const isActivePath = (path: string) => {
    if (path === "/" && currentPath === "/") return true;
    if (path !== "/" && currentPath.startsWith(path)) return true;
    return false;
  };

  const handleNavigation = (path: string) => {
    window.location.href = path;
  };

  if (isMobile) {
    return (
      <div className="min-h-screen bg-gray-50 pb-16">
        {/* Mobile Header */}
        <nav className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-40">
          <div className="px-4 sm:px-6">
            <div className="flex justify-between h-16">
              <div className="flex items-center">
                <div className="flex-shrink-0 flex items-center">
                  <div className="bg-white rounded-lg p-2 shadow-sm mr-3">
                    <div className="text-center">
                      <div className="text-lg font-bold text-gray-800 leading-tight">RAV</div>
                      <div className="text-sm font-semibold text-teal-400 leading-tight">FL&GV</div>
                      <div className="flex justify-center mt-1">
                        <div className="w-2 h-1 bg-red-500 mr-1"></div>
                        <div className="w-2 h-1 bg-red-500 mr-1"></div>
                        <div className="w-2 h-1 bg-red-500"></div>
                      </div>
                    </div>
                  </div>
                  <span className="text-xl font-semibold text-gray-900">Wegbeheer</span>
                </div>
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
                <div className="bg-white rounded-lg p-2 shadow-sm mr-3">
                  <div className="text-center">
                    <div className="text-lg font-bold text-gray-800 leading-tight">RAV</div>
                    <div className="text-sm font-semibold text-teal-400 leading-tight">FL&GV</div>
                    <div className="flex justify-center mt-1">
                      <div className="w-2 h-1 bg-red-500 mr-1"></div>
                      <div className="w-2 h-1 bg-red-500 mr-1"></div>
                      <div className="w-2 h-1 bg-red-500"></div>
                    </div>
                  </div>
                </div>
                <span className="text-xl font-semibold text-gray-900">Wegbeheer</span>
              </div>
              <div className="hidden md:ml-6 md:flex md:space-x-8">
                {navigationItems.map((item) => (
                  <button
                    key={item.path}
                    onClick={() => handleNavigation(item.path)}
                    className={`inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium ${
                      isActivePath(item.path)
                        ? "border-primary text-gray-900"
                        : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
                    }`}
                    data-testid={`nav-desktop-${item.path.replace('/', '') || 'home'}`}
                  >
                    <i className={`${item.icon} mr-2`}></i>
                    {item.label}
                  </button>
                ))}
                <a
                  href="/email"
                  className="inline-flex items-center px-1 pt-1 border-b-2 border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700 text-sm font-medium"
                  data-testid="nav-email"
                >
                  <i className="fas fa-envelope mr-2"></i>
                  Email
                </a>
                <button
                  onClick={() => handleNavigation('/settings')}
                  className="text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium flex items-center"
                  data-testid="nav-settings"
                >
                  <i className="fas fa-cog mr-2"></i>
                  Instellingen
                </button>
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