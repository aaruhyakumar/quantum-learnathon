import React, { useEffect } from 'react';
import { IDEPage } from './pages/IDEPage';
import { ThemeProvider } from './features/theme/ThemeContext';
import { AuthProvider } from './features/auth/AuthContext';
import type { CircuitRequest } from './features/circuit/types';
import { initWasmCore } from './features/circuit/wasmManager';

export type AppView = 'ide';

export interface AppProps {
  initialCircuit?: CircuitRequest;
  initialRoute?: string;
}

export const App: React.FC<AppProps> = ({ initialCircuit }) => {
  useEffect(() => {
    void initWasmCore();
  }, []);

  return (
    <ThemeProvider>
      <AuthProvider>
        <IDEPage initialCircuit={initialCircuit} />
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
