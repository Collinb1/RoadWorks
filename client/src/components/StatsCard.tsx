import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface StatsCardProps {
  title: string;
  value: number | string;
  icon: string;
  color?: string;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  isLoading?: boolean;
}

export default function StatsCard({ 
  title, 
  value, 
  icon, 
  color = "text-primary", 
  trend,
  isLoading = false 
}: StatsCardProps) {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-5">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <Skeleton className="h-8 w-8 rounded" />
            </div>
            <div className="ml-5 w-0 flex-1">
              <Skeleton className="h-4 w-24 mb-2" />
              <Skeleton className="h-6 w-12" />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden shadow hover:shadow-md transition-shadow">
      <CardContent className="p-5">
        <div className="flex items-center">
          <div className="flex-shrink-0">
            <i className={`${icon} ${color} text-2xl`} data-testid={`icon-${title.toLowerCase().replace(/\s+/g, '-')}`}></i>
          </div>
          <div className="ml-5 w-0 flex-1">
            <dl>
              <dt className="text-sm font-medium text-muted-foreground truncate">
                {title}
              </dt>
              <dd className="text-lg font-medium text-foreground" data-testid={`value-${title.toLowerCase().replace(/\s+/g, '-')}`}>
                {value}
              </dd>
              {trend && (
                <dd className="flex items-center text-sm">
                  <i className={`fas fa-arrow-${trend.isPositive ? 'up' : 'down'} mr-1 ${
                    trend.isPositive ? 'text-green-500' : 'text-red-500'
                  }`}></i>
                  <span className={trend.isPositive ? 'text-green-600' : 'text-red-600'}>
                    {Math.abs(trend.value)}%
                  </span>
                </dd>
              )}
            </dl>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
