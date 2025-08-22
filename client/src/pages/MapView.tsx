import Layout from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import MapComponent from "@/components/MapComponent";

export default function MapView() {
  return (
    <Layout>
      <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900" data-testid="text-page-title">Kaart Overzicht</h1>
          <p className="mt-2 text-gray-600">Interactieve kaart met alle wegwerkzaamheden en meldingen</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Wegwerkzaamheden op de Kaart</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-96 lg:h-[600px] rounded-lg overflow-hidden">
              <MapComponent />
            </div>
            <div className="mt-4 flex justify-between items-center">
              <div className="flex items-center space-x-4 text-sm">
                <div className="flex items-center">
                  <div className="w-3 h-3 bg-red-500 rounded-full mr-2"></div>
                  <span>Actieve Werkzaamheden</span>
                </div>
                <div className="flex items-center">
                  <div className="w-3 h-3 bg-yellow-500 rounded-full mr-2"></div>
                  <span>Gepland</span>
                </div>
                <div className="flex items-center">
                  <div className="w-3 h-3 bg-orange-500 rounded-full mr-2"></div>
                  <span>In Review</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
