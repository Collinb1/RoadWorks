import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigationItems = [
    { path: "/", label: "Dashboard", icon: "fas fa-home" },
    { path: "/new", label: "Nieuwe Melding", icon: "fas fa-plus" },
    { path: "/notifications", label: "Meldingen", icon: "fas fa-bell" },
    { path: "/map", label: "Kaart", icon: "fas fa-map" },
    { path: "/documents", label: "Documenten", icon: "fas fa-file-alt" },
    { path: "/ndw-import", label: "NDW Import", icon: "fas fa-cloud-download-alt" },
    { path: "/settings", label: "Instellingen", icon: "fas fa-cog" },
  ];

  const handleNavigation = (path: string) => {
    window.location.href = path;
    setMobileMenuOpen(false);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      console.log('Zoeken naar:', searchQuery);
    }
  };

  const isActivePath = (path: string) => {
    if (path === "/" && currentPath === "/") return true;
    if (path !== "/" && currentPath.startsWith(path)) return true;
    return false;
  };

  if (isMobile) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        {/* Mobile Top Bar */}
        <header className="h-14 bg-white border-b border-gray-200 flex items-center px-4 sticky top-0 z-50">
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center mr-3">
                <i className="fas fa-road text-white text-sm"></i>
              </div>
              <span className="text-lg font-semibold text-gray-900">Wegbeheer</span>
            </div>
            
            <div className="flex items-center space-x-2">
              <Button variant="ghost" size="sm" className="p-2">
                <i className="fas fa-search text-gray-600"></i>
              </Button>
              
              {/* Mobile Menu Button */}
              <Button 
                variant="ghost" 
                size="sm" 
                className="p-2"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              >
                <i className={`fas ${mobileMenuOpen ? 'fa-times' : 'fa-bars'} text-gray-600`}></i>
              </Button>
              
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="p-1">
                    <Avatar className="h-7 w-7">
                      <AvatarImage src={user?.profileImageUrl} alt={user?.firstName || "User"} />
                      <AvatarFallback className="text-xs">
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
                  <DropdownMenuItem>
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
        </header>

        {/* Mobile Menu Overlay */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 bg-black bg-opacity-50" onClick={() => setMobileMenuOpen(false)}>
            <div className="fixed top-14 left-0 right-0 bg-white border-b border-gray-200 shadow-lg">
              <nav className="py-2">
                {navigationItems.map((item) => (
                  <button
                    key={item.path}
                    onClick={() => handleNavigation(item.path)}
                    className={`w-full flex items-center px-4 py-3 text-left ${
                      isActivePath(item.path) 
                        ? "text-blue-600 bg-blue-50 border-r-4 border-blue-600" 
                        : "text-gray-700 hover:bg-gray-50"
                    }`}
                    data-testid={`nav-mobile-${item.path.replace('/', '') || 'home'}`}
                  >
                    <i className={`${item.icon} mr-3 w-5`}></i>
                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>
            </div>
          </div>
        )}

        {/* Mobile Content */}
        <main className="flex-1 overflow-auto">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Desktop Sidebar */}
      <aside className={`bg-white border-r border-gray-200 flex flex-col transition-all duration-200 ${
        sidebarCollapsed ? 'w-16' : 'w-64'
      }`}>
        {/* Sidebar Header */}
        <div className="h-14 border-b border-gray-200 flex items-center px-4">
          <div className="flex items-center">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <i className="fas fa-road text-white text-sm"></i>
            </div>
            {!sidebarCollapsed && (
              <span className="ml-3 text-lg font-semibold text-gray-900">Wegbeheer</span>
            )}
          </div>
          {!sidebarCollapsed && (
            <Button 
              variant="ghost" 
              size="sm" 
              className="ml-auto p-1"
              onClick={() => setSidebarCollapsed(true)}
            >
              <i className="fas fa-angle-left text-gray-400"></i>
            </Button>
          )}
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 py-4">
          <div className="space-y-1 px-3">
            {navigationItems.map((item) => (
              <button
                key={item.path}
                onClick={() => handleNavigation(item.path)}
                className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                  isActivePath(item.path)
                    ? "bg-blue-100 text-blue-700"
                    : "text-gray-700 hover:bg-gray-100"
                }`}
                data-testid={`nav-desktop-${item.path.replace('/', '') || 'home'}`}
                title={sidebarCollapsed ? item.label : undefined}
              >
                <i className={`${item.icon} ${sidebarCollapsed ? 'text-center w-full' : 'mr-3'}`}></i>
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            ))}
          </div>
        </nav>

        {/* Sidebar Footer */}
        <div className="border-t border-gray-200 p-3">
          {sidebarCollapsed ? (
            <div className="flex flex-col items-center space-y-2">
              <Button 
                variant="ghost" 
                size="sm" 
                className="w-10 h-10 p-0"
                onClick={() => setSidebarCollapsed(false)}
              >
                <i className="fas fa-angle-right text-gray-400"></i>
              </Button>
              <Avatar className="h-8 w-8">
                <AvatarImage src={user?.profileImageUrl} alt={user?.firstName || "User"} />
                <AvatarFallback className="text-xs">
                  {user?.firstName?.[0] || user?.email?.[0]?.toUpperCase() || "U"}
                </AvatarFallback>
              </Avatar>
            </div>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="w-full justify-start p-2">
                  <Avatar className="h-7 w-7">
                    <AvatarImage src={user?.profileImageUrl} alt={user?.firstName || "User"} />
                    <AvatarFallback className="text-xs">
                      {user?.firstName?.[0] || user?.email?.[0]?.toUpperCase() || "U"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="ml-2 text-left flex-1">
                    <div className="text-sm font-medium text-gray-700 truncate">
                      {user?.firstName && user?.lastName
                        ? `${user.firstName} ${user.lastName}`
                        : user?.firstName || "Gebruiker"}
                    </div>
                    <div className="text-xs text-gray-500 truncate">{user?.email}</div>
                  </div>
                  <i className="fas fa-chevron-up text-gray-400 text-xs"></i>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="top" className="w-56">
                <DropdownMenuItem>
                  <i className="fas fa-user mr-2"></i>
                  Mijn Profiel
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <i className="fas fa-cog mr-2"></i>
                  Account Instellingen
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <i className="fas fa-key mr-2"></i>
                  Wachtwoord Wijzigen
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem>
                  <i className="fas fa-question-circle mr-2"></i>
                  Help & Ondersteuning
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem 
                  onClick={() => window.location.href = '/api/logout'} 
                  className="text-red-600"
                >
                  <i className="fas fa-sign-out-alt mr-2"></i>
                  Uitloggen
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col">
        {/* Top Header */}
        <header className="h-14 bg-white border-b border-gray-200 flex items-center px-6">
          <div className="flex items-center justify-between w-full">
            {/* Breadcrumb / Page Title */}
            <div className="flex items-center">
              <h1 className="text-lg font-semibold text-gray-900">
                {navigationItems.find(item => isActivePath(item.path))?.label || "Dashboard"}
              </h1>
            </div>

            {/* Search and Actions */}
            <div className="flex items-center space-x-4">
              {/* Search */}
              <form onSubmit={handleSearch} className="flex">
                <div className="relative">
                  <Input
                    type="text"
                    placeholder="Zoeken..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-80 pl-10 pr-4 h-9"
                    data-testid="input-search"
                  />
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <i className="fas fa-search text-gray-400 text-sm"></i>
                  </div>
                </div>
              </form>

              {/* Quick Actions */}
              <Button
                variant="default"
                size="sm"
                onClick={() => handleNavigation('/new')}
                className="bg-blue-600 hover:bg-blue-700 h-9"
                data-testid="button-new-notification"
              >
                <i className="fas fa-plus mr-2"></i>
                Nieuwe Melding
              </Button>

              <Button variant="ghost" size="sm" className="p-2 h-9 w-9">
                <i className="fas fa-bell text-gray-600"></i>
              </Button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}