// components/CategoryResetGroup.js - Collapsible category reset group

function CategoryResetGroup({ categoryId, categoryName, units, onReset }) {
    const [expanded, setExpanded] = React.useState(false);

    return (
        <div className="rounded-xl border-2 border-[var(--border-soft)] overflow-hidden">
            {/* Category Header */}
            <button
                onClick={() => setExpanded(!expanded)}
                className="w-full flex items-center justify-between p-4 bg-[var(--bg-canvas)] hover:bg-white transition-colors text-left"
            >
                <div className="flex items-center gap-3">
                    <span className="font-bold text-[var(--text-main)]">{categoryName}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-white text-[var(--text-muted)]">
                        {units.length} 单元
                    </span>
                </div>
                <i className={`fa-solid fa-chevron-${expanded ? 'up' : 'down'} text-[var(--text-muted)]`}></i>
            </button>

            {/* Expanded Units */}
            {expanded && (
                <div className="divide-y divide-[var(--border-soft)] bg-white">
                    {units.map(unit => (
                        <div key={unit.id} className="flex justify-between items-center p-3">
                            <span className="text-sm text-[var(--text-main)]">{unit.name}</span>
                            <button
                                onClick={() => onReset(unit.id, unit.name)}
                                className="px-3 py-1 bg-red-50 text-red-500 rounded-lg text-xs font-black uppercase hover:bg-red-100 transition-colors"
                            >
                                RESET
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

window.CategoryResetGroup = CategoryResetGroup;
