import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

function initialTheme() {
  const saved = localStorage.getItem('wancom-theme');
  if (saved === 'dark' || saved === 'light') return saved;
  return 'light';
}

export function ThemeToggle({ compact = false }) {
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    localStorage.setItem('wancom-theme', theme);
  }, [theme]);

  const next = theme === 'dark' ? 'light' : 'dark';
  return <button type="button" className={`theme-toggle ${compact ? 'compact-toggle' : ''}`} title={`Use ${next} theme`} aria-label={`Use ${next} theme`} onClick={() => setTheme(next)}>
    {theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>} {!compact && <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>}
  </button>;
}
