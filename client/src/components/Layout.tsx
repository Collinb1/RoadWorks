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
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);

  const menuItems = [
    {
      id: "dashboard",
      label: "Dashboard",
      icon: "fas fa-tachometer-alt",
      items: [
        { path: "/", label: "Overzicht" },
        { path: "/stats", label: "Statistieken" },
        { path: "/reports", label: "Rapporten" },
      ]
    },
    {
      id: "meldingen",
      label: "Meldingen",
      icon: "fas fa-plus",
      items: [
        { path: "/new", label: "Nieuwe Melding" },
        { path: "/notifications", label: "Alle Meldingen" },
        { path: "/pending", label: "In Behandeling" },
      ]
    },
    {
      id: "kaarten",
      label: "Kaarten", 
      icon: "fas fa-map",
      items: [
        { path: "/map", label: "Overzichtskaart" },
        { path: "/map/traffic", label: "Verkeerssituatie" },
        { path: "/map/works", label: "Werkzaamheden" },
      ]
    },
    {
      id: "bestanden",
      label: "Bestanden",
      icon: "fas fa-file-alt",
      items: [
        { path: "/documents", label: "Alle Documenten" },
        { path: "/documents/upload", label: "Upload" },
        { path: "/documents/archive", label: "Archief" },
      ]
    },
    {
      id: "import",
      label: "Import",
      icon: "fas fa-cloud-download-alt", 
      items: [
        { path: "/ndw-import", label: "NDW Import" },
        { path: "/import/history", label: "Geschiedenis" },
        { path: "/import/settings", label: "Instellingen" },
      ]
    }
  ];

  const handleNavigation = (path: string) => {
    window.location.href = path;
    setActiveDropdown(null);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      console.log('Zoeken naar:', searchQuery);
      // Hier zou de zoekfunctionaliteit geïmplementeerd worden
    }
  };

  const toggleDropdown = (menuId: string) => {
    setActiveDropdown(activeDropdown === menuId ? null : menuId);
  };

  if (isMobile) {
    return (
      <div className="min-h-screen bg-gray-50">
        {/* Mobile Header */}
        <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-40">
          <div className="px-4 py-3">
            <div className="flex justify-between items-center">
              <div className="flex items-center">
                <div className="bg-blue-600 rounded-lg p-2 mr-3">
                  <i className="fas fa-road text-white text-xl"></i>
                </div>
                <span className="text-xl font-semibold text-gray-900">Wegbeheer</span>
              </div>
              
              <div className="flex items-center space-x-3">
                {/* Search */}
                <Button variant="ghost" size="sm" className="p-2">
                  <i className="fas fa-search text-gray-600"></i>
                </Button>
                
                {/* Profile */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="p-1">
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
          
          {/* Mobile Menu Navigation */}
          <div className="border-t border-gray-200 bg-gray-50">
            <div className="grid grid-cols-5 h-14">
              {menuItems.map((menu) => (
                <div key={menu.id} className="relative">
                  <button
                    onClick={() => toggleDropdown(menu.id)}
                    className={`w-full h-full flex flex-col items-center justify-center text-xs ${
                      activeDropdown === menu.id 
                        ? "text-blue-600 bg-blue-50" 
                        : "text-gray-600"
                    }`}
                    data-testid={`nav-mobile-${menu.id}`}
                  >
                    <i className={`${menu.icon} text-lg mb-1`}></i>
                    <span>{menu.label}</span>
                  </button>
                  
                  {/* Dropdown Menu */}
                  {activeDropdown === menu.id && (
                    <div className="absolute bottom-full left-0 right-0 bg-white border border-gray-200 rounded-t-lg shadow-lg z-50">
                      {menu.items.map((item) => (
                        <button
                          key={item.path}
                          onClick={() => handleNavigation(item.path)}
                          className="w-full px-4 py-3 text-left text-sm text-gray-700 hover:bg-gray-50 border-b border-gray-100 last:border-b-0"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="pb-4">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Desktop Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            {/* Left side: Logo + Menu */}
            <div className="flex items-center">
              <div className="flex items-center mr-8">
                <div className="bg-blue-600 rounded-lg p-2 mr-3">
                  <i className="fas fa-road text-white text-xl"></i>
                </div>
                <span className="text-xl font-semibold text-gray-900">Wegbeheer Meldingen</span>
              </div>
              
              {/* Desktop Menu */}
              <nav className="flex space-x-1">
                {menuItems.map((menu) => (
                  <div key={menu.id} className="relative">
                    <button
                      onClick={() => toggleDropdown(menu.id)}
                      className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                        activeDropdown === menu.id
                          ? "bg-blue-100 text-blue-700"
                          : "text-gray-700 hover:bg-gray-100"
                      }`}
                      data-testid={`nav-desktop-${menu.id}`}
                    >
                      <i className={`${menu.icon} mr-2`}></i>
                      {menu.label}
                      <i className="fas fa-chevron-down ml-1 text-xs"></i>
                    </button>
                    
                    {/* Dropdown List */}
                    {activeDropdown === menu.id && (
                      <div className="absolute top-full left-0 mt-1 w-48 bg-white border border-gray-200 rounded-md shadow-lg z-50">
                        {menu.items.map((item) => (
                          <button
                            key={item.path}
                            onClick={() => handleNavigation(item.path)}
                            className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 first:rounded-t-md last:rounded-b-md"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </nav>
            </div>
            
            {/* Right side: Search + Actions + Profile */}
            <div className="flex items-center space-x-4">
              {/* Search Bar */}
              <form onSubmit={handleSearch} className="flex">
                <div className="relative">
                  <Input
                    type="text"
                    placeholder="Zoeken in meldingen..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-64 pl-10 pr-4"
                    data-testid="input-search"
                  />
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <i className="fas fa-search text-gray-400"></i>
                  </div>
                </div>
              </form>
              
              {/* Quick Actions */}
              <Button
                variant="default"
                size="sm"
                onClick={() => handleNavigation('/new')}
                className="bg-blue-600 hover:bg-blue-700"
                data-testid="button-new-notification"
              >
                <i className="fas fa-plus mr-2"></i>
                Nieuwe Melding
              </Button>
              
              <Button variant="ghost" size="sm" className="p-2">
                <i className="fas fa-bell text-gray-600"></i>
              </Button>
              
              {/* Profile Menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="flex items-center text-sm p-1">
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
                      <div className="text-xs text-gray-500">{user?.email}</div>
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
                  <DropdownMenuItem 
                    onClick={() => window.location.href = '/api/logout'} 
                    className="text-red-600"
                  >
                    <i className="fas fa-sign-out-alt mr-2"></i>
                    Uitloggen
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main>
        {children}
      </main>
      
      {/* Close dropdown when clicking outside */}
      {activeDropdown && (
        <div 
          className="fixed inset-0 z-30" 
          onClick={() => setActiveDropdown(null)}
        ></div>
      )}
    </div>
  );
}