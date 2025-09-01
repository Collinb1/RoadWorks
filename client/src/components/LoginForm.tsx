
import { useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Alert, AlertDescription } from './ui/alert';
import { useAuth } from '../hooks/useAuth';

export function LoginForm() {
  const [password, setPassword] = useState('');

  const { 
    login, 
    isLoginLoading, 
    loginError 
  } = useAuth();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    login({ password });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {loginError && (
        <Alert variant="destructive">
          <AlertDescription>{loginError}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-2">
        <Input
          type="password"
          placeholder="Wachtwoord"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          data-testid="input-password"
        />
      </div>

      <Button 
        type="submit" 
        className="w-full" 
        disabled={isLoginLoading}
        data-testid="button-login"
      >
        {isLoginLoading ? 'Bezig...' : 'Inloggen'}
      </Button>
    </form>
  );
}
