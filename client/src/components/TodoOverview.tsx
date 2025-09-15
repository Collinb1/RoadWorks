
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

  // Fetch all todos for future notifications
  const { data: allTodos = [] } = useQuery<TodoItem[]>({
    queryKey: ["/api/todos/future"],
    queryFn: async () => {
      const todoPromises = notifications.map(async (notification) => {
        try {
          const response = await fetch(`/api/notifications/${notification.id}/todos`);
          if (!response.ok) return [];
          const todos = await response.json();
          return todos.map((todo: any) => ({
            ...todo,
            notificationTitle: notification.title,
            notificationLocation: notification.location,
            startDate: notification.startDate
          }));
        } catch (error) {
          console.error(`Error fetching todos for notification ${notification.id}:`, error);
          return [];
        }
      });

      const allTodoArrays = await Promise.all(todoPromises);
      const flatTodos = allTodoArrays.flat();
      
      return flatTodos.sort((a: TodoItem, b: TodoItem) => 
        new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
      );
    },
    enabled: notifications.length > 0,
  });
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
                <div className="space-y-4">
                  {/* Group pending todos by notification */}
                  {Object.entries(
                    pendingTodos.reduce((acc, todo) => {
                      const key = todo.notificationId;
                      if (!acc[key]) {
                        acc[key] = {
                          notification: {
                            id: todo.notificationId,
                            title: todo.notificationTitle,
                            location: todo.notificationLocation,
                            startDate: todo.startDate
                          },
                          todos: []
                        };
                      }
                      acc[key].todos.push(todo);
                      return acc;
                    }, {} as Record<string, { notification: any, todos: TodoItem[] }>)
                  ).map(([notificationId, { notification, todos }]) => (
                    <div key={notificationId} className="border border-orange-200 rounded-lg bg-orange-50 overflow-hidden">
                      {/* Notification Header */}
                      <div className="px-4 py-3 bg-orange-100 border-b border-orange-200">
                        <div className="flex items-center justify-between">
                          <div>
                            <h5 className="font-medium text-orange-800 text-sm">
                              <i className="fas fa-construction mr-2"></i>
                              {notification.title}
                            </h5>
                            <div className="text-xs text-orange-600 mt-1 flex items-center gap-3">
                              <span>
                                <i className="fas fa-map-marker-alt mr-1"></i>
                                {notification.location}
                              </span>
                              <span>
                                <i className="fas fa-calendar mr-1"></i>
                                Start: {formatDate(notification.startDate)}
                              </span>
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => window.location.href = `/notifications/${notification.id}`}
                            className="text-orange-700 hover:text-orange-800 text-xs h-7 px-2"
                          >
                            <i className="fas fa-external-link-alt mr-1"></i>
                            Bekijk
                          </Button>
                        </div>
                      </div>
                      
                      {/* Todo Items */}
                      <div className="p-2">
                        <div className="space-y-1">
                          {todos.map((todo) => (
                            <div key={todo.id} className="flex items-start gap-2 p-2 bg-white rounded border border-orange-100">
                              <input
                                type="checkbox"
                                checked={todo.completed}
                                onChange={() => {
                                  toast({
                                    title: "Info",
                                    description: "To-do functionaliteit is momenteel alleen beschikbaar per melding",
                                  });
                                }}
                                className="h-3.5 w-3.5 text-orange-600 focus:ring-orange-500 border-gray-300 rounded mt-0.5"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="text-sm text-gray-900">{todo.text}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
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
                <div className="space-y-3">
                  {/* Group completed todos by notification - show only first 2 notifications */}
                  {Object.entries(
                    completedTodos.reduce((acc, todo) => {
                      const key = todo.notificationId;
                      if (!acc[key]) {
                        acc[key] = {
                          notification: {
                            id: todo.notificationId,
                            title: todo.notificationTitle,
                            location: todo.notificationLocation,
                            startDate: todo.startDate
                          },
                          todos: []
                        };
                      }
                      acc[key].todos.push(todo);
                      return acc;
                    }, {} as Record<string, { notification: any, todos: TodoItem[] }>)
                  ).slice(0, 2).map(([notificationId, { notification, todos }]) => (
                    <div key={notificationId} className="border border-green-200 rounded-lg bg-green-50 overflow-hidden">
                      {/* Notification Header */}
                      <div className="px-4 py-2 bg-green-100 border-b border-green-200">
                        <div className="flex items-center justify-between">
                          <div>
                            <h5 className="font-medium text-green-800 text-sm">
                              <i className="fas fa-construction mr-2"></i>
                              {notification.title}
                            </h5>
                            <div className="text-xs text-green-600 mt-1 flex items-center gap-3">
                              <span>
                                <i className="fas fa-map-marker-alt mr-1"></i>
                                {notification.location}
                              </span>
                              <span>
                                <i className="fas fa-calendar mr-1"></i>
                                Start: {formatDate(notification.startDate)}
                              </span>
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => window.location.href = `/notifications/${notification.id}`}
                            className="text-green-700 hover:text-green-800 text-xs h-7 px-2"
                          >
                            <i className="fas fa-external-link-alt mr-1"></i>
                            Bekijk
                          </Button>
                        </div>
                      </div>
                      
                      {/* Todo Items */}
                      <div className="p-2">
                        <div className="space-y-1">
                          {todos.slice(0, 3).map((todo) => (
                            <div key={todo.id} className="flex items-start gap-2 p-2 bg-white rounded border border-green-100">
                              <input
                                type="checkbox"
                                checked={todo.completed}
                                disabled
                                className="h-3.5 w-3.5 text-green-600 border-gray-300 rounded mt-0.5"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="text-sm text-gray-500 line-through">{todo.text}</div>
                              </div>
                            </div>
                          ))}
                          {todos.length > 3 && (
                            <div className="text-center pt-1">
                              <span className="text-xs text-gray-500">
                                +{todos.length - 3} meer voltooide taken
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                  
                  {/* Show summary if there are more notifications with completed todos */}
                  {Object.keys(
                    completedTodos.reduce((acc, todo) => {
                      acc[todo.notificationId] = true;
                      return acc;
                    }, {} as Record<string, boolean>)
                  ).length > 2 && (
                    <div className="text-center">
                      <Button variant="ghost" size="sm" className="text-gray-500 text-xs">
                        +{Object.keys(
                          completedTodos.reduce((acc, todo) => {
                            acc[todo.notificationId] = true;
                            return acc;
                          }, {} as Record<string, boolean>)
                        ).length - 2} meer meldingen met voltooide taken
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
