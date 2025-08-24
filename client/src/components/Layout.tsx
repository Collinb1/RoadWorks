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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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

  const navigationItems = [
    { 
      path: "/", 
      label: "Dashboard", 
      icon: "fas fa-tachometer-alt",
      submenu: [
        { path: "/", label: "Overzicht" },
        { path: "/stats", label: "Statistieken" },
        { path: "/reports", label: "Rapporten" },
      ]
    },
    { 
      path: "/new", 
      label: "Meldingen", 
      icon: "fas fa-plus",
      submenu: [
        { path: "/new", label: "Nieuwe Melding" },
        { path: "/notifications", label: "Alle Meldingen" },
        { path: "/pending", label: "In Behandeling" },
      ]
    },
    { 
      path: "/map", 
      label: "Kaarten", 
      icon: "fas fa-map",
      submenu: [
        { path: "/map", label: "Overzichtskaart" },
        { path: "/map/traffic", label: "Verkeerssituatie" },
        { path: "/map/works", label: "Werkzaamheden" },
      ]
    },
    { 
      path: "/documents", 
      label: "Bestanden", 
      icon: "fas fa-file-alt",
      submenu: [
        { path: "/documents", label: "Alle Documenten" },
        { path: "/documents/upload", label: "Upload" },
        { path: "/documents/archive", label: "Archief" },
      ]
    },
    { 
      path: "/ndw-import", 
      label: "Import", 
      icon: "fas fa-cloud-download-alt",
      submenu: [
        { path: "/ndw-import", label: "NDW Import" },
        { path: "/import/history", label: "Geschiedenis" },
        { path: "/import/settings", label: "Instellingen" },
      ]
    },
  ];

  const isActivePath = (path: string) => {
    if (path === "/" && currentPath === "/") return true;
    if (path !== "/" && currentPath.startsWith(path)) return true;
    return false;
  };

  const handleNavigation = (path: string) => {
    window.location.href = path;
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      // Implementeer zoekfunctionaliteit
      console.log('Zoeken naar:', searchQuery);
    }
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
              <div className="flex items-center space-x-2">
                {/* Mobile Search */}
                <Button variant="ghost" size="sm" className="p-2" data-testid="button-search-mobile">
                  <i className="fas fa-search text-gray-600"></i>
                </Button>
                
                {/* Menu Button */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="p-2" data-testid="button-menu-mobile">
                      <i className="fas fa-bars text-gray-600"></i>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    {navigationItems.map((item) => (
                      <DropdownMenuSub key={item.path}>
                        <DropdownMenuSubTrigger>
                          <i className={`${item.icon} mr-2`}></i>
                          {item.label}
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent>
                          {item.submenu.map((subItem) => (
                            <DropdownMenuItem key={subItem.path} onClick={() => handleNavigation(subItem.path)}>
                              {subItem.label}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => handleNavigation('/settings')}>
                      <i className="fas fa-cog mr-2"></i>
                      Instellingen
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                
                {/* Profile */}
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
                    <DropdownMenuItem>
                      <i className="fas fa-cog mr-2"></i>
                      Account Instellingen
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
            {navigationItems.slice(0, 5).map((item) => (
              <DropdownMenu key={item.path}>
                <DropdownMenuTrigger asChild>
                  <button
                    className={`flex flex-col items-center justify-center h-full ${
                      isActivePath(item.path) ? "text-primary bg-primary/10" : "text-gray-400"
                    }`}
                    data-testid={`nav-mobile-${item.path.replace('/', '') || 'home'}`}
                  >
                    <i className={`${item.icon} text-lg`}></i>
                    <span className="text-xs mt-1">{item.label}</span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="center" side="top" className="mb-2">
                  {item.submenu.map((subItem) => (
                    <DropdownMenuItem key={subItem.path} onClick={() => handleNavigation(subItem.path)}>
                      {subItem.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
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
              
              {/* Desktop Menu with Dropdowns */}
              <div className="hidden md:ml-6 md:flex md:space-x-2">
                {navigationItems.map((item) => (
                  <DropdownMenu key={item.path}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        className={`inline-flex items-center px-3 py-2 text-sm font-medium rounded-md ${
                          isActivePath(item.path)
                            ? "bg-primary/10 text-primary"
                            : "text-gray-700 hover:bg-gray-100"
                        }`}
                        data-testid={`nav-desktop-${item.path.replace('/', '') || 'home'}`}
                      >
                        <i className={`${item.icon} mr-2`}></i>
                        {item.label}
                        <i className="fas fa-chevron-down ml-2 text-xs"></i>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      {item.submenu.map((subItem) => (
                        <DropdownMenuItem key={subItem.path} onClick={() => handleNavigation(subItem.path)}>
                          {subItem.label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ))}
                
                {/* Extra Menu Items */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="inline-flex items-center px-3 py-2 text-sm font-medium rounded-md text-gray-700 hover:bg-gray-100">
                      <i className="fas fa-ellipsis-h mr-2"></i>
                      Meer
                      <i className="fas fa-chevron-down ml-2 text-xs"></i>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onClick={() => handleNavigation('/email')}>
                      <i className="fas fa-envelope mr-2"></i>
                      Email
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleNavigation('/settings')}>
                      <i className="fas fa-cog mr-2"></i>
                      Instellingen
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleNavigation('/help')}>
                      <i className="fas fa-question-circle mr-2"></i>
                      Help
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            
            {/* Right side: Search + Actions + Profile */}
            <div className="flex items-center space-x-4">
              {/* Search Bar */}
              <form onSubmit={handleSearch} className="hidden md:flex">
                <div className="relative">
                  <Input
                    type="text"
                    placeholder="Zoeken..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-64 pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-primary focus:border-primary"
                    data-testid="input-search"
                  />
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <i className="fas fa-search text-gray-400"></i>
                  </div>
                </div>
              </form>
              
              {/* Quick Actions */}
              <div className="flex items-center space-x-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="p-2 rounded-full text-primary hover:bg-primary hover:text-white"
                  onClick={() => handleNavigation('/new')}
                  data-testid="button-new-notification-header"
                >
                  <i className="fas fa-plus"></i>
                </Button>
                
                <Button variant="ghost" size="sm" className="p-2 rounded-full hover:bg-gray-100">
                  <i className="fas fa-bell text-gray-600"></i>
                </Button>
              </div>
              
              {/* Profile Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="flex items-center text-sm rounded-full focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary p-1">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={user?.profileImageUrl} alt={user?.firstName || "User"} />
                      <AvatarFallback>
                        {user?.firstName?.[0] || user?.email?.[0]?.toUpperCase() || "U"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="ml-2 text-left hidden lg:block">
                      <div className="text-sm font-medium text-gray-700">
                        {user?.firstName && user?.lastName
                          ? `${user.firstName} ${user.lastName}`
                          : user?.firstName || "Gebruiker"}
                      </div>
                      <div className="text-xs text-gray-500">
                        {user?.email || ""}
                      </div>
                    </div>
                    <i className="fas fa-chevron-down ml-2 text-gray-400 text-xs"></i>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <div className="px-4 py-2 border-b border-gray-100">
                    <div className="text-sm font-medium text-gray-900">
                      {user?.firstName && user?.lastName
                        ? `${user.firstName} ${user.lastName}`
                        : user?.firstName || "Gebruiker"}
                    </div>
                    <div className="text-xs text-gray-500">{user?.email}</div>
                  </div>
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
                  <DropdownMenuItem onClick={() => window.location.href = '/api/logout'} className="text-red-600">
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
    </div>
  );
}