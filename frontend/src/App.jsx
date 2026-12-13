import { useState } from 'react';
import { SkyAmbient } from './components/SkyAmbient.jsx';
import { SkyBackground } from './components/SkyBackground.jsx';
import { SkyScreen } from './components/SkyScreen.jsx';
import { useKeepsakeToday } from './hooks/useKeepsakeToday.js';
import { compareMonthKeys } from './lib/keepsakeDate.js';
import { ThemeProvider } from './themes/ThemeContext.jsx';

function App() {
  const today = useKeepsakeToday();
  const [selectedMonthKey, setSelectedMonthKey] = useState(null);

  const viewedMonthKey =
    selectedMonthKey && compareMonthKeys(selectedMonthKey, today.monthKey) <= 0
      ? selectedMonthKey
      : today.monthKey;

  const handleSelectMonth = (nextMonthKey) => {
    setSelectedMonthKey(nextMonthKey === today.monthKey ? null : nextMonthKey);
  };

  return (
    <ThemeProvider monthKey={viewedMonthKey}>
      <SkyBackground />
      <SkyAmbient monthKey={viewedMonthKey} today={today} />
      <SkyScreen
        today={today}
        viewedMonthKey={viewedMonthKey}
        onSelectMonth={handleSelectMonth}
        onReturnToToday={() => setSelectedMonthKey(null)}
      />
    </ThemeProvider>
  );
}

export default App;
