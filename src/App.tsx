import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { PortfolioProvider } from './context/PortfolioContext';
import { AiProvider } from './context/AiContext';
import { Dashboard } from './pages/Dashboard';
import { VaRCalculator } from './pages/VaRCalculator';
import { StressTesting } from './pages/StressTesting';
import { Backtesting } from './pages/Backtesting';
import { Reports } from './pages/Reports';
import { NotFound } from './pages/NotFound';

export default function App() {
  return (
    <PortfolioProvider>
      <AiProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="var-calculator" element={<VaRCalculator />} />
              <Route path="stress-testing" element={<StressTesting />} />
              <Route path="backtesting" element={<Backtesting />} />
              <Route path="reports" element={<Reports />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AiProvider>
    </PortfolioProvider>
  );
}
