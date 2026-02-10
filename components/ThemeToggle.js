// 主题切换组件 - 深色/浅色模式切换
function ThemeToggle({ theme, onToggle }) {
  try {
    return (
      <button
        onClick={onToggle}
        className="relative inline-flex items-center justify-center w-12 h-12 bg-[var(--surface)] border border-[var(--border)] rounded-lg shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] transition-all duration-200"
        title={theme === 'light' ? '切换到深色模式' : '切换到浅色模式'}
        data-name="theme-toggle" 
        data-file="components/ThemeToggle.js"
      >
        <div className="relative">
          {theme === 'light' ? (
            <div className="fa-solid fa-moon text-xl text-[var(--text-primary)] hover:text-[var(--primary-color)]" />
          ) : (
            <div className="fa-solid fa-sun text-xl text-[var(--text-primary)] hover:text-[var(--warning-color)]" />
          )}
        </div>
      </button>
    );
  } catch (error) {
    console.error('ThemeToggle component error:', error);
    return null;
  }
}