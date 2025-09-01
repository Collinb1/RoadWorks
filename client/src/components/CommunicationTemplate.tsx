
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useState } from "react";

interface TodoItem {
  id: number;
  text: string;
  completed: boolean;
  description?: string;
}

interface Notification {
  title: string;
  description?: string;
  location: string;
  startDate: string;
  endDate: string;
  workType: string;
  alternativeRoute?: string;
  specialNotes?: string;
  emergencyServicesAccess?: string;
}

interface TodoListProps {
  notification?: Notification;
}

export default function TodoList({ notification }: TodoListProps) {
  const [todos, setTodos] = useState<TodoItem[]>([
    { 
      id: 1, 
      text: "Verkeersborden plaatsen", 
      completed: false,
      description: "Plaats alle benodigde verkeersborden zoals omleidingsborden, waarschuwingsborden en snelheidsbeperkingen. Controleer of alle borden goed zichtbaar en leesbaar zijn."
    },
    { 
      id: 2, 
      text: "Omleidingsroute instellen", 
      completed: false,
      description: "Stel een veilige alternatieve route in voor verkeer. Coördineer met verkeersleidingcentrale en zorg voor duidelijke bewegwijzering."
    },
    { 
      id: 3, 
      text: "Communicatie naar bewoners versturen", 
      completed: false,
      description: "Verstuur berichten naar alle betrokken bewoners via post, email of WhatsApp. Informeer over data, tijden en mogelijke overlast."
    },
    { 
      id: 4, 
      text: "Hulpdiensten informeren", 
      completed: false,
      description: "Informeer politie, brandweer en ambulancediensten over de werkzaamheden en mogelijke toegangsbeperkingen in het gebied."
    },
    { 
      id: 5, 
      text: "Afsluiting controleren", 
      completed: false,
      description: "Controleer of alle afsluitingen correct zijn geplaatst en veilig zijn. Zorg voor adequate verlichting bij werkzaamheden in het donker."
    },
  ]);
  
  const [newTodo, setNewTodo] = useState("");
  const [expandedItems, setExpandedItems] = useState<Set<number>>(new Set());

  const toggleTodo = (id: number) => {
    setTodos(todos.map(todo => 
      todo.id === id ? { ...todo, completed: !todo.completed } : todo
    ));
  };

  const addTodo = () => {
    if (newTodo.trim()) {
      const newId = Math.max(...todos.map(t => t.id), 0) + 1;
      setTodos([...todos, { id: newId, text: newTodo.trim(), completed: false }]);
      setNewTodo("");
    }
  };

  const toggleExpanded = (id: number) => {
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedItems(newExpanded);
  };

  const deleteTodo = (id: number) => {
    setTodos(todos.filter(todo => todo.id !== id));
  };

  const completedCount = todos.filter(todo => todo.completed).length;
  const totalCount = todos.length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-lg font-medium">
          <div className="flex items-center">
            <i className="fas fa-tasks text-green-500 mr-2"></i>
            TO DO Lijst
            <Badge variant="secondary" className="ml-2">
              {completedCount}/{totalCount}
            </Badge>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const todoText = todos.map(todo => 
                `${todo.completed ? '✓' : '☐'} ${todo.text}`
              ).join('\n');
              navigator.clipboard.writeText(todoText);
            }}
            data-testid="button-copy-todos"
          >
            <i className="fas fa-copy mr-1"></i>
            Kopiëren
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {notification && (
          <div className="bg-blue-50 dark:bg-blue-950/20 rounded-lg p-3 mb-4">
            <div className="text-sm text-blue-700 dark:text-blue-300">
              <i className="fas fa-info-circle mr-1"></i>
              <strong>Melding:</strong> {notification.title} - {notification.location}
            </div>
          </div>
        )}

        <div className="space-y-3">
          {todos.map((todo) => (
            <Collapsible key={todo.id} open={expandedItems.has(todo.id)} onOpenChange={() => toggleExpanded(todo.id)}>
              <div className="border rounded-lg hover:bg-muted/50 transition-colors">
                <div className="flex items-center space-x-3 p-3">
                  <Checkbox
                    checked={todo.completed}
                    onCheckedChange={() => toggleTodo(todo.id)}
                    className="data-[state=checked]:bg-green-500 data-[state=checked]:border-green-500"
                  />
                  <CollapsibleTrigger className="flex-1 text-left">
                    <div className="flex items-center justify-between">
                      <span 
                        className={`text-sm font-medium ${
                          todo.completed 
                            ? 'line-through text-muted-foreground' 
                            : 'text-foreground'
                        }`}
                      >
                        {todo.text}
                      </span>
                      <div className="flex items-center space-x-2">
                        {todo.description && (
                          <i className={`fas fa-chevron-${expandedItems.has(todo.id) ? 'up' : 'down'} text-xs text-muted-foreground`}></i>
                        )}
                      </div>
                    </div>
                  </CollapsibleTrigger>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteTodo(todo.id)}
                    className="text-red-500 hover:text-red-700 h-6 w-6 p-0"
                  >
                    <i className="fas fa-times text-xs"></i>
                  </Button>
                </div>
                {todo.description && (
                  <CollapsibleContent>
                    <div className="px-3 pb-3 pl-12">
                      <div className="bg-muted/30 rounded-md p-3 text-xs text-muted-foreground">
                        <i className="fas fa-info-circle mr-2 text-blue-500"></i>
                        {todo.description}
                      </div>
                    </div>
                  </CollapsibleContent>
                )}
              </div>
            </Collapsible>
          ))}
        </div>

        <div className="mt-4 flex space-x-2">
          <Input
            placeholder="Nieuwe taak toevoegen..."
            value={newTodo}
            onChange={(e) => setNewTodo(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && addTodo()}
            className="flex-1"
          />
          <Button onClick={addTodo} size="sm">
            <i className="fas fa-plus mr-1"></i>
            Toevoegen
          </Button>
        </div>

        <div className="mt-4 p-3 bg-green-50 dark:bg-green-950/20 rounded-lg">
          <div className="text-xs text-green-700 dark:text-green-300">
            <i className="fas fa-lightbulb mr-1"></i>
            <strong>Tip:</strong> Vink taken af zodra ze voltooid zijn. Je kunt de hele lijst kopiëren om te delen met je team.
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
