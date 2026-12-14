import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { LoadingScreen } from './components/LoadingScreen.tsx'

function Root() {
  const [showIntro, setShowIntro] = useState(true);

  return (
    <>
      <App />
      {showIntro && <LoadingScreen onComplete={() => setShowIntro(false)} />}
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
