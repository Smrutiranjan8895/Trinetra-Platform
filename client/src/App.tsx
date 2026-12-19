import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { OfficerPage } from './pages/OfficerPage';
import { PresidingPage } from './pages/PresidingPage';
import { KioskPage } from './pages/KioskPage';
import { CameraPage } from './pages/CameraPage';
import { BoothPage } from './pages/BoothPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/officer" element={<OfficerPage />} />
        <Route path="/presiding" element={<PresidingPage />} />
        <Route path="/kiosk" element={<KioskPage />} />
        <Route path="/camera" element={<CameraPage />} />
        <Route path="/booth" element={<BoothPage />} />
      </Routes>
    </BrowserRouter>
  );
}
