
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TodoItem } from "@shared/schema";

type TodoWithNotification = TodoItem & { 
  notificationTitle: string; 
  notificationLocation: string;
};

export default function DashboardTodoOverview() {
  const { data: todos = [], isLoading } = useQuery<TodoWithNotification[]>({
    queryKey: ["/api/todos/all"],
  });

  const activeTodos = todos.filter(todo => !todo.completed);
  const highPriorityTodos = activeTodos.filter(todo => todo.priority === 'high');
  const recentlyCompleted = todos
    .filter(todo => todo.completed && todo.completedAt)
    .sort((a, b) => new Date(b.completedAt!).getTime() - new Date(a.completedAt!).getTime())
    .slice(0, 3);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'bg-red-100 text-red-800';
      case 'medium': return 'bg-yellow-100 text-yellow-800';
      case 'low': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-lg font-medium">
            <i className="fas fa-tasks text-green-500 mr-2"></i>
            Todo Overzicht
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center text-muted-foreground">Laden...</div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-lg font-medium">
          <div className="flex items-center">
            <i className="fas fa-tasks text-green-500 mr-2"></i>
            Todo Overzicht
            <Badge variant="secondary" className="ml-2">
              {activeTodos.length} actief
            </Badge>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* High Priority Tasks */}
        {highPriorityTodos.length > 0 && (
          <div>
            <h4 className="text-sm font-medium text-red-700 mb-2 flex items-center">
              <i className="fas fa-exclamation-triangle mr-1"></i>
              Hoge Prioriteit ({highPriorityTodos.length})
            </h4>
            <div className="space-y-2">
              {highPriorityTodos.slice(0, 3).map((todo) => (
                <div key={todo.id} className="flex items-center justify-between p-2 bg-red-50 rounded-md">
                  <div className="flex-1">
                    <div className="text-sm font-medium">{todo.text}</div>
                    <div className="text-xs text-muted-foreground">
                      {todo.notificationTitle} - {todo.notificationLocation}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => window.location.href = `/notifications/${todo.notificationId}`}
                  >
                    <i className="fas fa-arrow-right text-xs"></i>
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Active Tasks */}
        <div>
          <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center">
            <i className="fas fa-clock mr-1"></i>
            Recente Taken ({activeTodos.length})
          </h4>
          <div className="space-y-2">
            {activeTodos.slice(0, 5).map((todo) => (
              <div key={todo.id} className="flex items-center justify-between p-2 bg-muted/30 rounded-md">
                <div className="flex-1">
                  <div className="flex items-center space-x-2">
                    <span className="text-sm">{todo.text}</span>
                    <Badge variant="outline" className={getPriorityColor(todo.priority)}>
                      {todo.priority}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {todo.notificationTitle} - {todo.notificationLocation}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => window.location.href = `/notifications/${todo.notificationId}`}
                >
                  <i className="fas fa-arrow-right text-xs"></i>
                </Button>
              </div>
            ))}
          </div>
        </div>

        {/* Recently Completed */}
        {recentlyCompleted.length > 0 && (
          <div>
            <h4 className="text-sm font-medium text-green-700 mb-2 flex items-center">
              <i className="fas fa-check-circle mr-1"></i>
              Recent Voltooid
            </h4>
            <div className="space-y-2">
              {recentlyCompleted.map((todo) => (
                <div key={todo.id} className="flex items-center justify-between p-2 bg-green-50 rounded-md">
                  <div className="flex-1">
                    <div className="text-sm line-through text-muted-foreground">{todo.text}</div>
                    <div className="text-xs text-muted-foreground">
                      {todo.notificationTitle} - Voltooid {todo.completedAt ? new Date(todo.completedAt).toLocaleDateString('nl-NL') : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTodos.length === 0 && recentlyCompleted.length === 0 && (
          <div className="text-center text-muted-foreground py-4">
            Geen todo items gevonden. Voeg items toe bij de meldingen.
          </div>
        )}

        <div className="pt-3 border-t">
          <Button
            variant="ghost"
            className="w-full text-primary hover:text-primary/80"
            onClick={() => {
              // Find a notification with todos or go to notifications list
              const notificationWithTodos = todos.find(todo => !todo.completed);
              if (notificationWithTodos) {
                window.location.href = `/notifications/${notificationWithTodos.notificationId}`;
              } else {
                window.location.href = '/notifications';
              }
            }}
          >
            <i className="fas fa-list mr-2"></i>
            Alle Todo's Beheren
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
