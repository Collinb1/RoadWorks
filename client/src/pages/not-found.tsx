
<old_str>import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gray-50">
      <Card className="w-full max-w-md mx-4">
        <CardContent className="pt-6">
          <div className="flex mb-4 gap-2">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <h1 className="text-2xl font-bold text-gray-900">404 Page Not Found</h1>
          </div>

          <p className="mt-4 text-sm text-gray-600">
            Did you forget to add the page to the router?
          </p>
        </CardContent>
      </Card>
    </div>
  );
}</old_str>
<new_str>import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertCircle, Home } from "lucide-react";
import { useLocation } from "wouter";

export default function NotFound() {
  const [location, setLocation] = useLocation();

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gray-50">
      <Card className="w-full max-w-md mx-4">
        <CardContent className="pt-6">
          <div className="flex mb-4 gap-2">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <h1 className="text-2xl font-bold text-gray-900">404 Pagina niet gevonden</h1>
          </div>

          <p className="mt-4 text-sm text-gray-600">
            De pagina die je zoekt bestaat niet of is verplaatst.
          </p>
          
          <div className="mt-4 p-3 bg-gray-100 rounded-md">
            <p className="text-xs text-gray-500">Huidige URL:</p>
            <code className="text-xs font-mono">{location}</code>
          </div>

          <Button 
            onClick={() => setLocation('/')} 
            className="mt-4 w-full"
          >
            <Home className="h-4 w-4 mr-2" />
            Terug naar Dashboard
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}</new_str>
