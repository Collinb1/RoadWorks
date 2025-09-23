
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { apiRequest } from "@/lib/queryClient";

interface AnalyticsSummary {
  totalViews: number;
  dailyViews: Array<{ date: string; views: number }>;
  weeklyViews: Array<{ week: string; views: number }>;
  monthlyViews: Array<{ month: string; views: number }>;
  topPages: Array<{ page: string; views: number }>;
}

export default function AnalyticsOverview() {
  const [timeRange, setTimeRange] = useState("30");

  const { data: analytics, isLoading } = useQuery<AnalyticsSummary>({
    queryKey: ["/api/analytics/summary", timeRange],
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/analytics/summary?days=${timeRange}`);
      return response.json();
    },
    refetchInterval: 5 * 60 * 1000, // Refresh every 5 minutes
  });

  const getPageDisplayName = (page: string) => {
    switch (page) {
      case 'public-overview': return 'Publiek Overzicht';
      case 'public-notification': return 'Publieke Melding Details';
      case 'public-iframe': return 'iFrame Widget';
      case 'public-narrowcasting': return 'Narrowcasting';
      case 'public-whatsapp': return 'WhatsApp Pagina';
      default: return page;
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: 'numeric',
      month: 'short'
    });
  };

  const formatWeek = (weekString: string) => {
    const date = new Date(weekString);
    const endOfWeek = new Date(date);
    endOfWeek.setDate(date.getDate() + 6);
    return `Week ${formatDate(weekString)} - ${formatDate(endOfWeek.toISOString().split('T')[0])}`;
  };

  const formatMonth = (monthString: string) => {
    return new Date(monthString).toLocaleDateString('nl-NL', {
      month: 'long',
      year: 'numeric'
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-medium">Bezoekersstatistieken laden...</h3>
        </div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="space-y-6">
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-muted-foreground">Geen analyticsgegevens beschikbaar</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with time range selector */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium">Bezoekersstatistieken</h3>
        <Select value={timeRange} onValueChange={setTimeRange}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Laatste 7 dagen</SelectItem>
            <SelectItem value="30">Laatste 30 dagen</SelectItem>
            <SelectItem value="90">Laatste 90 dagen</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Total views */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Totale Bezoekers</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{analytics.totalViews.toLocaleString()}</div>
          <p className="text-xs text-muted-foreground">
            in de laatste {timeRange} dagen
          </p>
        </CardContent>
      </Card>

      {/* Top pages */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Populairste Pagina's</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {analytics.topPages.length > 0 ? (
              analytics.topPages.map((page, index) => (
                <div key={page.page} className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <Badge variant="outline" className="text-xs">
                      #{index + 1}
                    </Badge>
                    <span className="text-sm">{getPageDisplayName(page.page)}</span>
                  </div>
                  <span className="text-sm font-medium">{page.views}</span>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Geen gegevens beschikbaar</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Daily views */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Dagelijkse Bezoekers</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {analytics.dailyViews.length > 0 ? (
              analytics.dailyViews.slice(-14).reverse().map((day) => (
                <div key={day.date} className="flex items-center justify-between text-sm">
                  <span>{formatDate(day.date)}</span>
                  <Badge variant="secondary">{day.views}</Badge>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Geen dagelijkse gegevens beschikbaar</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Weekly views */}
      {analytics.weeklyViews.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Wekelijkse Bezoekers</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {analytics.weeklyViews.slice(-8).reverse().map((week) => (
                <div key={week.week} className="flex items-center justify-between text-sm">
                  <span>{formatWeek(week.week)}</span>
                  <Badge variant="secondary">{week.views}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Monthly views */}
      {analytics.monthlyViews.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Maandelijkse Bezoekers</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {analytics.monthlyViews.slice(-6).reverse().map((month) => (
                <div key={month.month} className="flex items-center justify-between text-sm">
                  <span>{formatMonth(month.month)}</span>
                  <Badge variant="secondary">{month.views}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
