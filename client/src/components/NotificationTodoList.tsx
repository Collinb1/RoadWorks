
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { TodoItem } from "@shared/schema";

interface NotificationTodoListProps {
  notificationId: string;
}

export default function NotificationTodoList({ notificationId }: NotificationTodoListProps) {
  const [newTodo, setNewTodo] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newPriority, setNewPriority] = useState("medium");
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  const [editingItems, setEditingItems] = useState<Set<string>>(new Set());
  const [editText, setEditText] = useState<{ [key: string]: string }>({});
  const [editDescription, setEditDescription] = useState<{ [key: string]: string }>({});
  const [editPriority, setEditPriority] = useState<{ [key: string]: string }>({});
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch todos for this notification
  const { data: todos = [], isLoading } = useQuery<TodoItem[]>({
    queryKey: [`/api/notifications/${notificationId}/todos`],
  });

  // Create todo mutation
  const createTodoMutation = useMutation({
    mutationFn: async (todoData: { text: string; description?: string; priority: string }) => {
      const response = await apiRequest("POST", `/api/notifications/${notificationId}/todos`, todoData);
      return await response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${notificationId}/todos`] });
      queryClient.invalidateQueries({ queryKey: ["/api/todos/all"] });
      setNewTodo("");
      setNewDescription("");
      setNewPriority("medium");
      toast({
        title: "Succes",
        description: "Todo item toegevoegd",
      });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon todo item niet toevoegen: " + error.message,
        variant: "destructive",
      });
    },
  });

  // Update todo mutation
  const updateTodoMutation = useMutation({
    mutationFn: async ({ id, ...updateData }: { id: string } & Partial<TodoItem>) => {
      const response = await apiRequest("PUT", `/api/todos/${id}`, updateData);
      return await response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${notificationId}/todos`] });
      queryClient.invalidateQueries({ queryKey: ["/api/todos/all"] });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon todo item niet bijwerken: " + error.message,
        variant: "destructive",
      });
    },
  });

  // Delete todo mutation
  const deleteTodoMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest("DELETE", `/api/todos/${id}`);
      return await response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/notifications/${notificationId}/todos`] });
      queryClient.invalidateQueries({ queryKey: ["/api/todos/all"] });
      toast({
        title: "Succes",
        description: "Todo item verwijderd",
      });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon todo item niet verwijderen: " + error.message,
        variant: "destructive",
      });
    },
  });

  const toggleTodo = (id: string, completed: boolean) => {
    updateTodoMutation.mutate({ id, completed });
  };

  const toggleExpanded = (id: string) => {
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedItems(newExpanded);
  };

  const startEditing = (todo: TodoItem) => {
    const newEditingItems = new Set(editingItems);
    newEditingItems.add(todo.id);
    setEditingItems(newEditingItems);
    setEditText({ ...editText, [todo.id]: todo.text });
    setEditDescription({ ...editDescription, [todo.id]: todo.description || "" });
    setEditPriority({ ...editPriority, [todo.id]: todo.priority });
    
    // Auto-expand when editing
    const newExpanded = new Set(expandedItems);
    newExpanded.add(todo.id);
    setExpandedItems(newExpanded);
  };

  const cancelEditing = (id: string) => {
    const newEditingItems = new Set(editingItems);
    newEditingItems.delete(id);
    setEditingItems(newEditingItems);
    
    // Clean up edit state
    const newEditText = { ...editText };
    const newEditDescription = { ...editDescription };
    const newEditPriority = { ...editPriority };
    delete newEditText[id];
    delete newEditDescription[id];
    delete newEditPriority[id];
    setEditText(newEditText);
    setEditDescription(newEditDescription);
    setEditPriority(newEditPriority);
  };

  const saveEdit = (id: string) => {
    const text = editText[id]?.trim();
    const description = editDescription[id]?.trim();
    const priority = editPriority[id];
    
    if (!text) {
      toast({
        title: "Fout",
        description: "Taak tekst mag niet leeg zijn",
        variant: "destructive",
      });
      return;
    }

    updateTodoMutation.mutate({
      id,
      text,
      description: description || undefined,
      priority
    });

    cancelEditing(id);
  };

  const addTodo = () => {
    if (newTodo.trim()) {
      createTodoMutation.mutate({
        text: newTodo.trim(),
        description: newDescription.trim() || undefined,
        priority: newPriority
      });
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'bg-red-100 text-red-800';
      case 'medium': return 'bg-yellow-100 text-yellow-800';
      case 'low': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const completedCount = todos.filter(todo => todo.completed).length;
  const totalCount = todos.length;

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>TO DO Lijst</CardTitle>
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
              toast({
                title: "Gekopieerd",
                description: "Todo lijst gekopieerd naar klembord",
              });
            }}
          >
            <i className="fas fa-copy mr-1"></i>
            Kopiëren
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {todos.map((todo) => (
            <Collapsible key={todo.id} open={expandedItems.has(todo.id)} onOpenChange={() => toggleExpanded(todo.id)}>
              <div className="border rounded-lg hover:bg-muted/50 transition-colors">
                <div className="flex items-center space-x-3 p-3">
                  <Checkbox
                    checked={todo.completed}
                    onCheckedChange={() => toggleTodo(todo.id, !todo.completed)}
                    className="data-[state=checked]:bg-green-500 data-[state=checked]:border-green-500"
                  />
                  <CollapsibleTrigger className="flex-1 text-left">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span 
                          className={`text-sm font-medium ${
                            todo.completed 
                              ? 'line-through text-muted-foreground' 
                              : 'text-foreground'
                          }`}
                        >
                          {todo.text}
                        </span>
                        <Badge variant="outline" className={getPriorityColor(todo.priority)}>
                          {todo.priority}
                        </Badge>
                      </div>
                      <div className="flex items-center space-x-2">
                        {(todo.description || editingItems.has(todo.id)) && (
                          <i className={`fas fa-chevron-${expandedItems.has(todo.id) ? 'up' : 'down'} text-xs text-muted-foreground`}></i>
                        )}
                        {!editingItems.has(todo.id) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditing(todo);
                            }}
                            className="h-6 w-6 p-0 text-blue-500 hover:text-blue-700"
                          >
                            <i className="fas fa-edit text-xs"></i>
                          </Button>
                        )}
                      </div>
                    </div>
                  </CollapsibleTrigger>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteTodoMutation.mutate(todo.id)}
                    className="text-red-500 hover:text-red-700 h-6 w-6 p-0"
                  >
                    <i className="fas fa-times text-xs"></i>
                  </Button>
                </div>
                {(todo.description || editingItems.has(todo.id)) && (
                  <CollapsibleContent>
                    <div className="px-3 pb-3 pl-12">
                      {editingItems.has(todo.id) ? (
                        <div className="space-y-3">
                          <div>
                            <label className="text-xs font-medium text-muted-foreground mb-1 block">Taak</label>
                            <Input
                              value={editText[todo.id] || ""}
                              onChange={(e) => setEditText({ ...editText, [todo.id]: e.target.value })}
                              placeholder="Taak tekst..."
                              className="text-sm"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-muted-foreground mb-1 block">Beschrijving (optioneel)</label>
                            <Textarea
                              value={editDescription[todo.id] || ""}
                              onChange={(e) => setEditDescription({ ...editDescription, [todo.id]: e.target.value })}
                              placeholder="Extra tekst en details..."
                              rows={3}
                              className="text-sm"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-muted-foreground mb-1 block">Prioriteit</label>
                            <Select 
                              value={editPriority[todo.id] || "medium"} 
                              onValueChange={(value) => setEditPriority({ ...editPriority, [todo.id]: value })}
                            >
                              <SelectTrigger className="w-32 text-sm">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="low">Laag</SelectItem>
                                <SelectItem value="medium">Gemiddeld</SelectItem>
                                <SelectItem value="high">Hoog</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="flex space-x-2">
                            <Button
                              size="sm"
                              onClick={() => saveEdit(todo.id)}
                              disabled={updateTodoMutation.isPending}
                              className="flex-1"
                            >
                              <i className="fas fa-save mr-1"></i>
                              Opslaan
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => cancelEditing(todo.id)}
                              className="flex-1"
                            >
                              <i className="fas fa-times mr-1"></i>
                              Annuleren
                            </Button>
                          </div>
                        </div>
                      ) : (
                        todo.description && (
                          <div className="bg-muted/30 rounded-md p-3 text-xs text-muted-foreground">
                            <i className="fas fa-info-circle mr-2 text-blue-500"></i>
                            {todo.description}
                          </div>
                        )
                      )}
                    </div>
                  </CollapsibleContent>
                )}
              </div>
            </Collapsible>
          ))}

          {todos.length === 0 && (
            <div className="text-center text-muted-foreground py-4">
              Nog geen todo items. Voeg er een toe om te beginnen.
            </div>
          )}
        </div>

        {/* Add new todo form */}
        <div className="mt-4 space-y-3 border-t pt-4">
          <Input
            placeholder="Nieuwe taak toevoegen..."
            value={newTodo}
            onChange={(e) => setNewTodo(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && addTodo()}
          />
          <Textarea
            placeholder="Beschrijving (optioneel)..."
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            rows={2}
          />
          <div className="flex space-x-2">
            <Select value={newPriority} onValueChange={setNewPriority}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Laag</SelectItem>
                <SelectItem value="medium">Gemiddeld</SelectItem>
                <SelectItem value="high">Hoog</SelectItem>
              </SelectContent>
            </Select>
            <Button 
              onClick={addTodo} 
              className="flex-1"
              disabled={!newTodo.trim() || createTodoMutation.isPending}
            >
              <i className="fas fa-plus mr-1"></i>
              Toevoegen
            </Button>
          </div>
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
