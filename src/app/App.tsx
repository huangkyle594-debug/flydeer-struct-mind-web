import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import HomePage from '../pages/HomePage';
import WorkspacePage from '../pages/WorkspacePage';
import { useAuthStore } from '../stores/authStore';
import { purgeLegacyMockAtlases } from '../services/storage';

// vite base 为 /struct-mind/，路由 basename 与之保持一致
const basename = import.meta.env.BASE_URL.replace(/\/$/, '');

export default function App() {
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    purgeLegacyMockAtlases();
    void bootstrap();
  }, [bootstrap]);

  return (
    <BrowserRouter basename={basename}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/atlas/:atlasId" element={<WorkspacePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
