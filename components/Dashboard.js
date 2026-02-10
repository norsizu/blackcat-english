// 新建文件：components/Dashboard.js

function Dashboard({ stats, onSelectCategory }) {
  const mainCategories = [
    { name: "考点", icon: "fa-solid fa-book-open", description: "16个核心英语语法考点", progress: stats.examPointsProgress || 0, color: "text-blue-500 bg-blue-50" },
    { name: "家庭作业", icon: "fa-solid fa-clipboard-list", description: "练习和作业管理", progress: stats.homeworkProgress || 0, color: "text-green-500 bg-green-50" },
    { name: "教科书", icon: "fa-solid fa-book", description: "课本内容和章节学习", progress: stats.textbookProgress || 0, color: "text-purple-500 bg-purple-50" },
    { name: "高频词汇", icon: "fa-solid fa-bolt", description: "常用英语选单学习", progress: stats.vocabProgress || 0, color: "text-orange-500 bg-orange-50" },
  ];

  const StatCard = ({ value, label, icon }) => (
    <div className="bg-[var(--surface)] p-4 rounded-xl flex items-center gap-4">
      <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${icon.color}`}>
        <div className={`${icon.name} text-2xl`}></div>
      </div>
      <div>
        <div className="text-2xl font-bold text-[var(--text-primary)]">{value}</div>
        <div className="text-sm text-[var(--text-secondary)]">{label}</div>
      </div>
    </div>
  );
  
  return (
    <div className="space-y-8">
      {/* 统计卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard value={stats.learningDays || 0} label="已学习天数" icon={{name: "fa-solid fa-calendar", color: "bg-blue-100 text-blue-600"}} />
        <StatCard value={`${stats.masteredPoints || 0}/${stats.totalPoints || 0}`} label="掌握考点" icon={{name: "fa-solid fa-bullseye", color: "bg-green-100 text-green-600"}} />
        <StatCard value={`${stats.totalTime || 0}h`} label="学习时长" icon={{name: "fa-solid fa-clock", color: "bg-purple-100 text-purple-600"}} />
        <StatCard value={`${stats.streak || 0}天`} label="连续打卡" icon={{name: "fa-solid fa-fire", color: "bg-orange-100 text-orange-600"}} />
      </div>

      {/* 学习模块 */}
      <div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)] mb-4">学习模块</h2>
        <p className="text-[var(--text-secondary)] mb-6">选择你想要学习的内容</p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {mainCategories.map(cat => (
            <button key={cat.name} onClick={() => onSelectCategory(cat.name)} className="card p-6 text-left hover:-translate-y-1 hover:shadow-lg transition-transform duration-300">
              <div className="flex items-center justify-between mb-4">
                <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${cat.color}`}>
                  <div className={`${cat.icon} text-2xl`}></div>
                </div>
                <div className="fa-solid fa-arrow-right text-[var(--text-secondary)]"></div>
              </div>
              <h3 className="text-lg font-bold text-[var(--text-primary)] mb-1">{cat.name}</h3>
              <p className="text-sm text-[var(--text-secondary)] mb-4">{cat.description}</p>
              <div className="w-full bg-gray-200 rounded-full h-1.5"><div className="bg-[var(--primary-color)] h-1.5 rounded-full" style={{width: `${cat.progress}%`}}></div></div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}