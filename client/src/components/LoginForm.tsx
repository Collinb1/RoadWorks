
import { useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { Alert, AlertDescription } from './ui/alert';
import { useAuth } from '../hooks/useAuth';

export function LoginForm() {
  const [isRegistering, setIsRegistering] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: ''
  });

  const { 
    login, 
    register, 
    isLoginLoading, 
    isRegisterLoading, 
    loginError, 
    registerError 
  } = useAuth();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (isRegistering) {
      register(formData);
    } else {
      login({ email: formData.email, password: formData.password });
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
  };

  const currentError = isRegistering ? registerError : loginError;
  const isLoading = isRegistering ? isRegisterLoading : isLoginLoading;

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <CardTitle>
          {isRegistering ? 'Account Aanmaken' : 'Inloggen'}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {currentError && (
            <Alert variant="destructive">
              <AlertDescription>{currentError}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Input
              name="email"
              type="email"
              placeholder="Email"
              value={formData.email}
              onChange={handleInputChange}
              required
            />
          </div>

          <div className="space-y-2">
            <Input
              name="password"
              type="password"
              placeholder="Wachtwoord"
              value={formData.password}
              onChange={handleInputChange}
              required
            />
          </div>

          {isRegistering && (
            <>
              <div className="space-y-2">
                <Input
                  name="firstName"
                  type="text"
                  placeholder="Voornaam"
                  value={formData.firstName}
                  onChange={handleInputChange}
                  required
                />
              </div>

              <div className="space-y-2">
                <Input
                  name="lastName"
                  type="text"
                  placeholder="Achternaam"
                  value={formData.lastName}
                  onChange={handleInputChange}
                  required
                />
              </div>
            </>
          )}

          <Button 
            type="submit" 
            className="w-full" 
            disabled={isLoading}
          >
            {isLoading 
              ? (isRegistering ? 'Account aanmaken...' : 'Inloggen...') 
              : (isRegistering ? 'Account Aanmaken' : 'Inloggen')
            }
          </Button>

          <div className="text-center">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsRegistering(!isRegistering)}
              disabled={isLoading}
            >
              {isRegistering 
                ? 'Al een account? Inloggen' 
                : 'Nog geen account? Registreren'
              }
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
