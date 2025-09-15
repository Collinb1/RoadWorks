
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import type { Notification } from "@shared/schema";

interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
  createdAt: string;
  notificationId: string;
  notificationTitle: string;
  notificationLocation: string;
  startDate: string;
}

export default function TodoOverview() {
  const { toast } = useToast();

  // Fetch notifications with future start dates
  const { data: notifications = [], isLoading } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
    select: (data) => {
      const now = new Date();
      return data.filter(notification => {
        const startDate = new Date(notification.startDate);
        return startDate > now;
      });
    },
  });

  // Extract all todos from notifications (simulated - in real app this would come from backend)
  const getAllTodos = (): TodoItem[] => {
    const todos: TodoItem[] = [];
    
    // Since todos are currently stored in component state, we'll show a placeholder
    // In a real implementation, todos would be stored in the database
    notifications.forEach(notification => {
      // Simulate some example todos for demonstration
      if (notification.id === '7f6267cf-163e-4ff7-8722-3f03c56d5cda') {
        todos.push(
          {
            id: 'demo-1',
            text: 'Verkeersborden plaatsen',
            completed: false,
            createdAt: new Date().toISOString(),
            notificationId: notification.id,
            notificationTitle: notification.title,
            notificationLocation: notification.location,
            startDate: notification.startDate
          },
          {
            id: 'demo-2',
            text: 'Omleiding inrichten',
            completed: true,
            createdAt: new Date().toISOString(),
            notificationId: notification.id,
            notificationTitle: notification.title,
            notificationLocation: notification.location,
            startDate: notification.startDate
          }
        );
      }
    });
    
    return todos.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
  };

  const allTodos = getAllTodos();
  const pendingTodos = allTodos.filter(todo => !todo.completed);
  const completedTodos = allTodos.filter(todo => todo.completed);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('nl-NL', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-lg font-medium">
            <i className="fas fa-tasks text-orange-500 mr-2"></i>
            To-Do Overzicht Toekomstige Meldingen
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4 text-muted-foreground">
            Laden...
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-lg font-medium">
          <div className="flex items-center">
            <i className="fas fa-tasks text-orange-500 mr-2"></i>
            To-Do Overzicht Toekomstige Meldingen
          </div>
          <div className="flex items-center space-x-2">
            <Badge variant="outline" className="text-orange-600">
              {pendingTodos.length} openstaand
            </Badge>
            <Badge variant="outline" className="text-green-600">
              {completedTodos.length} voltooid
            </Badge>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {allTodos.length > 0 ? (
          <div className="space-y-4">
            {/* Pending Todos */}
            {pendingTodos.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-orange-600 mb-3 flex items-center">
                  <i className="fas fa-clock mr-2"></i>
                  Openstaande taken ({pendingTodos.length})
                </h4>
                <div className="space-y-2">
                  {pendingTodos.map((todo) => (
                    <div key={todo.id} className="flex items-start gap-3 p-3 border border-orange-200 rounded-md bg-orange-50">
                      <input
                        type="checkbox"
                        checked={todo.completed}
                        onChange={() => {
                          toast({
                            title: "Info",
                            description: "To-do functionaliteit is momenteel alleen beschikbaar per melding",
                          });
                        }}
                        className="h-4 w-4 text-orange-600 focus:ring-orange-500 border-gray-300 rounded mt-0.5"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-gray-900">{todo.text}</div>
                        <div className="text-xs text-gray-600 mt-1">
                          <i className="fas fa-map-marker-alt mr-1"></i>
                          {todo.notificationTitle} - {todo.notificationLocation}
                        </div>
                        <div className="text-xs text-gray-500 mt-1">
                          <i className="fas fa-calendar mr-1"></i>
                          Start: {formatDate(todo.startDate)}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => window.location.href = `/notifications/${todo.notificationId}`}
                        className="text-blue-600 hover:text-blue-800 text-xs h-8"
                      >
                        <i className="fas fa-external-link-alt mr-1"></i>
                        Bekijk
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Completed Todos */}
            {completedTodos.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-green-600 mb-3 flex items-center">
                  <i className="fas fa-check-circle mr-2"></i>
                  Voltooide taken ({completedTodos.length})
                </h4>
                <div className="space-y-2">
                  {completedTodos.slice(0, 3).map((todo) => (
                    <div key={todo.id} className="flex items-start gap-3 p-3 border border-green-200 rounded-md bg-green-50">
                      <input
                        type="checkbox"
                        checked={todo.completed}
                        disabled
                        className="h-4 w-4 text-green-600 border-gray-300 rounded mt-0.5"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm text-gray-500 line-through">{todo.text}</div>
                        <div className="text-xs text-gray-600 mt-1">
                          <i className="fas fa-map-marker-alt mr-1"></i>
                          {todo.notificationTitle} - {todo.notificationLocation}
                        </div>
                        <div className="text-xs text-gray-500 mt-1">
                          <i className="fas fa-calendar mr-1"></i>
                          Start: {formatDate(todo.startDate)}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => window.location.href = `/notifications/${todo.notificationId}`}
                        className="text-blue-600 hover:text-blue-800 text-xs h-8"
                      >
                        <i className="fas fa-external-link-alt mr-1"></i>
                        Bekijk
                      </Button>
                    </div>
                  ))}
                  {completedTodos.length > 3 && (
                    <div className="text-center">
                      <Button variant="ghost" size="sm" className="text-gray-500 text-xs">
                        +{completedTodos.length - 3} meer voltooide taken
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Summary stats */}
            <div className="pt-3 border-t border-gray-200">
              <div className="flex justify-between items-center text-xs text-gray-500">
                <span>
                  {notifications.length} toekomstige melding{notifications.length !== 1 ? 'en' : ''}
                </span>
                <span>
                  {((completedTodos.length / allTodos.length) * 100).toFixed(0)}% taken voltooid
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center py-8 text-gray-500">
            <i className="fas fa-clipboard-list text-3xl mb-3"></i>
            <h3 className="text-lg font-medium text-gray-600 mb-2">Geen to-do items</h3>
            <p className="text-sm text-gray-500 mb-4">
              Er zijn geen to-do items voor toekomstige meldingen.
            </p>
            <div className="text-xs text-gray-400">
              <p>To-do items kunnen worden toegevoegd aan individuele meldingen</p>
              <p>met een begindatum in de toekomst.</p>
            </div>
          </div>
        )}

        {notifications.length > 0 && (
          <div className="mt-4 pt-3 border-t border-gray-200">
            <Button
              variant="ghost"
              className="w-full text-blue-600 hover:text-blue-800 text-sm"
              onClick={() => window.location.href = '/notifications?filter=future'}
            >
              <i className="fas fa-calendar-alt mr-2"></i>
              Alle toekomstige meldingen bekijken
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
