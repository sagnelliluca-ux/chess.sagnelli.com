import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from './AppLayout';
import { TooltipProvider, ToastViewport } from '@/components/ui';
import { PlayPage } from '@/features/play/PlayPage';
import { AnalysisPage } from '@/features/analysis/AnalysisPage';
import { GameReviewPage } from '@/features/game-review/GameReviewPage';
import { TrainingPage } from '@/features/training/TrainingPage';
import { StatisticsPage } from '@/features/statistics/StatisticsPage';
import { LibraryPage } from '@/features/library/LibraryPage';
import { SettingsPage } from '@/features/settings/SettingsPage';

export default function App() {
  return (
    <TooltipProvider>
      <HashRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<Navigate to="/play" replace />} />
            <Route path="/play" element={<PlayPage />} />
            <Route path="/analysis" element={<AnalysisPage />} />
            <Route path="/review" element={<GameReviewPage />} />
            <Route path="/review/:gameId" element={<GameReviewPage />} />
            <Route path="/training" element={<TrainingPage />} />
            <Route path="/statistics" element={<StatisticsPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/play" replace />} />
          </Route>
        </Routes>
      </HashRouter>
      <ToastViewport />
    </TooltipProvider>
  );
}
