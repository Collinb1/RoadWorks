
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const categorySchema = z.object({
  name: z.string().min(1, "Naam is verplicht"),
  value: z.string().min(1, "Waarde is verplicht"),
  description: z.string().optional(),
});

export default function WorkTypeCategories() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editingCategory, setEditingCategory] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ["/api/work-type-categories"],
  });

  const form = useForm<z.infer<typeof categorySchema>>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: "",
      value: "",
      description: "",
    },
  });

  const createCategoryMutation = useMutation({
    mutationFn: async (data: z.infer<typeof categorySchema>) => {
      const response = await apiRequest("POST", "/api/work-type-categories", data);
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Categorie toegevoegd",
        description: "De nieuwe werktype categorie is succesvol toegevoegd",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/work-type-categories"] });
      form.reset();
      setDialogOpen(false);
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon categorie niet toevoegen: " + error.message,
        variant: "destructive",
      });
    },
  });

  const updateCategoryMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: z.infer<typeof categorySchema> }) => {
      const response = await apiRequest("PUT", `/api/work-type-categories/${id}`, data);
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Categorie bijgewerkt",
        description: "De werktype categorie is succesvol bijgewerkt",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/work-type-categories"] });
      setEditingCategory(null);
      form.reset();
      setDialogOpen(false);
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon categorie niet bijwerken: " + error.message,
        variant: "destructive",
      });
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest("DELETE", `/api/work-type-categories/${id}`);
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Categorie verwijderd",
        description: "De werktype categorie is succesvol verwijderd",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/work-type-categories"] });
    },
    onError: (error) => {
      toast({
        title: "Fout",
        description: "Kon categorie niet verwijderen: " + error.message,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: z.infer<typeof categorySchema>) => {
    if (editingCategory) {
      updateCategoryMutation.mutate({ id: editingCategory.id, data });
    } else {
      createCategoryMutation.mutate(data);
    }
  };

  const handleEdit = (category: any) => {
    setEditingCategory(category);
    form.setValue("name", category.name);
    form.setValue("value", category.value);
    form.setValue("description", category.description || "");
    setDialogOpen(true);
  };

  const handleDelete = (id: string) => {
    deleteCategoryMutation.mutate(id);
  };

  const resetForm = () => {
    setEditingCategory(null);
    form.reset();
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="max-w-6xl mx-auto py-6 px-4">
          <div className="text-center">Categorieën laden...</div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="max-w-6xl mx-auto py-6 px-4">
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Werktype Categorieën</h1>
              <p className="mt-2 text-gray-600">Beheer de categorieën voor soorten werkzaamheden</p>
            </div>
            <Dialog open={dialogOpen} onOpenChange={(open) => {
              setDialogOpen(open);
              if (!open) resetForm();
            }}>
              <DialogTrigger asChild>
                <Button>
                  <i className="fas fa-plus mr-2"></i>
                  Nieuwe Categorie
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>
                    {editingCategory ? "Categorie Bewerken" : "Nieuwe Categorie"}
                  </DialogTitle>
                  <DialogDescription>
                    {editingCategory ? "Wijzig de gegevens van de categorie" : "Voeg een nieuwe werktype categorie toe"}
                  </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Naam *</FormLabel>
                          <FormControl>
                            <Input placeholder="Bijv. Verkeersregelaars" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="value"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Waarde *</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="bijv. verkeersregelaars" 
                              {...field}
                              onChange={(e) => {
                                const value = e.target.value.toLowerCase().replace(/\s+/g, '_');
                                field.onChange(value);
                              }}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Beschrijving</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Korte beschrijving van deze categorie..."
                              rows={3}
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="flex justify-end space-x-2">
                      <Button 
                        type="button" 
                        variant="outline" 
                        onClick={() => {
                          setDialogOpen(false);
                          resetForm();
                        }}
                      >
                        Annuleren
                      </Button>
                      <Button 
                        type="submit" 
                        disabled={createCategoryMutation.isPending || updateCategoryMutation.isPending}
                      >
                        {editingCategory ? "Bijwerken" : "Toevoegen"}
                      </Button>
                    </div>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {categories.map((category: any) => (
            <Card key={category.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg">{category.name}</CardTitle>
                  <div className="flex items-center space-x-2">
                    {category.isDefault && (
                      <Badge variant="secondary" className="text-xs">
                        Standaard
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-xs">
                      {category.value}
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-600 mb-4">
                  {category.description || "Geen beschrijving"}
                </p>
                <div className="flex justify-end space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleEdit(category)}
                  >
                    <i className="fas fa-edit mr-1"></i>
                    Bewerken
                  </Button>
                  {!category.isDefault && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="destructive" size="sm">
                          <i className="fas fa-trash mr-1"></i>
                          Verwijderen
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Categorie verwijderen</AlertDialogTitle>
                          <AlertDialogDescription>
                            Weet je zeker dat je de categorie "{category.name}" wilt verwijderen? 
                            Deze actie kan niet ongedaan worden gemaakt.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Annuleren</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDelete(category.id)}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Verwijderen
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {categories.length === 0 && (
          <Card>
            <CardContent className="py-8 text-center">
              <i className="fas fa-folder-open text-4xl text-gray-400 mb-4"></i>
              <h3 className="text-lg font-medium text-gray-900 mb-2">Geen categorieën gevonden</h3>
              <p className="text-gray-600 mb-4">
                Er zijn nog geen werktype categorieën aangemaakt.
              </p>
              <Button onClick={() => setDialogOpen(true)}>
                <i className="fas fa-plus mr-2"></i>
                Eerste Categorie Toevoegen
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </Layout>
  );
}
